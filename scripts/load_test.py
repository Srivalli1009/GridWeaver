#!/usr/bin/env python3
"""
GridWeaver High-Concurrency IoT Load Testing Script.

Demonstrates two modes without external dependencies (Python 3.10+ stdlib only):
  1. http: Spawns concurrent HTTP requests hitting /api/telemetry/ingest (handled by Tomcat Java 21 Virtual Threads)
  2. batch: Sends concurrent batches to /api/telemetry/ingest-batch for high-throughput Kafka ingestion
  3. virtual-threads: Triggers the in-JVM 10,000 to 50,000+ Project Loom Virtual Thread stress test and polls live metrics
"""

import argparse
import concurrent.futures
import json
import random
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

ZONES = [
    ("ZONE-A", 30.3120, -97.7420),
    ("ZONE-B", 30.2680, -97.7430),
    ("ZONE-C", 30.2690, -97.7010),
    ("ZONE-D", 30.2260, -97.7450),
]


def http_json(url: str, method: str = "GET", payload=None, timeout: float = 15.0):
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Content-Type": "application/json"} if payload is not None else {}
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.status, json.loads(resp.read().decode("utf-8"))


def make_telemetry(idx: int):
    zone_id, lat, lng = ZONES[idx % len(ZONES)]
    is_battery = idx % 3 == 0
    return {
        "deviceId": f"STRESS-EXT-{idx}",
        "deviceType": "HOME_BATTERY" if is_battery else "SOLAR_PANEL",
        "zoneId": zone_id,
        "latitude": round(lat + random.uniform(-0.01, 0.01), 5),
        "longitude": round(lng + random.uniform(-0.01, 0.01), 5),
        "powerGenerationKw": 0.0 if is_battery else round(random.uniform(3.2, 6.8), 2),
        "powerConsumptionKw": round(random.uniform(1.0, 4.5), 2) if is_battery else 0.0,
        "batteryPercentage": round(random.uniform(30.0, 88.0), 1) if is_battery else 0.0,
        "faultDetected": False,
        "faultReason": None,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "simulated": True,
    }


def run_http_load(base_url: str, devices: int, workers: int):
    print(f"[HTTP Mode] Sending {devices:,} concurrent telemetry payloads across {workers} client workers...")
    t0 = time.perf_counter()
    ok = 0
    errors = 0
    latencies = []

    def send_one(i: int):
        s = time.perf_counter()
        status, body = http_json(f"{base_url}/api/telemetry/ingest", method="POST", payload=make_telemetry(i))
        dt = (time.perf_counter() - s) * 1000.0
        return status, dt, body.get("isVirtual")

    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        futures = [pool.submit(send_one, i) for i in range(devices)]
        for fut in concurrent.futures.as_completed(futures):
            try:
                status, dt, is_vt = fut.result()
                if 200 <= status < 300:
                    ok += 1
                    latencies.append(dt)
                else:
                    errors += 1
            except Exception:
                errors += 1

    elapsed = time.perf_counter() - t0
    avg_ms = sum(latencies) / len(latencies) if latencies else 0.0
    p95_ms = sorted(latencies)[int(0.95 * len(latencies))] if latencies else 0.0
    print(f"Completed in {elapsed:.2f}s | Success: {ok:,} | Errors: {errors:,} | Throughput: {ok / elapsed:.1f} req/s")
    print(f"Client Latency -> Avg: {avg_ms:.2f} ms | P95: {p95_ms:.2f} ms")


def run_batch_load(base_url: str, devices: int, batch_size: int, workers: int):
    batches = [
        [make_telemetry(i) for i in range(start, min(start + batch_size, devices))]
        for start in range(0, devices, batch_size)
    ]
    print(f"[Batch Mode] Sending {devices:,} telemetry payloads in {len(batches)} batches (size={batch_size}, workers={workers})...")
    t0 = time.perf_counter()
    ok_msgs = 0
    errors = 0

    def send_batch(batch):
        status, _ = http_json(f"{base_url}/api/telemetry/ingest-batch", method="POST", payload=batch, timeout=30.0)
        return status, len(batch)

    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        futures = [pool.submit(send_batch, b) for b in batches]
        for fut in concurrent.futures.as_completed(futures):
            try:
                status, count = fut.result()
                if 200 <= status < 300:
                    ok_msgs += count
                else:
                    errors += 1
            except Exception:
                errors += 1

    elapsed = time.perf_counter() - t0
    print(f"Completed in {elapsed:.2f}s | Messages Accepted: {ok_msgs:,} | Failed Batches: {errors:,} | Effective Throughput: {ok_msgs / elapsed:.1f} msgs/s")


def run_virtual_thread_stress(base_url: str, devices: int, msgs_per_device: int):
    print(f"[Virtual Threads Mode] Triggering {devices:,} Java 21 Virtual Threads x {msgs_per_device} msg(s) on backend...")
    _, res = http_json(
        f"{base_url}/api/simulation/stress-test",
        method="POST",
        payload={"deviceCount": devices, "messagesPerDevice": msgs_per_device},
    )
    print(f"Backend response: {res.get('statusMessage')}")
    while True:
        time.sleep(0.8)
        _, perf = http_json(f"{base_url}/api/metrics/performance")
        print(
            f"  Active VTs: {perf['activeVirtualThreads']:>6,} | "
            f"Connections: {perf['activeDeviceConnections']:>7,} | "
            f"Completed: {perf['stressTestCompletedMessages']:>7,} | "
            f"Throughput: {perf['throughputEventsPerSec']:>8.1f} ev/s | "
            f"Kafka Consumed: {perf['kafkaConsumedCount']:>8,}"
        )
        if not perf["stressTestRunning"]:
            break
    print("Virtual thread stress test finished.")


def main():
    parser = argparse.ArgumentParser(description="GridWeaver IoT Concurrency Load Tester")
    parser.add_argument("--url", default="http://localhost:8080", help="Backend base URL")
    parser.add_argument("--mode", choices=["virtual-threads", "batch", "http"], default="virtual-threads")
    parser.add_argument("--devices", type=int, default=10000, help="Number of simulated devices (e.g. 10000 or 50000)")
    parser.add_argument("--messages", type=int, default=1, help="Messages per device (virtual-threads mode)")
    parser.add_argument("--batch-size", type=int, default=250, help="Batch size (batch mode)")
    parser.add_argument("--workers", type=int, default=64, help="Concurrent HTTP client workers")
    args = parser.parse_args()

    _, before = http_json(f"{args.url}/api/metrics/performance")
    print(
        f"Before -> Events Processed: {before['totalEventsProcessed']:,} | "
        f"Kafka Published: {before['kafkaPublishedCount']:,} | "
        f"Kafka Consumed: {before['kafkaConsumedCount']:,} | "
        f"Heap: {before['heapUsedMb']} / {before['heapMaxMb']} MB"
    )

    if args.mode == "virtual-threads":
        run_virtual_thread_stress(args.url, args.devices, args.messages)
    elif args.mode == "batch":
        run_batch_load(args.url, args.devices, args.batch_size, args.workers)
    else:
        run_http_load(args.url, args.devices, args.workers)

    time.sleep(1.0)
    _, after = http_json(f"{args.url}/api/metrics/performance")
    print(
        f"After  -> Events Processed: {after['totalEventsProcessed']:,} | "
        f"Kafka Published: {after['kafkaPublishedCount']:,} | "
        f"Kafka Consumed: {after['kafkaConsumedCount']:,} | "
        f"Avg Latency: {after['avgProcessingLatencyMs']} ms | "
        f"Heap: {after['heapUsedMb']} / {after['heapMaxMb']} MB"
    )


if __name__ == "__main__":
    main()

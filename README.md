# GridWeaver — Virtual Thread IoT Microgrid State Engine

GridWeaver is a real-time decentralized IoT microgrid management platform engineered with **Java 21 Virtual Threads (Project Loom)**, **Spring State Machine**, **Apache Kafka (KRaft)**, **Spring WebSocket**, and a **React + Vite + Tailwind CSS + React-Leaflet + Recharts** smart-city dashboard.

It monitors simulated solar panels, home battery storage nodes, and electricity distribution zones, automatically evaluates supply-demand imbalances, executes deterministic battery state transitions, redistributes excess regional power across zones, and streams live updates to the browser without page refreshes.

---

## Technologies Used

### Backend
- **Java 21** (Project Loom Virtual Threads via `Thread.ofVirtual()`, `Executors.newThreadPerTaskExecutor()`, and `spring.threads.virtual.enabled=true`)
- **Spring Boot 3.4.5** (Spring Web, Spring WebSocket, Spring Validation, Spring Boot Actuator)
- **Spring State Machine 4.0.2** (Deterministic battery lifecycle: `CHARGING`, `DISCHARGING`, `IDLE`, `FAULT`)
- **Apache Kafka / Spring Kafka 3.3.5** (Topics: `iot-telemetry`, `battery-events`, `grid-alerts`, `device-status`)
- **Maven & Maven Wrapper (`mvnw` / `mvnw.cmd`)**

### Frontend
- **React 18 + Vite**
- **Tailwind CSS** (Dark smart-city command dashboard theme)
- **Leaflet & React-Leaflet + OpenStreetMap** (Live GIS grid map & animated power redistribution lines)
- **Recharts** (Generation, consumption, battery distribution, zone analytics, and throughput/latency charts)
- **Axios & Native WebSocket**

### Infrastructure & Testing
- **Docker Compose** (Official `apache/kafka:3.8.1` in KRaft mode — zero Zookeeper required)
- **Optional `embedded-kafka` Spring profile** (In-process KRaft broker for zero-Docker local evaluation)
- **Python 3 Load Testing Script** (`scripts/load_test.py`)

---

## Architecture

```text
+-------------------------------------------------------------------------+
|                 React + Vite Smart-Grid Control Centre                  |
| Overview | GIS Map | Devices | BESS | Energy | Events | Sim | Health    |
+---------------------------+-----------------------+---------------------+
                            | REST (Axios)          ^ Live WebSocket
                            v                       | (/ws/grid)
+-------------------------------------------------------------------------+
|                  Spring Boot 3.4.5 Backend (Port 8080)                  |
|                                                                         |
|  [IoT Simulator & External HTTP Clients]                                |
|          |  (100 Solar, 50 Batteries, 20 Monitors -> 50k+ VTs)          |
|          v                                                              |
|  [VirtualThreadIngestionService]  <-- Project Loom Virtual Threads      |
|          |                                                              |
|          v  publishes to Kafka topics                                   |
|  [Apache Kafka (KRaft)]  --> iot-telemetry, battery-events,             |
|          |                   grid-alerts, device-status                 |
|          v  @KafkaListener consumers                                    |
|  [GridEvaluationService] <--> [BatteryStateMachineService]              |
|    - Zone load & stability      - Spring State Machine (IDLE/CHARGING/  |
|    - Energy flows & balancing     DISCHARGING/FAULT + transition log)   |
|    - Event Ack / Resolve        - Micrometer + Actuator health status   |
+-------------------------------------------------------------------------+
```

---

## Prerequisites

- **JDK 21+** (tested with JDK 24 targeting `--release 21`)
- **Node.js 20+** and **npm**
- **Docker Desktop / Docker Compose** (for standalone KRaft Kafka; optional if using the `embedded-kafka` profile)
- **Python 3.10+** (optional, for running `scripts/load_test.py`)

---

## Project Structure

```text
.
├── docker-compose.yml              # KRaft Apache Kafka container (localhost:9092)
├── .env.example                    # Environment variables reference
├── backend/                        # Spring Boot + Java 21 backend
│   ├── mvnw / mvnw.cmd             # Maven Wrapper
│   ├── pom.xml
│   └── src/
│       ├── main/java/com/gridweaver/
│       │   ├── config/             # Virtual Threads, Kafka, State Machine, WebSocket, CORS
│       │   ├── controller/         # REST APIs & GlobalExceptionHandler
│       │   ├── model/              # Domain models, enums & validated DTOs
│       │   ├── repository/         # Thread-safe in-memory state store
│       │   └── service/            # Ingestion, State Machine, Evaluation, Simulator, Metrics
│       └── test/java/com/gridweaver/
└── frontend/                       # React + Vite + Tailwind CSS dashboard
    ├── package.json
    └── src/
        ├── api/                    # Axios API client
        ├── components/             # Layout, KpiCard, StatusBadge
        ├── hooks/                  # Auto-reconnecting WebSocket hook
        └── pages/                  # Overview, Live GIS Map, Batteries, Analytics, Events, Simulation, Performance
```

---

## Installation & Running Locally

### 1. Start Apache Kafka (KRaft Mode)

Start KRaft Kafka via Docker Compose:

```bash
docker compose up -d
```

Verify Kafka is healthy:

```bash
docker compose ps
```

> **No Docker available?** You can run the backend with the `embedded-kafka` Spring profile (`-Dspring-boot.run.profiles=embedded-kafka`), which boots an in-process KRaft Apache Kafka broker automatically.

### 2. Run the Backend

From the `backend` directory:

```powershell
# Windows PowerShell (ensure JAVA_HOME points to your JDK root)
cd backend
.\mvnw.cmd spring-boot:run
```

Or on Linux/macOS:

```bash
cd backend
./mvnw spring-boot:run
```

To run with the built-in embedded KRaft Kafka broker (without Docker):

```powershell
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=embedded-kafka"
```

Backend runs at `http://localhost:8080`, WebSocket at `ws://localhost:8080/ws/grid`, Actuator at `http://localhost:8080/actuator/health`, and API docs summary at `http://localhost:8080/api/docs`.

### 3. Run the Frontend

From the `frontend` directory:

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at `http://localhost:5173` (proxying `/api` and `/ws` directly to `localhost:8080`).

---

## Executing Simulations

Open the **Simulation Control** tab in the dashboard (`http://localhost:5173`):

1. **Start Simulation / Stop Simulation**: Toggle continuous virtual-thread telemetry generation across 100 solar panels, 50 home batteries, and 20 zone feeder monitors.
2. **Trigger Storm**:
   - Reduces solar generation across ~75% of solar panels (`LOW_GENERATION`, yellow markers on the map).
   - Streams concurrent telemetry updates through Java 21 Virtual Threads into Kafka (`iot-telemetry`).
   - Evaluates zone load & generation deficit and transitions batteries via Spring State Machine (`START_DISCHARGING` -> orange markers).
   - Displays `"STORM DETECTED – SOLAR GENERATION DROPPED"` banner, affected solar nodes, and activated discharging batteries, plus live animated power redistribution flow lines on the GIS map.
3. **Increase Power Demand**: Pushes feeder demand above the configurable `80%` threshold to trigger battery discharging and regional balancing.
4. **Simulate Device Failure**: Triggers `DEVICE_FAILURE` via Spring State Machine (`FAULT` state -> red markers).
5. **Restore Normal Conditions**: Restores solar irradiance, balances demand, clears alerts, and recovers faulted devices via `RECOVER_DEVICE`.

---

## Concurrency & Load Testing (10,000 – 50,000+ Virtual Threads)

### Option A: From the Simulation Control UI
Use the **Java 21 Virtual Thread Concurrency Stress Test** card in the **Simulation Control** tab and pick **10,000**, **25,000**, or **50,000** concurrent virtual devices, then observe live metrics in **Performance & Loom**.

### Option B: Using the Load Testing Script
Run `scripts/load_test.py` (Python 3 stdlib only):

```bash
# Trigger 10,000 concurrent Java 21 Virtual Threads via backend stress engine
python scripts/load_test.py --mode virtual-threads --devices 10000

# Scale to 50,000 concurrent virtual-thread connections
python scripts/load_test.py --mode virtual-threads --devices 50000

# External concurrent HTTP batch load directly against Tomcat Virtual Threads -> Kafka
python scripts/load_test.py --mode batch --devices 10000 --batch-size 250 --workers 64

# Individual concurrent HTTP telemetry ingestion requests
python scripts/load_test.py --mode http --devices 2000 --workers 64
```

---

## REST & WebSocket API Reference

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/dashboard/overview` | Real-time KPIs, zones, energy flows, import/export, alerts, and recent events |
| `GET` | `/api/devices` | All devices (`?type=SOLAR_PANEL\|HOME_BATTERY\|GRID_MONITOR&zoneId=ZONE-A`) |
| `GET` | `/api/devices/{deviceId}/details` | Device electrical telemetry history, health, and recent events |
| `POST` | `/api/devices/register` | Register an IoT device via Virtual Thread ingestion |
| `PATCH` | `/api/devices/{deviceId}/status` | Update device operating state (including `OFFLINE`) & connection status |
| `GET` | `/api/batteries` | Retrieve all BESS batteries |
| `GET` | `/api/batteries/{batteryId}/details` | BESS SOC/temperature history & Spring State Machine transition timeline |
| `POST` | `/api/batteries/{batteryId}/transition` | Trigger Spring State Machine event (`START_CHARGING`, `START_DISCHARGING`, `STOP_CHARGING`, `STOP_DISCHARGING`, `DEVICE_FAILURE`, `RECOVER_DEVICE`) |
| `GET` | `/api/events` | Chronological event timeline (`?limit=200`) |
| `GET` | `/api/events/summary` | Summary counts (total, active alerts, critical, unacknowledged, resolved) |
| `POST` | `/api/events/{eventId}/acknowledge` | Acknowledge an event without marking it resolved |
| `POST` | `/api/events/{eventId}/resolve` | Resolve an event |
| `GET` | `/api/events/export` | Export events to CSV |
| `GET` | `/api/analytics?range=15m\|1h\|24h\|7d` | Time-windowed solar, consumption, battery, import/export, and zone analytics |
| `GET` | `/api/metrics/performance` | Virtual threads, Kafka counters, latency, throughput, and JVM memory |
| `GET` | `/api/health/system` | Actuator, Micrometer, Kafka producer/consumer, and WebSocket health status |
| `GET/PUT` | `/api/config/thresholds` | View or update battery/demand thresholds |
| `POST` | `/api/telemetry/ingest` | Ingest a single validated telemetry payload |
| `POST` | `/api/telemetry/ingest-batch` | Ingest a concurrent batch of telemetry payloads |
| `POST` | `/api/simulation/start \| stop \| storm \| demand \| restore \| failure \| stress-test` | Simulation Control Center actions |
| `WS` | `/ws/grid` | Real-time WebSocket stream (`DASHBOARD_UPDATE`, `DEVICE_UPDATE`, `EVENT`, `EVENT_UPDATED`, `ALERT`, `METRICS_UPDATE`) |

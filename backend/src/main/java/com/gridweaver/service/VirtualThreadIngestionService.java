package com.gridweaver.service;

import com.gridweaver.model.ApiRequests.DeviceRegistrationRequest;
import com.gridweaver.model.ApiRequests.DeviceStatusUpdateRequest;
import com.gridweaver.model.BatteryState;
import com.gridweaver.model.DeviceOperatingState;
import com.gridweaver.model.DeviceType;
import com.gridweaver.model.EventSeverity;
import com.gridweaver.model.GridEvent;
import com.gridweaver.model.MicrogridDevice;
import com.gridweaver.model.TelemetryPayload;
import com.gridweaver.repository.InMemoryGridRepository;
import com.gridweaver.repository.InMemoryGridRepository.ZoneDefinition;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;

/**
 * Virtual Thread IoT Ingestion Layer powered by Java 21 Project Loom virtual threads.
 */
@Service
public class VirtualThreadIngestionService {

    private final ExecutorService virtualThreadExecutor;
    private final InMemoryGridRepository repository;
    private final KafkaPublisherService kafkaPublisher;
    private final MetricsService metricsService;
    private final GridWebSocketHandler webSocketHandler;

    public VirtualThreadIngestionService(
            @Qualifier("virtualThreadExecutor") ExecutorService virtualThreadExecutor,
            InMemoryGridRepository repository,
            KafkaPublisherService kafkaPublisher,
            MetricsService metricsService,
            GridWebSocketHandler webSocketHandler
    ) {
        this.virtualThreadExecutor = virtualThreadExecutor;
        this.repository = repository;
        this.kafkaPublisher = kafkaPublisher;
        this.metricsService = metricsService;
        this.webSocketHandler = webSocketHandler;
    }

    public CompletableFuture<Map<String, Object>> ingestTelemetryAsync(TelemetryPayload payload) {
        return CompletableFuture.supplyAsync(() -> ingestOnCurrentVirtualThread(payload), virtualThreadExecutor);
    }

    public Map<String, Object> ingestOnCurrentVirtualThread(TelemetryPayload payload) {
        metricsService.recordEventReceived();
        long startNanos = System.nanoTime();
        metricsService.incrementActiveVirtualThreads();
        try {
            if (!Thread.currentThread().isVirtual()) {
                throw new IllegalStateException("Expected execution on Java 21 Virtual Thread");
            }
            kafkaPublisher.publishTelemetry(payload);
            long duration = System.nanoTime() - startNanos;
            metricsService.recordIngestionLatency(duration);
            return Map.of(
                    "status", "ACCEPTED",
                    "deviceId", payload.deviceId(),
                    "virtualThread", Thread.currentThread().toString(),
                    "isVirtual", Thread.currentThread().isVirtual(),
                    "ingestionLatencyMs", Math.round((duration / 1_000_000.0) * 100.0) / 100.0
            );
        } catch (Exception e) {
            metricsService.recordError();
            throw e;
        } finally {
            metricsService.decrementActiveVirtualThreads();
        }
    }

    public CompletableFuture<Map<String, Object>> ingestBatchAsync(List<TelemetryPayload> payloads) {
        List<CompletableFuture<Map<String, Object>>> futures = payloads.stream()
                .map(this::ingestTelemetryAsync)
                .toList();

        return CompletableFuture.allOf(futures.toArray(CompletableFuture[]::new))
                .thenApply(ignored -> Map.of(
                        "status", "BATCH_ACCEPTED",
                        "acceptedCount", payloads.size(),
                        "timestamp", Instant.now()
                ));
    }

    public CompletableFuture<MicrogridDevice> registerDeviceAsync(DeviceRegistrationRequest request) {
        return CompletableFuture.supplyAsync(() -> {
            long startNanos = System.nanoTime();
            metricsService.incrementActiveVirtualThreads();
            try {
                ZoneDefinition zone = repository.resolveZoneOrDefault(request.zoneId());
                Instant now = Instant.now();
                BatteryState batteryState = request.type() == DeviceType.HOME_BATTERY ? BatteryState.IDLE : null;
                DeviceOperatingState opState = switch (request.type()) {
                    case SOLAR_PANEL, GRID_MONITOR -> DeviceOperatingState.NORMAL;
                    case HOME_BATTERY -> DeviceOperatingState.IDLE;
                };

                MicrogridDevice device = new MicrogridDevice(
                        request.deviceId(),
                        request.name(),
                        request.type(),
                        zone.zoneId(),
                        zone.zoneName(),
                        request.latitude(),
                        request.longitude(),
                        request.ratedCapacityKw(),
                        request.batteryCapacityKwh(),
                        request.type() == DeviceType.SOLAR_PANEL ? request.ratedCapacityKw() * 0.75 : 0.0,
                        request.type() == DeviceType.GRID_MONITOR ? request.ratedCapacityKw() * 0.65 : 0.0,
                        request.type() == DeviceType.HOME_BATTERY ? request.batteryPercentage() : 0.0,
                        opState,
                        batteryState,
                        null,
                        now,
                        true,
                        request.simulated()
                );

                repository.saveDevice(device);
                metricsService.setActiveDeviceConnections(repository.countDevices());

                GridEvent event = new GridEvent(
                        "EVT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                        now,
                        device.getDeviceId(),
                        device.getZoneId(),
                        "DEVICE_REGISTERED",
                        "NONE",
                        opState.name(),
                        "Registered " + device.getType() + " in " + device.getZoneId() + " via Virtual Thread",
                        EventSeverity.SUCCESS,
                        "VirtualThreadIngestionService",
                        device.isSimulated()
                );
                repository.addEvent(event);

                kafkaPublisher.publishDeviceStatus(device.getDeviceId(), Map.of(
                        "deviceId", device.getDeviceId(),
                        "action", "REGISTERED",
                        "operatingState", opState.name(),
                        "zoneId", device.getZoneId(),
                        "timestamp", now.toString()
                ));

                webSocketHandler.broadcast("DEVICE_UPDATE", device.copy());
                webSocketHandler.broadcast("EVENT", event);
                metricsService.recordEventProcessed(System.nanoTime() - startNanos);
                return device.copy();
            } finally {
                metricsService.decrementActiveVirtualThreads();
            }
        }, virtualThreadExecutor);
    }

    public CompletableFuture<MicrogridDevice> updateDeviceStatusAsync(String deviceId, DeviceStatusUpdateRequest request) {
        return CompletableFuture.supplyAsync(() -> {
            long startNanos = System.nanoTime();
            metricsService.incrementActiveVirtualThreads();
            try {
                MicrogridDevice device = repository.findDevice(deviceId)
                        .orElseThrow(() -> new NoSuchElementException("Device not found: " + deviceId));

                DeviceOperatingState prev = device.getOperatingState();
                Instant now = Instant.now();
                device.setOperatingState(request.operatingState());
                device.setConnectionActive(request.connectionActive() && request.operatingState() != DeviceOperatingState.OFFLINE);
                device.setLastUpdated(now);

                if (request.operatingState() == DeviceOperatingState.FAULT) {
                    device.setCurrentGenerationKw(0.0);
                    device.setCurrentConsumptionKw(0.0);
                    device.setCurrentA(0.0);
                    device.setDeviceHealthPct(35.0);
                    device.setConnectivityStatus("DEGRADED");
                    device.setFaultReason(request.reason() != null ? request.reason() : "Manual fault status update");
                    if (device.getType() == DeviceType.HOME_BATTERY) {
                        device.setBatteryState(BatteryState.FAULT);
                    }
                } else if (request.operatingState() == DeviceOperatingState.OFFLINE) {
                    device.setCurrentGenerationKw(0.0);
                    device.setCurrentConsumptionKw(0.0);
                    device.setCurrentA(0.0);
                    device.setConnectivityStatus("OFFLINE");
                    device.setConnectionActive(false);
                    device.setFaultReason(request.reason() != null ? request.reason() : "Device offline / unreachable");
                } else if (prev == DeviceOperatingState.FAULT || prev == DeviceOperatingState.OFFLINE) {
                    device.setFaultReason(null);
                    device.setDeviceHealthPct(device.getStateOfHealthPct());
                    device.setConnectivityStatus("ONLINE");
                    device.setConnectionActive(true);
                    if (device.getType() == DeviceType.HOME_BATTERY) {
                        device.setBatteryState(BatteryState.IDLE);
                    }
                }

                EventSeverity severity = switch (request.operatingState()) {
                    case FAULT -> EventSeverity.CRITICAL;
                    case OFFLINE, LOW_GENERATION -> EventSeverity.WARNING;
                    case NORMAL, IDLE -> (prev == DeviceOperatingState.FAULT || prev == DeviceOperatingState.OFFLINE)
                            ? EventSeverity.SUCCESS : EventSeverity.INFO;
                    default -> EventSeverity.INFO;
                };

                GridEvent event = new GridEvent(
                        "EVT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                        now,
                        deviceId,
                        device.getZoneId(),
                        "DEVICE_STATUS_UPDATE",
                        prev.name(),
                        request.operatingState().name(),
                        request.reason() != null ? request.reason() : "Device status updated via ingestion layer",
                        severity,
                        "VirtualThreadIngestionService",
                        device.isSimulated()
                );
                repository.addEvent(event);

                kafkaPublisher.publishDeviceStatus(deviceId, Map.of(
                        "deviceId", deviceId,
                        "previousState", prev.name(),
                        "newState", request.operatingState().name(),
                        "connectionActive", device.isConnectionActive(),
                        "timestamp", now.toString()
                ));

                webSocketHandler.broadcast("DEVICE_UPDATE", device.copy());
                webSocketHandler.broadcast("EVENT", event);
                metricsService.recordEventProcessed(System.nanoTime() - startNanos);
                return device.copy();
            } finally {
                metricsService.decrementActiveVirtualThreads();
            }
        }, virtualThreadExecutor);
    }
}

package com.gridweaver.service;

import com.gridweaver.config.GridWeaverProperties;
import com.gridweaver.model.ApiRequests.SimulationStatusResponse;
import com.gridweaver.model.BatteryEvent;
import com.gridweaver.model.BatteryState;
import com.gridweaver.model.DeviceOperatingState;
import com.gridweaver.model.DeviceTelemetryPoint;
import com.gridweaver.model.DeviceType;
import com.gridweaver.model.EventSeverity;
import com.gridweaver.model.GridEvent;
import com.gridweaver.model.MicrogridDevice;
import com.gridweaver.model.SimulationScenario;
import com.gridweaver.model.TelemetryPayload;
import com.gridweaver.repository.InMemoryGridRepository;
import com.gridweaver.repository.InMemoryGridRepository.ZoneDefinition;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Simulated IoT microgrid generator and scenario controller (Storm, Peak Demand, Faults, Concurrency Stress Test).
 */
@Service
public class IoTSimulatorService {

    private static final Logger log = LoggerFactory.getLogger(IoTSimulatorService.class);
    private static final DateTimeFormatter TIME_LABEL_FMT = DateTimeFormatter.ofPattern("HH:mm:ss")
            .withZone(ZoneId.systemDefault());

    private final InMemoryGridRepository repository;
    private final VirtualThreadIngestionService ingestionService;
    private final BatteryStateMachineService batteryStateMachineService;
    private final GridEvaluationService evaluationService;
    private final MetricsService metricsService;
    private final GridWebSocketHandler webSocketHandler;
    private final GridWeaverProperties properties;
    private final ExecutorService virtualThreadExecutor;
    private final Random random = new Random(42L);

    public IoTSimulatorService(
            InMemoryGridRepository repository,
            VirtualThreadIngestionService ingestionService,
            BatteryStateMachineService batteryStateMachineService,
            GridEvaluationService evaluationService,
            MetricsService metricsService,
            GridWebSocketHandler webSocketHandler,
            GridWeaverProperties properties,
            @Qualifier("virtualThreadExecutor") ExecutorService virtualThreadExecutor
    ) {
        this.repository = repository;
        this.ingestionService = ingestionService;
        this.batteryStateMachineService = batteryStateMachineService;
        this.evaluationService = evaluationService;
        this.metricsService = metricsService;
        this.webSocketHandler = webSocketHandler;
        this.properties = properties;
        this.virtualThreadExecutor = virtualThreadExecutor;
    }

    @PostConstruct
    public void initializeCityMicrogrid() {
        int solarCount = properties.getSimulator().getInitialSolarNodes();
        int batteryCount = properties.getSimulator().getInitialBatteryNodes();
        int monitorCount = properties.getSimulator().getInitialMonitorNodes();

        List<ZoneDefinition> zones = InMemoryGridRepository.ZONE_DEFINITIONS;
        Instant now = Instant.now();

        for (int i = 1; i <= solarCount; i++) {
            ZoneDefinition zone = zones.get((i - 1) % zones.size());
            double lat = zone.centerLat() + randomOffset(zone.spreadDegrees());
            double lng = zone.centerLng() + randomOffset(zone.spreadDegrees());
            double ratedKw = round2(4.5 + random.nextDouble() * 3.0);
            double genKw = round2(ratedKw * (0.72 + random.nextDouble() * 0.22));
            String id = String.format("SOLAR-%03d", i);

            MicrogridDevice solarDevice = new MicrogridDevice(
                    id,
                    "Solar Array " + i,
                    DeviceType.SOLAR_PANEL,
                    zone.zoneId(),
                    zone.zoneName(),
                    lat,
                    lng,
                    ratedKw,
                    0.0,
                    genKw,
                    0.0,
                    0.0,
                    DeviceOperatingState.NORMAL,
                    null,
                    null,
                    now,
                    true,
                    true
            );
            solarDevice.setStateOfHealthPct(round2(95.5 + random.nextDouble() * 4.2));
            solarDevice.setDeviceHealthPct(solarDevice.getStateOfHealthPct());
            solarDevice.setTemperatureC(round2(33.0 + random.nextDouble() * 7.0));
            solarDevice.setVoltageV(382.0);
            solarDevice.setCurrentA(round2((genKw * 1000.0) / 382.0));
            repository.saveDevice(solarDevice);
            seedDeviceHistory(solarDevice, now);
        }

        for (int i = 1; i <= batteryCount; i++) {
            ZoneDefinition zone = zones.get((i - 1) % zones.size());
            double lat = zone.centerLat() + randomOffset(zone.spreadDegrees());
            double lng = zone.centerLng() + randomOffset(zone.spreadDegrees());
            double capacityKwh = round2(18.0 + random.nextDouble() * 14.0);
            double ratedKw = round2(8.0 + random.nextDouble() * 5.0);
            double pct = round2(45.0 + random.nextDouble() * 42.0);
            BatteryState initialState = i % 3 == 0 ? BatteryState.IDLE : BatteryState.CHARGING;
            DeviceOperatingState opState = initialState == BatteryState.CHARGING
                    ? DeviceOperatingState.CHARGING
                    : DeviceOperatingState.IDLE;
            String id = String.format("BAT-%03d", i);
            double chargeKw = initialState == BatteryState.CHARGING ? round2(ratedKw * 0.75) : 0.0;

            MicrogridDevice batDevice = new MicrogridDevice(
                    id,
                    "Home Battery " + i,
                    DeviceType.HOME_BATTERY,
                    zone.zoneId(),
                    zone.zoneName(),
                    lat,
                    lng,
                    ratedKw,
                    capacityKwh,
                    0.0,
                    chargeKw,
                    pct,
                    opState,
                    initialState,
                    null,
                    now,
                    true,
                    true
            );
            batDevice.setStateOfHealthPct(round2(94.0 + random.nextDouble() * 5.6));
            batDevice.setDeviceHealthPct(batDevice.getStateOfHealthPct());
            batDevice.setTemperatureC(round2(initialState == BatteryState.CHARGING ? 30.2 + random.nextDouble() * 2.5 : 26.2 + random.nextDouble() * 1.8));
            batDevice.setVoltageV(initialState == BatteryState.CHARGING ? 424.0 : 410.0);
            batDevice.setCurrentA(initialState == BatteryState.CHARGING ? round2(-(chargeKw * 1000.0) / 424.0) : 0.0);
            repository.saveDevice(batDevice);
            seedDeviceHistory(batDevice, now);
        }

        for (int i = 1; i <= monitorCount; i++) {
            ZoneDefinition zone = zones.get((i - 1) % zones.size());
            double lat = zone.centerLat() + randomOffset(zone.spreadDegrees() * 0.85);
            double lng = zone.centerLng() + randomOffset(zone.spreadDegrees() * 0.85);
            double ratedKw = round2(22.0 + random.nextDouble() * 10.0);
            // Zone B (Downtown) has slightly higher baseline demand for organic regional balancing
            double baseMultiplier = zone.zoneId().equals("ZONE-B") ? 0.92 : 0.65;
            double demandKw = round2(ratedKw * (baseMultiplier + random.nextDouble() * 0.12));
            String id = String.format("MON-%03d", i);

            MicrogridDevice monDevice = new MicrogridDevice(
                    id,
                    "Grid Feeder Monitor " + i,
                    DeviceType.GRID_MONITOR,
                    zone.zoneId(),
                    zone.zoneName(),
                    lat,
                    lng,
                    ratedKw,
                    0.0,
                    0.0,
                    demandKw,
                    0.0,
                    DeviceOperatingState.NORMAL,
                    null,
                    null,
                    now,
                    true,
                    true
            );
            monDevice.setStateOfHealthPct(round2(98.0 + random.nextDouble() * 1.8));
            monDevice.setDeviceHealthPct(monDevice.getStateOfHealthPct());
            monDevice.setTemperatureC(round2(34.0 + random.nextDouble() * 4.0));
            monDevice.setVoltageV(480.0);
            monDevice.setCurrentA(round2((demandKw * 1000.0) / 480.0));
            repository.saveDevice(monDevice);
            seedDeviceHistory(monDevice, now);
        }

        metricsService.setActiveDeviceConnections(repository.countDevices());
        evaluationService.setSimulationRunning(properties.getSimulator().isAutoStart());
        evaluationService.evaluateGridAndBroadcast(false, true);

        repository.addEvent(new GridEvent(
                "EVT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                now,
                "GRID-CORE",
                "ALL",
                "SIMULATOR_INITIALIZED",
                "OFFLINE",
                "NORMAL",
                String.format("Initialized %d solar nodes, %d home batteries, and %d zone monitors across 4 zones",
                        solarCount, batteryCount, monitorCount),
                EventSeverity.INFO,
                "IoTSimulatorService",
                true
        ));
        log.info("Initialized GridWeaver simulator with {} total devices", repository.countDevices());
    }

    @Scheduled(fixedDelayString = "${gridweaver.simulator.tick-interval-ms:2000}")
    public void scheduledSimulationTick() {
        if (!evaluationService.isSimulationRunning()) {
            return;
        }
        emitSimulatedTelemetryTick();
    }

    public void emitSimulatedTelemetryTick() {
        List<MicrogridDevice> devices = repository.findAllDevicesSnapshot();
        List<TelemetryPayload> batch = new ArrayList<>(devices.size());
        Instant now = Instant.now();

        for (MicrogridDevice d : devices) {
            if (d.getOperatingState() == DeviceOperatingState.FAULT
                    || d.getOperatingState() == DeviceOperatingState.OFFLINE) {
                continue;
            }
            if (d.getType() == DeviceType.SOLAR_PANEL) {
                double factor = evaluationService.isStormActive()
                        ? (isStormImpactedZone(d.getZoneId()) ? (0.10 + random.nextDouble() * 0.16) : (0.28 + random.nextDouble() * 0.22))
                        : (0.68 + random.nextDouble() * 0.27);
                double gen = round2(d.getRatedCapacityKw() * factor);
                batch.add(new TelemetryPayload(
                        d.getDeviceId(), d.getType(), d.getZoneId(),
                        d.getLatitude(), d.getLongitude(),
                        gen, 0.0, 0.0, false, null, now, true
                ));
            } else if (d.getType() == DeviceType.HOME_BATTERY) {
                double pct = d.getBatteryPercentage();
                double gen = 0.0;
                double cons = 0.0;
                if (d.getBatteryState() == BatteryState.CHARGING) {
                    pct = Math.min(100.0, pct + 1.15);
                    cons = round2(d.getRatedCapacityKw() * 0.85);
                } else if (d.getBatteryState() == BatteryState.DISCHARGING) {
                    pct = Math.max(0.0, pct - 1.35);
                    gen = round2(d.getRatedCapacityKw() * 0.92);
                }
                batch.add(new TelemetryPayload(
                        d.getDeviceId(), d.getType(), d.getZoneId(),
                        d.getLatitude(), d.getLongitude(),
                        gen, cons, round2(pct), false, null, now, true
                ));
            } else if (d.getType() == DeviceType.GRID_MONITOR) {
                double zoneBias = d.getZoneId().equals("ZONE-B") ? 1.15 : 0.72;
                double demandBoost = evaluationService.isHighDemandActive() ? 1.48 : (evaluationService.isStormActive() ? 1.12 : 1.0);
                double demand = round2(d.getRatedCapacityKw() * zoneBias * demandBoost * (0.90 + random.nextDouble() * 0.18));
                batch.add(new TelemetryPayload(
                        d.getDeviceId(), d.getType(), d.getZoneId(),
                        d.getLatitude(), d.getLongitude(),
                        0.0, demand, 0.0, false, null, now, true
                ));
            }
        }

        if (!batch.isEmpty()) {
            ingestionService.ingestBatchAsync(batch);
        }
        evaluationService.evaluateGridAndBroadcast(true, true);
        webSocketHandler.broadcast("METRICS_UPDATE", metricsService.snapshot());
    }

    public SimulationStatusResponse startSimulation() {
        evaluationService.setSimulationRunning(true);
        if (evaluationService.getCurrentScenario() == SimulationScenario.IDLE) {
            evaluationService.setCurrentScenario(SimulationScenario.NORMAL);
        }
        evaluationService.setLastActionTime(Instant.now());
        evaluationService.setStatusMessage("Live IoT virtual-thread telemetry simulation running");

        GridEvent evt = new GridEvent(
                "EVT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                Instant.now(),
                "SIMULATOR",
                "ALL",
                "SIMULATION_STARTED",
                "STOPPED",
                "RUNNING",
                "Started live virtual-thread IoT telemetry simulation",
                EventSeverity.INFO,
                "SimulationControlCenter",
                true
        );
        repository.addEvent(evt);
        webSocketHandler.broadcast("EVENT", evt);
        evaluationService.evaluateGridAndBroadcast(true, false);
        return getSimulationStatus();
    }

    public SimulationStatusResponse stopSimulation() {
        evaluationService.setSimulationRunning(false);
        evaluationService.setLastActionTime(Instant.now());
        evaluationService.setStatusMessage("Telemetry simulation paused by operator");

        GridEvent evt = new GridEvent(
                "EVT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                Instant.now(),
                "SIMULATOR",
                "ALL",
                "SIMULATION_STOPPED",
                "RUNNING",
                "PAUSED",
                "Paused scheduled IoT telemetry simulation",
                EventSeverity.WARNING,
                "SimulationControlCenter",
                true
        );
        repository.addEvent(evt);
        webSocketHandler.broadcast("EVENT", evt);
        evaluationService.evaluateGridAndBroadcast(false, false);
        return getSimulationStatus();
    }

    public SimulationStatusResponse triggerStorm() {
        Instant now = Instant.now();
        evaluationService.setSimulationRunning(true);
        evaluationService.setStormActive(true);
        evaluationService.setCurrentScenario(SimulationScenario.STORM);
        evaluationService.setLastActionTime(now);

        List<MicrogridDevice> solarPanels = repository.findDevicesByType(DeviceType.SOLAR_PANEL);
        List<String> affectedSolarIds = new ArrayList<>();
        List<TelemetryPayload> stormTelemetry = new ArrayList<>();

        for (int i = 0; i < solarPanels.size(); i++) {
            MicrogridDevice panel = solarPanels.get(i);
            if (panel.getOperatingState() == DeviceOperatingState.FAULT) continue;

            // Drop generation across ~75% of solar nodes
            boolean impacted = (i % 4 != 0);
            double dropFactor = impacted ? (0.10 + random.nextDouble() * 0.14) : (0.40 + random.nextDouble() * 0.15);
            double newGen = round2(panel.getRatedCapacityKw() * dropFactor);

            if (impacted) {
                affectedSolarIds.add(panel.getDeviceId());
            }
            TelemetryPayload payload = new TelemetryPayload(
                    panel.getDeviceId(),
                    DeviceType.SOLAR_PANEL,
                    panel.getZoneId(),
                    panel.getLatitude(),
                    panel.getLongitude(),
                    newGen,
                    0.0,
                    0.0,
                    false,
                    null,
                    now,
                    true
            );
            stormTelemetry.add(payload);
            evaluationService.applyTelemetryToDevice(payload);
        }

        // Send concurrent telemetry events via Virtual Thread Ingestion Layer -> Kafka
        ingestionService.ingestBatchAsync(stormTelemetry);

        // Immediately evaluate grid imbalance & trigger battery State Machine discharging
        evaluationService.setLastAffectedSolarNodes(affectedSolarIds);
        evaluationService.setLastActivatedBatteryNodes(List.of());
        evaluationService.evaluateGridAndBroadcast(true, true);

        List<String> dischargingBatteryIds = repository.findDevicesByType(DeviceType.HOME_BATTERY).stream()
                .filter(b -> b.getBatteryState() == BatteryState.DISCHARGING)
                .map(MicrogridDevice::getDeviceId)
                .toList();

        evaluationService.setLastActivatedBatteryNodes(dischargingBatteryIds);
        evaluationService.setStatusMessage(String.format(
                "STORM DETECTED – SOLAR GENERATION DROPPED across %d solar nodes; %d batteries discharging to stabilize grid",
                affectedSolarIds.size(), dischargingBatteryIds.size()
        ));

        GridEvent stormEvent = new GridEvent(
                "EVT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                now,
                "STORM-FRONT",
                "ALL",
                "STORM_TRIGGERED",
                "NORMAL",
                "STORM_ACTIVE",
                String.format("STORM DETECTED – SOLAR GENERATION DROPPED: %d solar panels degraded, %d batteries activated",
                        affectedSolarIds.size(), dischargingBatteryIds.size()),
                EventSeverity.CRITICAL,
                "SimulationControlCenter",
                true
        );
        repository.addEvent(stormEvent);
        webSocketHandler.broadcast("EVENT", stormEvent);

        evaluationService.raiseAlert(
                "STORM DETECTED – SOLAR GENERATION DROPPED",
                String.format("Severe cloud cover reduced solar generation across %d simulated solar nodes. %d batteries activated via Spring State Machine to stabilize grid zones.",
                        affectedSolarIds.size(), dischargingBatteryIds.size()),
                EventSeverity.CRITICAL,
                "ALL",
                affectedSolarIds.stream().limit(20).toList(),
                dischargingBatteryIds.stream().limit(20).toList()
        );

        evaluationService.evaluateGridAndBroadcast(false, false);
        return getSimulationStatus();
    }

    public SimulationStatusResponse increaseDemand() {
        Instant now = Instant.now();
        evaluationService.setSimulationRunning(true);
        evaluationService.setHighDemandActive(true);
        evaluationService.setCurrentScenario(SimulationScenario.HIGH_DEMAND);
        evaluationService.setLastActionTime(now);

        List<MicrogridDevice> monitors = repository.findDevicesByType(DeviceType.GRID_MONITOR);
        List<TelemetryPayload> burst = new ArrayList<>();
        for (MicrogridDevice m : monitors) {
            if (m.getOperatingState() == DeviceOperatingState.FAULT) continue;
            double spikedDemand = round2(m.getRatedCapacityKw() * (1.28 + random.nextDouble() * 0.22));
            TelemetryPayload payload = new TelemetryPayload(
                    m.getDeviceId(), m.getType(), m.getZoneId(),
                    m.getLatitude(), m.getLongitude(),
                    0.0, spikedDemand, 0.0, false, null, now, true
            );
            burst.add(payload);
            evaluationService.applyTelemetryToDevice(payload);
        }

        ingestionService.ingestBatchAsync(burst);
        evaluationService.evaluateGridAndBroadcast(true, true);

        List<String> dischargingBatteries = repository.findDevicesByType(DeviceType.HOME_BATTERY).stream()
                .filter(b -> b.getBatteryState() == BatteryState.DISCHARGING)
                .map(MicrogridDevice::getDeviceId)
                .toList();
        evaluationService.setLastActivatedBatteryNodes(dischargingBatteries);
        evaluationService.setStatusMessage("High electricity demand surge (>80% threshold) active across zones");

        GridEvent evt = new GridEvent(
                "EVT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                now,
                "DEMAND-SPIKE",
                "ALL",
                "DEMAND_INCREASED",
                "NORMAL",
                "HIGH_DEMAND",
                String.format("Simulated peak demand surge across %d feeders; %d batteries discharging",
                        monitors.size(), dischargingBatteries.size()),
                EventSeverity.WARNING,
                "SimulationControlCenter",
                true
        );
        repository.addEvent(evt);
        webSocketHandler.broadcast("EVENT", evt);

        evaluationService.raiseAlert(
                "PEAK DEMAND SURGE DETECTED",
                String.format("Grid demand exceeded %.0f%% threshold across commercial & industrial zones; %d batteries discharging.",
                        properties.getThresholds().getDemandDischargeThresholdPct(), dischargingBatteries.size()),
                EventSeverity.WARNING,
                "ALL",
                List.of(),
                dischargingBatteries.stream().limit(15).toList()
        );

        return getSimulationStatus();
    }

    public SimulationStatusResponse restoreNormalConditions() {
        Instant now = Instant.now();
        evaluationService.setSimulationRunning(true);
        evaluationService.setStormActive(false);
        evaluationService.setHighDemandActive(false);
        evaluationService.setCurrentScenario(SimulationScenario.NORMAL);
        evaluationService.setLastActionTime(now);
        evaluationService.setLastAffectedSolarNodes(List.of());
        evaluationService.setLastActivatedBatteryNodes(List.of());
        repository.clearActiveAlerts();

        List<TelemetryPayload> recoveryBatch = new ArrayList<>();
        for (MicrogridDevice d : repository.findAllDevicesRaw()) {
            if (d.getOperatingState() == DeviceOperatingState.FAULT
                    || d.getOperatingState() == DeviceOperatingState.OFFLINE) {
                if (d.getType() == DeviceType.HOME_BATTERY) {
                    if (d.getOperatingState() == DeviceOperatingState.FAULT) {
                        batteryStateMachineService.transitionBattery(
                                d.getDeviceId(),
                                BatteryEvent.RECOVER_DEVICE,
                                "Normal conditions restored by operator",
                                "SimulationControlCenter",
                                false
                        );
                    } else {
                        d.setOperatingState(DeviceOperatingState.IDLE);
                        d.setBatteryState(BatteryState.IDLE);
                        d.setConnectionActive(true);
                        d.setFaultReason(null);
                        d.setLastUpdated(now);
                    }
                } else {
                    d.setOperatingState(DeviceOperatingState.NORMAL);
                    d.setConnectionActive(true);
                    d.setDeviceHealthPct(d.getStateOfHealthPct());
                    d.setFaultReason(null);
                    d.setLastUpdated(now);
                }
            }

            if (d.getType() == DeviceType.SOLAR_PANEL) {
                double restoredGen = round2(d.getRatedCapacityKw() * (0.76 + random.nextDouble() * 0.18));
                TelemetryPayload p = new TelemetryPayload(
                        d.getDeviceId(), d.getType(), d.getZoneId(),
                        d.getLatitude(), d.getLongitude(),
                        restoredGen, 0.0, 0.0, false, null, now, true
                );
                recoveryBatch.add(p);
                evaluationService.applyTelemetryToDevice(p);
            } else if (d.getType() == DeviceType.GRID_MONITOR) {
                double base = d.getZoneId().equals("ZONE-B") ? 0.88 : 0.62;
                double restoredDemand = round2(d.getRatedCapacityKw() * base);
                TelemetryPayload p = new TelemetryPayload(
                        d.getDeviceId(), d.getType(), d.getZoneId(),
                        d.getLatitude(), d.getLongitude(),
                        0.0, restoredDemand, 0.0, false, null, now, true
                );
                recoveryBatch.add(p);
                evaluationService.applyTelemetryToDevice(p);
            } else if (d.getType() == DeviceType.HOME_BATTERY && d.getBatteryPercentage() < 35.0) {
                d.setBatteryPercentage(55.0);
            }
        }

        ingestionService.ingestBatchAsync(recoveryBatch);
        evaluationService.setStatusMessage("Normal solar generation and balanced demand restored across all zones");
        evaluationService.evaluateGridAndBroadcast(true, true);

        GridEvent evt = new GridEvent(
                "EVT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                now,
                "GRID-CORE",
                "ALL",
                "NORMAL_RESTORED",
                "ALERT",
                "NORMAL",
                "Battery support and normalized solar generation restored microgrid balance across all zones.",
                EventSeverity.SUCCESS,
                "SimulationControlCenter",
                true
        );
        repository.addEvent(evt);
        webSocketHandler.broadcast("EVENT", evt);
        return getSimulationStatus();
    }

    private void seedDeviceHistory(MicrogridDevice device, Instant now) {
        for (int s = 8; s >= 1; s--) {
            Instant ts = now.minusSeconds(s * 15L);
            double jitter = 0.94 + random.nextDouble() * 0.12;
            repository.addDeviceTelemetryPoint(device.getDeviceId(), new DeviceTelemetryPoint(
                    ts,
                    TIME_LABEL_FMT.format(ts),
                    round2(device.getCurrentGenerationKw() * jitter),
                    round2(device.getCurrentConsumptionKw() * jitter),
                    device.getType() == DeviceType.HOME_BATTERY ? round2(Math.max(15.0, Math.min(99.0, device.getBatteryPercentage() - (s * 0.3)))) : 0.0,
                    round2(device.getTemperatureC() + (random.nextDouble() - 0.5)),
                    device.getVoltageV(),
                    round2(device.getCurrentA() * jitter)
            ));
        }
    }

    public SimulationStatusResponse simulateDeviceFailure(String targetDeviceId) {
        Instant now = Instant.now();
        evaluationService.setCurrentScenario(SimulationScenario.DEVICE_FAULT);
        evaluationService.setLastActionTime(now);

        List<MicrogridDevice> candidates = repository.findAllDevicesSnapshot().stream()
                .filter(d -> targetDeviceId == null || targetDeviceId.isBlank()
                        ? d.getOperatingState() != DeviceOperatingState.FAULT
                        : d.getDeviceId().equalsIgnoreCase(targetDeviceId))
                .toList();

        if (candidates.isEmpty()) {
            evaluationService.setStatusMessage("No healthy target device available to fault");
            return getSimulationStatus();
        }

        // Fault 1 battery and 1 solar panel when no explicit ID is passed for rich demonstration
        List<MicrogridDevice> toFault = new ArrayList<>();
        if (targetDeviceId != null && !targetDeviceId.isBlank()) {
            toFault.add(candidates.getFirst());
        } else {
            candidates.stream().filter(d -> d.getType() == DeviceType.HOME_BATTERY).findFirst().ifPresent(toFault::add);
            candidates.stream().filter(d -> d.getType() == DeviceType.SOLAR_PANEL).findFirst().ifPresent(toFault::add);
        }

        List<String> faultedIds = new ArrayList<>();
        for (MicrogridDevice target : toFault) {
            faultedIds.add(target.getDeviceId());
            if (target.getType() == DeviceType.HOME_BATTERY) {
                batteryStateMachineService.transitionBattery(
                        target.getDeviceId(),
                        BatteryEvent.DEVICE_FAILURE,
                        "Simulated thermal / inverter protection fault",
                        "SimulationControlCenter",
                        false
                );
            } else {
                TelemetryPayload faultPayload = new TelemetryPayload(
                        target.getDeviceId(), target.getType(), target.getZoneId(),
                        target.getLatitude(), target.getLongitude(),
                        0.0, 0.0, 0.0, true, "Simulated inverter hardware fault", now, true
                );
                ingestionService.ingestTelemetryAsync(faultPayload);
                evaluationService.applyTelemetryToDevice(faultPayload);
            }
        }

        evaluationService.setStatusMessage("Simulated device failure triggered on: " + String.join(", ", faultedIds));
        evaluationService.raiseAlert(
                "DEVICE FAILURE DETECTED",
                "Hardware fault reported on " + String.join(", ", faultedIds) + ". Affected nodes isolated.",
                EventSeverity.CRITICAL,
                toFault.getFirst().getZoneId(),
                faultedIds,
                List.of()
        );
        evaluationService.evaluateGridAndBroadcast(false, false);
        return getSimulationStatus();
    }

    /**
     * Launches 10,000 to 50,000+ concurrent Java 21 Virtual Threads simulating massive IoT telemetry scale
     * without overwhelming local hardware.
     */
    public SimulationStatusResponse runConcurrencyStressTest(int requestedDevices, int messagesPerDevice) {
        int deviceCount = Math.min(properties.getSimulator().getMaxStressDevices(), Math.max(100, requestedDevices));
        int msgsPerDevice = Math.min(10, Math.max(1, messagesPerDevice));

        evaluationService.setCurrentScenario(SimulationScenario.STRESS_TEST);
        evaluationService.setLastActionTime(Instant.now());
        evaluationService.setStatusMessage(String.format(
                "Running Java 21 Virtual Thread concurrency stress test: %,d concurrent devices x %d msgs",
                deviceCount, msgsPerDevice
        ));

        metricsService.startStressTest(deviceCount);

        Thread.ofVirtual().name("stress-coordinator").start(() -> {
            long baselineDevices = repository.countDevices();
            Semaphore kafkaBackpressure = new Semaphore(2500);
            CountDownLatch done = new CountDownLatch(deviceCount);
            AtomicInteger activeStressConnections = new AtomicInteger(0);
            List<ZoneDefinition> zones = InMemoryGridRepository.ZONE_DEFINITIONS;

            try {
                for (int i = 0; i < deviceCount; i++) {
                    final int idx = i;
                    virtualThreadExecutor.execute(() -> {
                        metricsService.incrementActiveVirtualThreads();
                        int currentConns = activeStressConnections.incrementAndGet();
                        if (idx % 200 == 0 || idx == deviceCount - 1) {
                            metricsService.setActiveDeviceConnections(baselineDevices + currentConns);
                        }
                        try {
                            ZoneDefinition z = zones.get(idx % zones.size());
                            String devId = "STRESS-VT-" + idx;
                            for (int m = 0; m < msgsPerDevice; m++) {
                                kafkaBackpressure.acquire();
                                try {
                                    TelemetryPayload payload = new TelemetryPayload(
                                            devId,
                                            idx % 3 == 0 ? DeviceType.HOME_BATTERY : DeviceType.SOLAR_PANEL,
                                            z.zoneId(),
                                            z.centerLat(),
                                            z.centerLng(),
                                            4.2,
                                            1.5,
                                            62.0,
                                            false,
                                            null,
                                            Instant.now(),
                                            true
                                    );
                                    ingestionService.ingestOnCurrentVirtualThread(payload);
                                    metricsService.addStressTestCompleted(1);
                                } finally {
                                    kafkaBackpressure.release();
                                }
                            }
                        } catch (InterruptedException ie) {
                            Thread.currentThread().interrupt();
                        } catch (Exception ex) {
                            metricsService.recordError();
                        } finally {
                            activeStressConnections.decrementAndGet();
                            metricsService.decrementActiveVirtualThreads();
                            done.countDown();
                        }
                    });
                }
                done.await();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } finally {
                metricsService.setActiveDeviceConnections(repository.countDevices());
                metricsService.finishStressTest();
                evaluationService.setCurrentScenario(evaluationService.isStormActive()
                        ? SimulationScenario.STORM
                        : SimulationScenario.NORMAL);
                evaluationService.setStatusMessage(String.format(
                        "Completed Java 21 Virtual Thread stress test: %,d concurrent virtual devices processed",
                        deviceCount
                ));

                GridEvent doneEvt = new GridEvent(
                        "EVT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                        Instant.now(),
                        "STRESS-ENGINE",
                        "ALL",
                        "STRESS_TEST_COMPLETED",
                        "RUNNING",
                        "COMPLETED",
                        String.format("Executed %,d concurrent virtual-thread device connections (%d messages total)",
                                deviceCount, (long) deviceCount * msgsPerDevice),
                        EventSeverity.INFO,
                        "VirtualThreadStressTester",
                        true
                );
                repository.addEvent(doneEvt);
                webSocketHandler.broadcast("EVENT", doneEvt);
                webSocketHandler.broadcast("METRICS_UPDATE", metricsService.snapshot());
            }
        });

        return getSimulationStatus();
    }

    public SimulationStatusResponse getSimulationStatus() {
        List<MicrogridDevice> devices = repository.findAllDevicesSnapshot();
        int solar = 0;
        int battery = 0;
        int monitor = 0;
        for (MicrogridDevice d : devices) {
            switch (d.getType()) {
                case SOLAR_PANEL -> solar++;
                case HOME_BATTERY -> battery++;
                case GRID_MONITOR -> monitor++;
            }
        }
        return new SimulationStatusResponse(
                evaluationService.isSimulationRunning(),
                evaluationService.getCurrentScenario(),
                evaluationService.isStormActive(),
                evaluationService.isHighDemandActive(),
                devices.size(),
                solar,
                battery,
                monitor,
                metricsService.getTotalProcessedEvents(),
                evaluationService.getLastActionTime(),
                evaluationService.getStatusMessage(),
                evaluationService.getLastAffectedSolarNodes(),
                evaluationService.getLastActivatedBatteryNodes(),
                true
        );
    }

    private boolean isStormImpactedZone(String zoneId) {
        return "ZONE-A".equals(zoneId) || "ZONE-B".equals(zoneId) || "ZONE-C".equals(zoneId);
    }

    private double randomOffset(double spread) {
        return (random.nextDouble() - 0.5) * 2.0 * spread;
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}

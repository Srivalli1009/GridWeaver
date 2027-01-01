package com.gridweaver.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gridweaver.config.GridWeaverProperties;
import com.gridweaver.model.BatteryEvent;
import com.gridweaver.model.BatteryState;
import com.gridweaver.model.DashboardOverview;
import com.gridweaver.model.DeviceOperatingState;
import com.gridweaver.model.DeviceTelemetryPoint;
import com.gridweaver.model.DeviceType;
import com.gridweaver.model.EnergyAnalyticsResponse;
import com.gridweaver.model.EnergyAnalyticsResponse.AnalyticsPoint;
import com.gridweaver.model.EnergyAnalyticsResponse.BatteryDistributionStats;
import com.gridweaver.model.EnergyAnalyticsResponse.ZoneAnalytics;
import com.gridweaver.model.EnergyFlowLink;
import com.gridweaver.model.EventSeverity;
import com.gridweaver.model.GridAlert;
import com.gridweaver.model.GridEvent;
import com.gridweaver.model.MicrogridDevice;
import com.gridweaver.model.PowerRedistribution;
import com.gridweaver.model.SimulationScenario;
import com.gridweaver.model.TelemetryPayload;
import com.gridweaver.model.ZoneStatus;
import com.gridweaver.repository.InMemoryGridRepository;
import com.gridweaver.repository.InMemoryGridRepository.ZoneDefinition;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.support.KafkaHeaders;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Kafka stream processor & microgrid state evaluator.
 * Consumes iot-telemetry, battery-events, grid-alerts, and device-status topics,
 * calculates zone load/stability, triggers Spring State Machine transitions, and balances regional power.
 */
@Service
public class GridEvaluationService {

    private static final Logger log = LoggerFactory.getLogger(GridEvaluationService.class);
    private static final DateTimeFormatter TIME_LABEL_FMT = DateTimeFormatter.ofPattern("HH:mm:ss")
            .withZone(ZoneId.systemDefault());

    private final InMemoryGridRepository repository;
    private final BatteryStateMachineService batteryStateMachineService;
    private final KafkaPublisherService kafkaPublisher;
    private final MetricsService metricsService;
    private final GridWebSocketHandler webSocketHandler;
    private final GridWeaverProperties properties;
    private final ObjectMapper objectMapper;

    private volatile boolean simulationRunning = true;
    private volatile boolean stormActive = false;
    private volatile boolean highDemandActive = false;
    private volatile SimulationScenario currentScenario = SimulationScenario.NORMAL;
    private volatile Instant lastActionTime = Instant.now();
    private volatile String statusMessage = "Microgrid operating in normal autonomous balancing mode";
    private volatile List<String> lastAffectedSolarNodes = List.of();
    private volatile List<String> lastActivatedBatteryNodes = List.of();
    private final AtomicBoolean evaluating = new AtomicBoolean(false);

    public GridEvaluationService(
            InMemoryGridRepository repository,
            BatteryStateMachineService batteryStateMachineService,
            KafkaPublisherService kafkaPublisher,
            MetricsService metricsService,
            GridWebSocketHandler webSocketHandler,
            GridWeaverProperties properties,
            ObjectMapper objectMapper
    ) {
        this.repository = repository;
        this.batteryStateMachineService = batteryStateMachineService;
        this.kafkaPublisher = kafkaPublisher;
        this.metricsService = metricsService;
        this.webSocketHandler = webSocketHandler;
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    @KafkaListener(
            topics = "${gridweaver.kafka.topics.telemetry}",
            groupId = "gridweaver-telemetry-engine",
            containerFactory = "kafkaListenerContainerFactory"
    )
    public void consumeTelemetry(String message, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic) {
        long start = System.nanoTime();
        try {
            TelemetryPayload payload = objectMapper.readValue(message, TelemetryPayload.class);
            metricsService.recordKafkaConsumed(topic);

            // High-concurrency stress test telemetry updates metrics/throughput without flooding the 170-node map DOM
            if (payload.deviceId().startsWith("STRESS-")) {
                metricsService.recordKafkaEventProcessed();
                return;
            }

            applyTelemetryToDevice(payload);
            metricsService.recordKafkaEventProcessed();
        } catch (Exception e) {
            metricsService.recordKafkaError();
            log.warn("Failed consuming telemetry from {}: {}", topic, e.getMessage());
        }
    }

    @KafkaListener(
            topics = "${gridweaver.kafka.topics.battery-events}",
            groupId = "gridweaver-battery-audit",
            containerFactory = "kafkaListenerContainerFactory"
    )
    public void consumeBatteryEvent(String message, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic) {
        metricsService.recordKafkaConsumed(topic);
        log.debug("Consumed battery state transition from {}: {}", topic, message);
    }

    @KafkaListener(
            topics = "${gridweaver.kafka.topics.grid-alerts}",
            groupId = "gridweaver-alert-router",
            containerFactory = "kafkaListenerContainerFactory"
    )
    public void consumeGridAlert(String message, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic) {
        metricsService.recordKafkaConsumed(topic);
        log.debug("Consumed grid alert from {}: {}", topic, message);
    }

    @KafkaListener(
            topics = "${gridweaver.kafka.topics.device-status}",
            groupId = "gridweaver-device-monitor",
            containerFactory = "kafkaListenerContainerFactory"
    )
    public void consumeDeviceStatus(String message, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic) {
        metricsService.recordKafkaConsumed(topic);
        log.debug("Consumed device status event from {}: {}", topic, message);
    }

    public void applyTelemetryToDevice(TelemetryPayload payload) {
        Instant now = payload.timestamp() != null ? payload.timestamp() : Instant.now();
        MicrogridDevice device = repository.findDevice(payload.deviceId()).orElseGet(() -> {
            ZoneDefinition zone = repository.resolveZoneOrDefault(payload.zoneId());
            MicrogridDevice created = new MicrogridDevice(
                    payload.deviceId(),
                    payload.deviceId(),
                    payload.deviceType(),
                    zone.zoneId(),
                    zone.zoneName(),
                    payload.latitude(),
                    payload.longitude(),
                    payload.deviceType() == DeviceType.SOLAR_PANEL ? 5.5 : (payload.deviceType() == DeviceType.HOME_BATTERY ? 10.0 : 12.0),
                    payload.deviceType() == DeviceType.HOME_BATTERY ? 20.0 : 0.0,
                    payload.powerGenerationKw(),
                    payload.powerConsumptionKw(),
                    payload.batteryPercentage(),
                    payload.deviceType() == DeviceType.HOME_BATTERY ? DeviceOperatingState.IDLE : DeviceOperatingState.NORMAL,
                    payload.deviceType() == DeviceType.HOME_BATTERY ? BatteryState.IDLE : null,
                    null,
                    now,
                    true,
                    payload.simulated()
            );
            repository.saveDevice(created);
            metricsService.setActiveDeviceConnections(repository.countDevices());
            return created;
        });

        if (payload.timestamp() != null && device.getLastUpdated() != null
                && payload.timestamp().isBefore(device.getLastUpdated())) {
            return;
        }

        device.setLastUpdated(now);
        device.setConnectionActive(true);

        if (payload.faultDetected()) {
            if (device.getType() == DeviceType.HOME_BATTERY && device.getBatteryState() != BatteryState.FAULT) {
                batteryStateMachineService.transitionBattery(
                        device.getDeviceId(),
                        BatteryEvent.DEVICE_FAILURE,
                        payload.faultReason() != null ? payload.faultReason() : "Telemetry fault detected",
                        "KafkaTelemetryProcessor",
                        false
                );
            } else if (device.getOperatingState() != DeviceOperatingState.FAULT) {
                DeviceOperatingState prev = device.getOperatingState();
                device.setOperatingState(DeviceOperatingState.FAULT);
                device.setCurrentGenerationKw(0.0);
                device.setFaultReason(payload.faultReason() != null ? payload.faultReason() : "Telemetry sensor fault");
                repository.addEvent(new GridEvent(
                        "EVT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                        now,
                        device.getDeviceId(),
                        device.getZoneId(),
                        "DEVICE_FAULT",
                        prev.name(),
                        DeviceOperatingState.FAULT.name(),
                        device.getFaultReason(),
                        EventSeverity.CRITICAL,
                        "KafkaTelemetryProcessor",
                        device.isSimulated()
                ));
            }
            return;
        }

        if (device.getOperatingState() == DeviceOperatingState.FAULT
                || device.getOperatingState() == DeviceOperatingState.OFFLINE) {
            return;
        }

        if (device.getType() == DeviceType.SOLAR_PANEL) {
            double gen = round2(payload.powerGenerationKw());
            device.setCurrentGenerationKw(gen);
            device.setCurrentConsumptionKw(round2(payload.powerConsumptionKw()));
            device.setVoltageV(382.0);
            device.setCurrentA(round2((gen * 1000.0) / 382.0));
            device.setTemperatureC(round2(31.0 + (gen / Math.max(1.0, device.getRatedCapacityKw())) * 12.0));
            device.setDeviceHealthPct(round2(device.getStateOfHealthPct()));
            device.setConnectivityStatus("ONLINE");
            double lowThreshold = device.getRatedCapacityKw() * (properties.getThresholds().getLowSolarThresholdPct() / 100.0);
            DeviceOperatingState targetState = payload.powerGenerationKw() < lowThreshold
                    ? DeviceOperatingState.LOW_GENERATION
                    : DeviceOperatingState.NORMAL;
            device.setOperatingState(targetState);
        } else if (device.getType() == DeviceType.HOME_BATTERY) {
            device.setBatteryPercentage(round2(Math.max(0.0, Math.min(100.0, payload.batteryPercentage()))));
            if (device.getBatteryState() == BatteryState.CHARGING) {
                double cons = round2(payload.powerConsumptionKw());
                device.setCurrentConsumptionKw(cons);
                device.setCurrentGenerationKw(0.0);
                device.setVoltageV(424.0);
                device.setCurrentA(round2(-(cons * 1000.0) / 424.0));
                device.setTemperatureC(round2(Math.min(41.0, Math.max(28.5, device.getTemperatureC() + 0.15))));
            } else if (device.getBatteryState() == BatteryState.DISCHARGING) {
                double gen = round2(payload.powerGenerationKw());
                device.setCurrentGenerationKw(gen);
                device.setCurrentConsumptionKw(0.0);
                device.setVoltageV(402.0);
                device.setCurrentA(round2((gen * 1000.0) / 402.0));
                device.setTemperatureC(round2(Math.min(44.0, Math.max(31.0, device.getTemperatureC() + 0.25))));
            } else {
                device.setCurrentGenerationKw(0.0);
                device.setCurrentConsumptionKw(0.0);
                device.setVoltageV(410.0);
                device.setCurrentA(0.0);
                device.setTemperatureC(round2(Math.max(24.5, device.getTemperatureC() - 0.15)));
            }
            device.setDeviceHealthPct(round2(device.getStateOfHealthPct()));
            device.setConnectivityStatus("ONLINE");
        } else {
            double cons = round2(payload.powerConsumptionKw());
            device.setCurrentGenerationKw(round2(payload.powerGenerationKw()));
            device.setCurrentConsumptionKw(cons);
            device.setVoltageV(480.0);
            device.setCurrentA(round2((cons * 1000.0) / 480.0));
            device.setTemperatureC(round2(33.0 + Math.min(12.0, cons * 0.25)));
            device.setDeviceHealthPct(round2(device.getStateOfHealthPct()));
            device.setConnectivityStatus("ONLINE");
            device.setOperatingState(DeviceOperatingState.NORMAL);
        }

        repository.addDeviceTelemetryPoint(device.getDeviceId(), new DeviceTelemetryPoint(
                now,
                TIME_LABEL_FMT.format(now),
                device.getCurrentGenerationKw(),
                device.getCurrentConsumptionKw(),
                device.getBatteryPercentage(),
                device.getTemperatureC(),
                device.getVoltageV(),
                device.getCurrentA()
        ));
    }

    /**
     * Recomputes zone status, runs regional power balancing, evaluates battery State Machine rules,
     * appends analytics history, and broadcasts live snapshot over WebSocket.
     */
    public synchronized DashboardOverview evaluateGridAndBroadcast(boolean triggerStateTransitions, boolean recordAnalyticsPoint) {
        if (!evaluating.compareAndSet(false, true)) {
            return buildDashboardOverview();
        }
        try {
            List<MicrogridDevice> allDevices = repository.findAllDevicesSnapshot();
            Map<String, List<MicrogridDevice>> byZone = new LinkedHashMap<>();
            for (ZoneDefinition def : InMemoryGridRepository.ZONE_DEFINITIONS) {
                byZone.put(def.zoneId(), new ArrayList<>());
            }
            for (MicrogridDevice d : allDevices) {
                byZone.computeIfAbsent(d.getZoneId(), ignored -> new ArrayList<>()).add(d);
            }

            double demandDischargeThreshold = properties.getThresholds().getDemandDischargeThresholdPct();
            double solarSurplusThreshold = properties.getThresholds().getSolarSurplusThresholdPct();
            double maxChargePct = properties.getThresholds().getBatteryMaxChargePct();
            double minReservePct = properties.getThresholds().getBatteryMinReservePct();

            List<String> newlyActivatedBatteries = new ArrayList<>();

            for (ZoneDefinition def : InMemoryGridRepository.ZONE_DEFINITIONS) {
                List<MicrogridDevice> zoneDevices = byZone.getOrDefault(def.zoneId(), List.of());
                double zoneSolarGen = 0.0;
                double zoneRatedSolarCap = 0.0;
                double zoneMonitorDemand = 0.0;
                double zoneBatteryDischargeCap = 0.0;
                double zoneBatteryDischargingKw = 0.0;
                double zoneBatteryChargingKw = 0.0;
                double zoneBatteryCapKwh = 0.0;
                double zoneBatteryAvailKwh = 0.0;

                int activeSolar = 0;
                int totalSolar = 0;
                int activeBatteries = 0;
                int chargingBatteries = 0;
                int dischargingBatteries = 0;
                int faultyCount = 0;

                for (MicrogridDevice d : zoneDevices) {
                    if (d.getOperatingState() == DeviceOperatingState.FAULT) {
                        faultyCount++;
                    }
                    if (d.getType() == DeviceType.SOLAR_PANEL) {
                        totalSolar++;
                        zoneRatedSolarCap += d.getRatedCapacityKw();
                        if (d.getOperatingState() != DeviceOperatingState.FAULT) {
                            activeSolar++;
                            zoneSolarGen += d.getCurrentGenerationKw();
                        }
                    } else if (d.getType() == DeviceType.HOME_BATTERY) {
                        zoneBatteryCapKwh += d.getBatteryCapacityKwh();
                        zoneBatteryAvailKwh += d.getBatteryCapacityKwh() * (d.getBatteryPercentage() / 100.0);
                        if (d.getBatteryState() != BatteryState.FAULT) {
                            activeBatteries++;
                            zoneBatteryDischargeCap += d.getRatedCapacityKw();
                        }
                        if (d.getBatteryState() == BatteryState.CHARGING) {
                            chargingBatteries++;
                            zoneBatteryChargingKw += d.getCurrentConsumptionKw();
                        } else if (d.getBatteryState() == BatteryState.DISCHARGING) {
                            dischargingBatteries++;
                            zoneBatteryDischargingKw += d.getCurrentGenerationKw();
                        }
                    } else if (d.getType() == DeviceType.GRID_MONITOR && d.getOperatingState() != DeviceOperatingState.FAULT) {
                        zoneMonitorDemand += d.getCurrentConsumptionKw();
                    }
                }

                // Evaluate zone demand load against current solar + feeder nominal capacity
                double effectiveZoneSupply = Math.max(15.0, zoneSolarGen + (zoneRatedSolarCap * 0.28));
                double zoneLoadPct = Math.min(135.0, (zoneMonitorDemand / effectiveZoneSupply) * 100.0);
                double solarToDemandPct = zoneMonitorDemand > 0 ? (zoneSolarGen / zoneMonitorDemand) * 100.0 : 120.0;

                if (triggerStateTransitions) {
                    for (MicrogridDevice d : zoneDevices) {
                        if (d.getType() != DeviceType.HOME_BATTERY || d.getBatteryState() == BatteryState.FAULT) {
                            continue;
                        }
                        BatteryState bs = d.getBatteryState();
                        double pct = d.getBatteryPercentage();

                        // Rule 1: Full battery stops charging -> IDLE
                        if (bs == BatteryState.CHARGING && pct >= maxChargePct) {
                            batteryStateMachineService.transitionBattery(
                                    d.getDeviceId(),
                                    BatteryEvent.STOP_CHARGING,
                                    String.format("Battery reached %.1f%% (>= %.1f%% max charge threshold)", pct, maxChargePct),
                                    "GridEvaluationService",
                                    false
                            );
                            continue;
                        }

                        // Rule 2: Depleted battery stops discharging -> IDLE
                        if (bs == BatteryState.DISCHARGING && pct <= minReservePct) {
                            batteryStateMachineService.transitionBattery(
                                    d.getDeviceId(),
                                    BatteryEvent.STOP_DISCHARGING,
                                    String.format("Battery reached %.1f%% reserve floor (<= %.1f%%)", pct, minReservePct),
                                    "GridEvaluationService",
                                    false
                            );
                            continue;
                        }

                        // Rule 3: Grid demand exceeds threshold (80% default) or storm deficit -> DISCHARGING
                        if ((zoneLoadPct >= demandDischargeThreshold || stormActive || highDemandActive)
                                && pct > minReservePct + 2.0
                                && bs != BatteryState.DISCHARGING) {
                            var res = batteryStateMachineService.transitionBattery(
                                    d.getDeviceId(),
                                    BatteryEvent.START_DISCHARGING,
                                    String.format("Zone %s load %.1f%% exceeded %.1f%% threshold", def.zoneId(), zoneLoadPct, demandDischargeThreshold),
                                    "GridEvaluationService",
                                    false
                            );
                            if (res.accepted()) {
                                newlyActivatedBatteries.add(d.getDeviceId());
                            }
                            continue;
                        }

                        // Rule 4: Solar generation exceeds consumption & capacity available -> CHARGING
                        if (!stormActive && !highDemandActive
                                && solarToDemandPct >= solarSurplusThreshold
                                && pct < maxChargePct - 2.0
                                && bs != BatteryState.CHARGING) {
                            batteryStateMachineService.transitionBattery(
                                    d.getDeviceId(),
                                    BatteryEvent.START_CHARGING,
                                    String.format("Zone %s solar surplus (%.1f%% of demand) initiating charge", def.zoneId(), solarToDemandPct),
                                    "GridEvaluationService",
                                    false
                            );
                            continue;
                        }

                        // Rule 5: Normal balanced zone -> stop discharging cleanly
                        if (!stormActive && !highDemandActive
                                && zoneLoadPct < demandDischargeThreshold - 10.0
                                && bs == BatteryState.DISCHARGING) {
                            batteryStateMachineService.transitionBattery(
                                    d.getDeviceId(),
                                    BatteryEvent.STOP_DISCHARGING,
                                    String.format("Zone %s load normalized to %.1f%%", def.zoneId(), zoneLoadPct),
                                    "GridEvaluationService",
                                    false
                            );
                        }
                    }
                }

                // Re-aggregate post-transition zone totals
                double updatedChargingKw = 0.0;
                double updatedDischargingKw = 0.0;
                int updatedChargingCount = 0;
                int updatedDischargingCount = 0;
                for (MicrogridDevice d : zoneDevices) {
                    if (d.getType() == DeviceType.HOME_BATTERY) {
                        if (d.getBatteryState() == BatteryState.CHARGING) {
                            updatedChargingCount++;
                            updatedChargingKw += d.getCurrentConsumptionKw();
                        } else if (d.getBatteryState() == BatteryState.DISCHARGING) {
                            updatedDischargingCount++;
                            updatedDischargingKw += d.getCurrentGenerationKw();
                        }
                    }
                }

                double totalZoneConsumption = zoneMonitorDemand + updatedChargingKw;
                double totalZoneSupply = zoneSolarGen + updatedDischargingKw;
                double netPowerKw = round2(totalZoneSupply - totalZoneConsumption);
                double deficitPenalty = netPowerKw < 0 ? Math.min(45.0, (Math.abs(netPowerKw) / Math.max(1.0, totalZoneConsumption)) * 55.0) : 0.0;
                double loadPenalty = zoneLoadPct > 80.0 ? Math.min(25.0, (zoneLoadPct - 80.0) * 0.5) : 0.0;
                double faultPenalty = zoneDevices.isEmpty() ? 0.0 : (faultyCount / (double) zoneDevices.size()) * 45.0;
                double stability = round2(Math.max(18.0, Math.min(100.0, 100.0 - deficitPenalty - loadPenalty - faultPenalty)));

                String balancingStatus = netPowerKw >= 8.0 ? "SURPLUS" : (netPowerKw <= -8.0 ? "DEFICIT" : "BALANCED");

                repository.saveZoneStatus(new ZoneStatus(
                        def.zoneId(),
                        def.zoneName(),
                        def.centerLat(),
                        def.centerLng(),
                        round2(zoneSolarGen),
                        round2(totalZoneConsumption),
                        round2(zoneRatedSolarCap + zoneBatteryDischargeCap),
                        round2(zoneBatteryCapKwh),
                        round2(zoneBatteryAvailKwh),
                        round2(zoneLoadPct),
                        stability,
                        activeSolar,
                        totalSolar,
                        activeBatteries,
                        updatedChargingCount,
                        updatedDischargingCount,
                        faultyCount,
                        netPowerKw,
                        balancingStatus
                ));
            }

            if (!newlyActivatedBatteries.isEmpty() && stormActive) {
                List<String> merged = new ArrayList<>(lastActivatedBatteryNodes);
                for (String id : newlyActivatedBatteries) {
                    if (!merged.contains(id)) merged.add(id);
                }
                lastActivatedBatteryNodes = merged;
            }

            computeRegionalRedistributions();
            computeEnergyFlows();

            DashboardOverview overview = buildDashboardOverview();
            if (recordAnalyticsPoint) {
                double batteryChargingKw = 0.0;
                double batteryDischargingKw = 0.0;
                for (MicrogridDevice d : repository.findAllDevicesRaw()) {
                    if (d.getType() == DeviceType.HOME_BATTERY) {
                        if (d.getBatteryState() == BatteryState.CHARGING) {
                            batteryChargingKw += d.getCurrentConsumptionKw();
                        } else if (d.getBatteryState() == BatteryState.DISCHARGING) {
                            batteryDischargingKw += d.getCurrentGenerationKw();
                        }
                    }
                }
                repository.addAnalyticsPoint(new AnalyticsPoint(
                        Instant.now(),
                        TIME_LABEL_FMT.format(Instant.now()),
                        round2(overview.totalPowerGenerationKw() - batteryDischargingKw),
                        round2(overview.totalPowerConsumptionKw()),
                        round2(batteryChargingKw),
                        round2(batteryDischargingKw),
                        overview.chargingBatteries(),
                        overview.dischargingBatteries(),
                        overview.overallGridStabilityPct(),
                        overview.availableBatteryCapacityKwh(),
                        overview.gridImportKw(),
                        overview.gridExportKw()
                ));
            }

            webSocketHandler.broadcast("DASHBOARD_UPDATE", overview);
            return overview;
        } finally {
            evaluating.set(false);
        }
    }

    private void computeEnergyFlows() {
        List<EnergyFlowLink> flows = new ArrayList<>();
        Instant now = Instant.now();

        for (ZoneDefinition def : InMemoryGridRepository.ZONE_DEFINITIONS) {
            List<MicrogridDevice> zoneDevices = repository.findAllDevicesSnapshot().stream()
                    .filter(d -> d.getZoneId().equals(def.zoneId()))
                    .toList();

            MicrogridDevice hubMonitor = zoneDevices.stream()
                    .filter(d -> d.getType() == DeviceType.GRID_MONITOR && d.getOperatingState() != DeviceOperatingState.FAULT)
                    .findFirst()
                    .orElse(null);
            double hubLat = hubMonitor != null ? hubMonitor.getLatitude() : def.centerLat();
            double hubLng = hubMonitor != null ? hubMonitor.getLongitude() : def.centerLng();
            String hubId = hubMonitor != null ? hubMonitor.getDeviceId() : def.zoneId() + "-HUB";

            List<MicrogridDevice> activeSolar = zoneDevices.stream()
                    .filter(d -> d.getType() == DeviceType.SOLAR_PANEL
                            && d.getOperatingState() != DeviceOperatingState.FAULT
                            && d.getOperatingState() != DeviceOperatingState.OFFLINE
                            && d.getCurrentGenerationKw() > 0.2)
                    .toList();

            if (!activeSolar.isEmpty()) {
                MicrogridDevice leadSolar = activeSolar.getFirst();
                double zoneSolarSum = round2(activeSolar.stream().mapToDouble(MicrogridDevice::getCurrentGenerationKw).sum());
                flows.add(new EnergyFlowLink(
                        "FLOW-S2G-" + def.zoneId(),
                        "SOLAR_TO_GRID",
                        leadSolar.getDeviceId(),
                        def.zoneId() + " Solar Array Cluster",
                        hubId,
                        def.zoneId() + " Feeder Hub",
                        leadSolar.getLatitude(),
                        leadSolar.getLongitude(),
                        hubLat,
                        hubLng,
                        zoneSolarSum,
                        def.zoneId(),
                        "Solar PV feed-in to zone distribution bus",
                        now
                ));
            }

            List<MicrogridDevice> chargingBats = zoneDevices.stream()
                    .filter(d -> d.getType() == DeviceType.HOME_BATTERY && d.getBatteryState() == BatteryState.CHARGING)
                    .limit(3)
                    .toList();
            for (int i = 0; i < chargingBats.size(); i++) {
                MicrogridDevice bat = chargingBats.get(i);
                MicrogridDevice src = activeSolar.isEmpty() ? null : activeSolar.get(i % activeSolar.size());
                double sLat = src != null ? src.getLatitude() : def.centerLat();
                double sLng = src != null ? src.getLongitude() : def.centerLng();
                String sId = src != null ? src.getDeviceId() : def.zoneId() + "-SOLAR";
                flows.add(new EnergyFlowLink(
                        "FLOW-S2B-" + bat.getDeviceId(),
                        "SOLAR_TO_BATTERY",
                        sId,
                        sId,
                        bat.getDeviceId(),
                        bat.getDeviceId(),
                        sLat,
                        sLng,
                        bat.getLatitude(),
                        bat.getLongitude(),
                        round2(bat.getCurrentConsumptionKw()),
                        def.zoneId(),
                        "Solar surplus charging BESS storage",
                        now
                ));
            }

            List<MicrogridDevice> dischargingBats = zoneDevices.stream()
                    .filter(d -> d.getType() == DeviceType.HOME_BATTERY && d.getBatteryState() == BatteryState.DISCHARGING)
                    .limit(3)
                    .toList();
            for (MicrogridDevice bat : dischargingBats) {
                flows.add(new EnergyFlowLink(
                        "FLOW-B2G-" + bat.getDeviceId(),
                        "BATTERY_TO_GRID",
                        bat.getDeviceId(),
                        bat.getDeviceId(),
                        hubId,
                        def.zoneId() + " Feeder Hub",
                        bat.getLatitude(),
                        bat.getLongitude(),
                        hubLat,
                        hubLng,
                        round2(bat.getCurrentGenerationKw()),
                        def.zoneId(),
                        "BESS discharge supporting zone load",
                        now
                ));
            }
        }

        for (PowerRedistribution r : repository.findActiveRedistributions()) {
            flows.add(new EnergyFlowLink(
                    "FLOW-IZ-" + r.id(),
                    "INTER_ZONE",
                    r.fromZoneId(),
                    r.fromZoneName(),
                    r.toZoneId(),
                    r.toZoneName(),
                    r.fromLat(),
                    r.fromLng(),
                    r.toLat(),
                    r.toLng(),
                    r.powerTransferredKw(),
                    r.toZoneId(),
                    r.reason(),
                    r.timestamp()
            ));
        }

        repository.replaceEnergyFlows(flows);
    }

    private void computeRegionalRedistributions() {
        List<ZoneStatus> zones = repository.findAllZoneStatuses();
        List<ZoneStatus> surplusZones = zones.stream()
                .filter(z -> z.netPowerKw() > 4.0)
                .sorted(Comparator.comparingDouble(ZoneStatus::netPowerKw).reversed())
                .toList();
        List<ZoneStatus> deficitZones = zones.stream()
                .filter(z -> z.netPowerKw() < -4.0)
                .sorted(Comparator.comparingDouble(ZoneStatus::netPowerKw))
                .toList();

        List<PowerRedistribution> previous = repository.findActiveRedistributions();
        List<PowerRedistribution> next = new ArrayList<>();

        Map<String, Double> availableSurplus = new LinkedHashMap<>();
        for (ZoneStatus sz : surplusZones) {
            availableSurplus.put(sz.zoneId(), sz.netPowerKw());
        }

        for (ZoneStatus dz : deficitZones) {
            double needed = Math.abs(dz.netPowerKw());
            for (ZoneStatus sz : surplusZones) {
                if (needed <= 1.0) break;
                double avail = availableSurplus.getOrDefault(sz.zoneId(), 0.0);
                if (avail <= 2.0) continue;

                double transfer = round2(Math.min(needed, avail));
                availableSurplus.put(sz.zoneId(), avail - transfer);
                needed -= transfer;

                String reason = stormActive
                        ? "Storm solar deficit balancing"
                        : (highDemandActive ? "Peak demand load sharing" : "Autonomous regional balancing");

                PowerRedistribution flow = new PowerRedistribution(
                        sz.zoneId() + "->" + dz.zoneId(),
                        sz.zoneId(),
                        sz.zoneName(),
                        dz.zoneId(),
                        dz.zoneName(),
                        sz.centerLat(),
                        sz.centerLng(),
                        dz.centerLat(),
                        dz.centerLng(),
                        transfer,
                        reason,
                        Instant.now(),
                        true
                );
                next.add(flow);

                boolean existed = previous.stream().anyMatch(p -> p.id().equals(flow.id()));
                if (!existed) {
                    GridEvent evt = new GridEvent(
                            "EVT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                            Instant.now(),
                            sz.zoneId() + " -> " + dz.zoneId(),
                            dz.zoneId(),
                            "POWER_REDISTRIBUTION",
                            "DEFICIT",
                            "TRANSFERRING",
                            String.format("Redistributing %.1f kW excess power from %s to %s (%s)",
                                    transfer, sz.zoneId(), dz.zoneId(), reason),
                            EventSeverity.INFO,
                            "RegionalBalancer",
                            true
                    );
                    repository.addEvent(evt);
                    webSocketHandler.broadcast("EVENT", evt);
                }
            }
        }

        repository.replaceRedistributions(next);
    }

    public DashboardOverview buildDashboardOverview() {
        List<MicrogridDevice> devices = repository.findAllDevicesSnapshot();
        int totalDevices = devices.size();
        int activeSolar = 0;
        int totalBatteries = 0;
        int chargingBatteries = 0;
        int dischargingBatteries = 0;
        int idleBatteries = 0;
        int faultyDevices = 0;

        double totalGeneration = 0.0;
        double totalConsumption = 0.0;
        double availBatteryKwh = 0.0;
        double totalBatteryKwh = 0.0;

        for (MicrogridDevice d : devices) {
            if (d.getOperatingState() == DeviceOperatingState.FAULT) {
                faultyDevices++;
            }
            if (d.getType() == DeviceType.SOLAR_PANEL) {
                if (d.getOperatingState() != DeviceOperatingState.FAULT) {
                    activeSolar++;
                    totalGeneration += d.getCurrentGenerationKw();
                }
            } else if (d.getType() == DeviceType.HOME_BATTERY) {
                totalBatteries++;
                totalBatteryKwh += d.getBatteryCapacityKwh();
                availBatteryKwh += d.getBatteryCapacityKwh() * (d.getBatteryPercentage() / 100.0);

                BatteryState bs = d.getBatteryState();
                if (bs == BatteryState.CHARGING) {
                    chargingBatteries++;
                    totalConsumption += d.getCurrentConsumptionKw();
                } else if (bs == BatteryState.DISCHARGING) {
                    dischargingBatteries++;
                    totalGeneration += d.getCurrentGenerationKw();
                } else if (bs == BatteryState.IDLE) {
                    idleBatteries++;
                }
            } else if (d.getType() == DeviceType.GRID_MONITOR && d.getOperatingState() != DeviceOperatingState.FAULT) {
                totalConsumption += d.getCurrentConsumptionKw();
            }
        }

        List<ZoneStatus> zones = repository.findAllZoneStatuses();
        double avgStability = zones.isEmpty() ? 100.0 : zones.stream()
                .mapToDouble(ZoneStatus::gridStabilityPct)
                .average()
                .orElse(100.0);

        String healthStatus = avgStability >= 85.0 ? "OPTIMAL"
                : (avgStability >= 70.0 ? "BALANCED" : (avgStability >= 50.0 ? "STRAINED" : "CRITICAL"));

        String banner = stormActive ? "STORM DETECTED – SOLAR GENERATION DROPPED" : null;
        double gridImportKw = round2(Math.max(0.0, totalConsumption - totalGeneration));
        double gridExportKw = round2(Math.max(0.0, totalGeneration - totalConsumption));

        return new DashboardOverview(
                totalDevices,
                activeSolar,
                totalBatteries,
                round2(totalGeneration),
                round2(totalConsumption),
                round2(availBatteryKwh),
                round2(totalBatteryKwh),
                chargingBatteries,
                dischargingBatteries,
                idleBatteries,
                faultyDevices,
                round2(avgStability),
                healthStatus,
                stormActive,
                banner,
                currentScenario,
                simulationRunning,
                zones,
                repository.findActiveRedistributions(),
                repository.findEnergyFlows(),
                gridImportKw,
                gridExportKw,
                repository.findAlerts(true, 10),
                repository.findRecentEvents(15),
                Instant.now()
        );
    }

    public EnergyAnalyticsResponse buildAnalytics() {
        return buildAnalytics("1h");
    }

    public EnergyAnalyticsResponse buildAnalytics(String range) {
        List<ZoneStatus> zones = repository.findAllZoneStatuses();
        List<ZoneAnalytics> zoneStats = zones.stream()
                .map(z -> new ZoneAnalytics(
                        z.zoneId(),
                        z.zoneName(),
                        z.solarGenerationKw(),
                        z.powerConsumptionKw(),
                        z.availableBatteryKwh(),
                        z.gridStabilityPct()
                ))
                .toList();

        int charging = 0;
        int discharging = 0;
        int idle = 0;
        int fault = 0;
        double sumCharge = 0.0;
        int batteryCount = 0;
        double totalChargingKw = 0.0;
        double totalDischargingKw = 0.0;
        double availableStoredKwh = 0.0;
        double totalGen = 0.0;
        double totalCons = 0.0;
        Map<String, List<Double>> zonePct = new LinkedHashMap<>();

        for (MicrogridDevice d : repository.findAllDevicesSnapshot()) {
            if (d.getType() == DeviceType.SOLAR_PANEL && d.getOperatingState() != DeviceOperatingState.FAULT) {
                totalGen += d.getCurrentGenerationKw();
            } else if (d.getType() == DeviceType.GRID_MONITOR && d.getOperatingState() != DeviceOperatingState.FAULT) {
                totalCons += d.getCurrentConsumptionKw();
            } else if (d.getType() == DeviceType.HOME_BATTERY) {
                batteryCount++;
                sumCharge += d.getBatteryPercentage();
                availableStoredKwh += d.getBatteryCapacityKwh() * (d.getBatteryPercentage() / 100.0);
                zonePct.computeIfAbsent(d.getZoneId(), ignored -> new ArrayList<>()).add(d.getBatteryPercentage());
                if (d.getBatteryState() == BatteryState.CHARGING) {
                    charging++;
                    totalChargingKw += d.getCurrentConsumptionKw();
                    totalCons += d.getCurrentConsumptionKw();
                } else if (d.getBatteryState() == BatteryState.DISCHARGING) {
                    discharging++;
                    totalDischargingKw += d.getCurrentGenerationKw();
                    totalGen += d.getCurrentGenerationKw();
                } else if (d.getBatteryState() == BatteryState.IDLE) idle++;
                else if (d.getBatteryState() == BatteryState.FAULT) fault++;
            }
        }

        Map<String, Double> zoneAvgPct = new LinkedHashMap<>();
        zonePct.forEach((k, list) -> zoneAvgPct.put(k, round2(list.stream().mapToDouble(Double::doubleValue).average().orElse(0.0))));

        BatteryDistributionStats batteryStats = new BatteryDistributionStats(
                charging,
                discharging,
                idle,
                fault,
                batteryCount == 0 ? 0.0 : round2(sumCharge / batteryCount),
                zoneAvgPct
        );

        return new EnergyAnalyticsResponse(
                repository.findAnalyticsHistory(range),
                zoneStats,
                batteryStats,
                round2(Math.max(0.0, totalCons - totalGen)),
                round2(Math.max(0.0, totalGen - totalCons)),
                round2(totalChargingKw),
                round2(totalDischargingKw),
                round2(availableStoredKwh),
                range == null ? "1h" : range,
                Instant.now()
        );
    }

    public void raiseAlert(
            String title,
            String message,
            EventSeverity severity,
            String zoneId,
            List<String> affectedSolar,
            List<String> activatedBatteries
    ) {
        GridAlert alert = new GridAlert(
                "ALT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                Instant.now(),
                title,
                message,
                severity,
                zoneId,
                affectedSolar,
                activatedBatteries,
                true,
                true
        );
        repository.addAlert(alert);
        kafkaPublisher.publishGridAlert(alert);
        webSocketHandler.broadcast("ALERT", alert);
    }

    public boolean isSimulationRunning() { return simulationRunning; }
    public void setSimulationRunning(boolean simulationRunning) { this.simulationRunning = simulationRunning; }

    public boolean isStormActive() { return stormActive; }
    public void setStormActive(boolean stormActive) { this.stormActive = stormActive; }

    public boolean isHighDemandActive() { return highDemandActive; }
    public void setHighDemandActive(boolean highDemandActive) { this.highDemandActive = highDemandActive; }

    public SimulationScenario getCurrentScenario() { return currentScenario; }
    public void setCurrentScenario(SimulationScenario currentScenario) { this.currentScenario = currentScenario; }

    public Instant getLastActionTime() { return lastActionTime; }
    public void setLastActionTime(Instant lastActionTime) { this.lastActionTime = lastActionTime; }

    public String getStatusMessage() { return statusMessage; }
    public void setStatusMessage(String statusMessage) { this.statusMessage = statusMessage; }

    public List<String> getLastAffectedSolarNodes() { return lastAffectedSolarNodes; }
    public void setLastAffectedSolarNodes(List<String> lastAffectedSolarNodes) { this.lastAffectedSolarNodes = lastAffectedSolarNodes; }

    public List<String> getLastActivatedBatteryNodes() { return lastActivatedBatteryNodes; }
    public void setLastActivatedBatteryNodes(List<String> lastActivatedBatteryNodes) { this.lastActivatedBatteryNodes = lastActivatedBatteryNodes; }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}

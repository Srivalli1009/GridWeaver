package com.gridweaver.service;

import com.gridweaver.model.ApiRequests.BatteryTransitionResult;
import com.gridweaver.model.BatteryEvent;
import com.gridweaver.model.BatteryState;
import com.gridweaver.model.BatteryTransitionRecord;
import com.gridweaver.model.DeviceOperatingState;
import com.gridweaver.model.DeviceType;
import com.gridweaver.model.EventCategory;
import com.gridweaver.model.EventSeverity;
import com.gridweaver.model.GridEvent;
import com.gridweaver.model.MicrogridDevice;
import com.gridweaver.repository.InMemoryGridRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.Message;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.statemachine.StateMachine;
import org.springframework.statemachine.StateMachineEventResult;
import org.springframework.statemachine.config.StateMachineFactory;
import org.springframework.statemachine.support.DefaultStateMachineContext;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;

import java.time.Instant;
import java.util.NoSuchElementException;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Executes validated battery state transitions through Spring State Machine,
 * records chronological transition history, and broadcasts changes via Kafka & WebSocket.
 */
@Service
public class BatteryStateMachineService {

    private static final Logger log = LoggerFactory.getLogger(BatteryStateMachineService.class);

    private final StateMachineFactory<BatteryState, BatteryEvent> stateMachineFactory;
    private final InMemoryGridRepository repository;
    private final KafkaPublisherService kafkaPublisher;
    private final GridWebSocketHandler webSocketHandler;
    private final ConcurrentHashMap<String, Object> batteryLocks = new ConcurrentHashMap<>();

    public BatteryStateMachineService(
            StateMachineFactory<BatteryState, BatteryEvent> stateMachineFactory,
            InMemoryGridRepository repository,
            KafkaPublisherService kafkaPublisher,
            GridWebSocketHandler webSocketHandler
    ) {
        this.stateMachineFactory = stateMachineFactory;
        this.repository = repository;
        this.kafkaPublisher = kafkaPublisher;
        this.webSocketHandler = webSocketHandler;
    }

    public BatteryTransitionResult transitionBattery(
            String batteryId,
            BatteryEvent event,
            String reason,
            String source,
            boolean recordRejectedEvent
    ) {
        MicrogridDevice device = repository.findDevice(batteryId)
                .orElseThrow(() -> new NoSuchElementException("Battery device not found: " + batteryId));

        if (device.getType() != DeviceType.HOME_BATTERY) {
            throw new IllegalArgumentException("Device " + batteryId + " is not a battery node");
        }

        Object lock = batteryLocks.computeIfAbsent(batteryId, ignored -> new Object());
        synchronized (lock) {
            BatteryState previousState = device.getBatteryState() != null ? device.getBatteryState() : BatteryState.IDLE;

            StateMachine<BatteryState, BatteryEvent> sm = stateMachineFactory.getStateMachine(batteryId);
            sm.stopReactively().block();
            sm.getStateMachineAccessor().doWithAllRegions(access ->
                    access.resetStateMachineReactively(
                            new DefaultStateMachineContext<>(previousState, null, null, null)
                    ).block()
            );
            sm.startReactively().block();

            Message<BatteryEvent> message = MessageBuilder.withPayload(event)
                    .setHeader("deviceId", batteryId)
                    .setHeader("batteryPercentage", device.getBatteryPercentage())
                    .build();

            StateMachineEventResult<BatteryState, BatteryEvent> result =
                    sm.sendEvent(Mono.just(message)).blockLast();

            BatteryState newState = sm.getState() != null ? sm.getState().getId() : previousState;
            sm.stopReactively().block();

            boolean accepted = result != null
                    && result.getResultType() == StateMachineEventResult.ResultType.ACCEPTED
                    && newState != previousState;

            boolean automatic = "GridEvaluationService".equals(source)
                    || "KafkaTelemetryProcessor".equals(source)
                    || "SimulationControlCenter".equals(source);

            Instant now = Instant.now();
            if (accepted) {
                applyBatteryStateEffects(device, newState, reason, now);

                String desc = (reason != null && !reason.isBlank())
                        ? reason
                        : String.format("Battery %s transitioned %s -> %s via %s", batteryId, previousState, newState, event);

                EventSeverity severity = switch (newState) {
                    case FAULT -> EventSeverity.CRITICAL;
                    case DISCHARGING -> EventSeverity.WARNING;
                    case CHARGING -> EventSeverity.INFO;
                    case IDLE -> previousState == BatteryState.FAULT ? EventSeverity.SUCCESS : EventSeverity.INFO;
                };

                String title = switch (newState) {
                    case FAULT -> "BATTERY FAULT DETECTED";
                    case DISCHARGING -> "BATTERY ACTIVATED";
                    case CHARGING -> "BATTERY CHARGING";
                    case IDLE -> previousState == BatteryState.FAULT ? "FAULT RESET COMPLETE" : "BATTERY STANDBY";
                };

                GridEvent gridEvent = new GridEvent(
                        "EVT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                        now,
                        title,
                        batteryId,
                        device.getZoneId(),
                        "BATTERY_" + event.name(),
                        EventCategory.BATTERY,
                        previousState.name(),
                        newState.name(),
                        desc,
                        severity,
                        source,
                        device.isSimulated(),
                        false,
                        null,
                        null,
                        false,
                        null,
                        null
                );
                repository.addEvent(gridEvent);

                repository.addBatteryTransition(new BatteryTransitionRecord(
                        "TRN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                        batteryId,
                        previousState.name(),
                        newState.name(),
                        event.name(),
                        now,
                        desc,
                        automatic,
                        true,
                        source
                ));

                BatteryTransitionResult transitionResult = new BatteryTransitionResult(
                        batteryId,
                        event,
                        previousState,
                        newState,
                        true,
                        desc,
                        now
                );

                kafkaPublisher.publishBatteryEvent(transitionResult);
                webSocketHandler.broadcast("DEVICE_UPDATE", device.copy());
                webSocketHandler.broadcast("EVENT", gridEvent);
                return transitionResult;
            }

            String rejectReason = String.format(
                    "Transition %s denied from state %s (charge=%.1f%%)",
                    event, previousState, device.getBatteryPercentage()
            );
            log.debug("Rejected transition for {}: {}", batteryId, rejectReason);

            if (recordRejectedEvent) {
                repository.addBatteryTransition(new BatteryTransitionRecord(
                        "TRN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                        batteryId,
                        previousState.name(),
                        previousState.name(),
                        event.name(),
                        now,
                        rejectReason,
                        automatic,
                        false,
                        source
                ));

                GridEvent rejectedEvent = new GridEvent(
                        "EVT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                        now,
                        batteryId,
                        device.getZoneId(),
                        "TRANSITION_REJECTED",
                        previousState.name(),
                        previousState.name(),
                        rejectReason,
                        EventSeverity.WARNING,
                        source,
                        device.isSimulated()
                );
                repository.addEvent(rejectedEvent);
                webSocketHandler.broadcast("EVENT", rejectedEvent);
            }

            return new BatteryTransitionResult(
                    batteryId,
                    event,
                    previousState,
                    previousState,
                    false,
                    rejectReason,
                    now
            );
        }
    }

    private void applyBatteryStateEffects(MicrogridDevice device, BatteryState newState, String reason, Instant now) {
        device.setBatteryState(newState);
        device.setLastUpdated(now);

        switch (newState) {
            case CHARGING -> {
                device.setOperatingState(DeviceOperatingState.CHARGING);
                double chargeKw = round2(device.getRatedCapacityKw() * 0.85);
                device.setCurrentGenerationKw(0.0);
                device.setCurrentConsumptionKw(chargeKw);
                device.setVoltageV(424.0);
                device.setCurrentA(round2(-(chargeKw * 1000.0) / 424.0));
                device.setTemperatureC(round2(Math.max(device.getTemperatureC(), 30.5)));
                device.setConnectivityStatus("ONLINE");
                device.setConnectionActive(true);
                device.setDeviceHealthPct(round2(device.getStateOfHealthPct()));
                device.setFaultReason(null);
            }
            case DISCHARGING -> {
                device.setOperatingState(DeviceOperatingState.DISCHARGING);
                double dischargeKw = round2(device.getRatedCapacityKw() * 0.92);
                device.setCurrentGenerationKw(dischargeKw);
                device.setCurrentConsumptionKw(0.0);
                device.setVoltageV(402.0);
                device.setCurrentA(round2((dischargeKw * 1000.0) / 402.0));
                device.setTemperatureC(round2(Math.max(device.getTemperatureC(), 33.5)));
                device.setConnectivityStatus("ONLINE");
                device.setConnectionActive(true);
                device.setDeviceHealthPct(round2(device.getStateOfHealthPct()));
                device.setFaultReason(null);
            }
            case IDLE -> {
                device.setOperatingState(DeviceOperatingState.IDLE);
                device.setCurrentGenerationKw(0.0);
                device.setCurrentConsumptionKw(0.0);
                device.setVoltageV(410.0);
                device.setCurrentA(0.0);
                device.setTemperatureC(26.5);
                device.setConnectivityStatus("ONLINE");
                device.setConnectionActive(true);
                device.setDeviceHealthPct(round2(device.getStateOfHealthPct()));
                device.setFaultReason(null);
            }
            case FAULT -> {
                device.setOperatingState(DeviceOperatingState.FAULT);
                device.setCurrentGenerationKw(0.0);
                device.setCurrentConsumptionKw(0.0);
                device.setVoltageV(0.0);
                device.setCurrentA(0.0);
                device.setTemperatureC(52.4);
                device.setDeviceHealthPct(38.0);
                device.setConnectivityStatus("DEGRADED");
                device.setFaultReason(reason != null && !reason.isBlank() ? reason : "Inverter protection trip");
            }
        }
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}

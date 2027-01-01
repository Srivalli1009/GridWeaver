package com.gridweaver;

import com.gridweaver.model.ApiRequests.BatteryTransitionResult;
import com.gridweaver.model.BatteryEvent;
import com.gridweaver.model.BatteryState;
import com.gridweaver.model.DeviceType;
import com.gridweaver.model.MicrogridDevice;
import com.gridweaver.model.TelemetryPayload;
import com.gridweaver.repository.InMemoryGridRepository;
import com.gridweaver.service.BatteryStateMachineService;
import com.gridweaver.service.GridEvaluationService;
import com.gridweaver.service.IoTSimulatorService;
import com.gridweaver.service.MetricsService;
import com.gridweaver.service.VirtualThreadIngestionService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.kafka.test.context.EmbeddedKafka;
import org.springframework.test.context.TestPropertySource;

import java.time.Instant;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@EmbeddedKafka(
        partitions = 3,
        kraft = true,
        topics = {"iot-telemetry", "battery-events", "grid-alerts", "device-status"}
)
@TestPropertySource(properties = {
        "spring.kafka.bootstrap-servers=${spring.embedded.kafka.brokers}",
        "gridweaver.simulator.auto-start=false",
        "gridweaver.kafka.mode=embedded"
})
class GridWeaverIntegrationTests {

    @Autowired
    private VirtualThreadIngestionService ingestionService;

    @Autowired
    private BatteryStateMachineService batteryStateMachineService;

    @Autowired
    private IoTSimulatorService simulatorService;

    @Autowired
    private GridEvaluationService evaluationService;

    @Autowired
    private InMemoryGridRepository repository;

    @Autowired
    private MetricsService metricsService;

    @Test
    void virtualThreadIngestionExecutesOnVirtualThreadAndProcessesKafka() throws Exception {
        TelemetryPayload payload = new TelemetryPayload(
                "SOLAR-001",
                DeviceType.SOLAR_PANEL,
                "ZONE-A",
                30.31,
                -97.74,
                4.8,
                0.0,
                0.0,
                false,
                null,
                Instant.now(),
                true
        );

        Map<String, Object> ack = ingestionService.ingestTelemetryAsync(payload).get(5, TimeUnit.SECONDS);
        assertThat(ack.get("isVirtual")).isEqualTo(true);
        assertThat(ack.get("status")).isEqualTo("ACCEPTED");

        // Allow embedded Kafka listener to process the record
        Thread.sleep(1500);
        assertThat(metricsService.snapshot().kafkaConsumedCount()).isGreaterThanOrEqualTo(1L);
    }

    @Test
    void springStateMachineEnforcesValidTransitionsAndRejectsInvalidOnes() {
        MicrogridDevice bat = repository.findDevice("BAT-001").orElseThrow();
        bat.setBatteryState(BatteryState.IDLE);
        bat.setBatteryPercentage(70.0);

        BatteryTransitionResult charging = batteryStateMachineService.transitionBattery(
                "BAT-001", BatteryEvent.START_CHARGING, "Test charge", "JUnit", true);
        assertThat(charging.accepted()).isTrue();
        assertThat(charging.newState()).isEqualTo(BatteryState.CHARGING);

        BatteryTransitionResult discharging = batteryStateMachineService.transitionBattery(
                "BAT-001", BatteryEvent.START_DISCHARGING, "Test discharge", "JUnit", true);
        assertThat(discharging.accepted()).isTrue();
        assertThat(discharging.newState()).isEqualTo(BatteryState.DISCHARGING);

        BatteryTransitionResult failed = batteryStateMachineService.transitionBattery(
                "BAT-001", BatteryEvent.DEVICE_FAILURE, "Test failure", "JUnit", true);
        assertThat(failed.accepted()).isTrue();
        assertThat(failed.newState()).isEqualTo(BatteryState.FAULT);

        // Invalid direct transition from FAULT -> CHARGING must be rejected
        BatteryTransitionResult illegal = batteryStateMachineService.transitionBattery(
                "BAT-001", BatteryEvent.START_CHARGING, "Illegal transition", "JUnit", true);
        assertThat(illegal.accepted()).isFalse();
        assertThat(illegal.newState()).isEqualTo(BatteryState.FAULT);

        BatteryTransitionResult recovered = batteryStateMachineService.transitionBattery(
                "BAT-001", BatteryEvent.RECOVER_DEVICE, "Test recovery", "JUnit", true);
        assertThat(recovered.accepted()).isTrue();
        assertThat(recovered.newState()).isEqualTo(BatteryState.IDLE);
    }

    @Test
    void stormSimulationReducesSolarAndActivatesDischargingBatteries() {
        simulatorService.restoreNormalConditions();
        var stormRes = simulatorService.triggerStorm();
        assertThat(stormRes.stormActive()).isTrue();
        assertThat(stormRes.affectedSolarNodes()).isNotEmpty();
        assertThat(stormRes.activatedBatteryNodes()).isNotEmpty();

        var overview = evaluationService.buildDashboardOverview();
        assertThat(overview.stormActive()).isTrue();
        assertThat(overview.stormBanner()).isEqualTo("STORM DETECTED – SOLAR GENERATION DROPPED");
        assertThat(overview.dischargingBatteries()).isGreaterThan(0);

        simulatorService.restoreNormalConditions();
        assertThat(evaluationService.buildDashboardOverview().stormActive()).isFalse();

        simulatorService.simulateDeviceFailure(null);
        assertThat(evaluationService.buildDashboardOverview().faultyDevices()).isGreaterThanOrEqualTo(1);
        simulatorService.restoreNormalConditions();
        assertThat(evaluationService.buildDashboardOverview().faultyDevices()).isZero();
    }

    @Test
    void eventAcknowledgementDoesNotResolveAndTransitionHistoryIsTracked() {
        var events = repository.findRecentEvents(10);
        assertThat(events).isNotEmpty();
        String evtId = events.getFirst().id();

        var acked = repository.acknowledgeEvent(evtId, "TestOperator");
        assertThat(acked.acknowledged()).isTrue();
        assertThat(acked.resolved()).isFalse();

        var resolved = repository.resolveEvent(evtId, "TestOperator");
        assertThat(resolved.resolved()).isTrue();

        batteryStateMachineService.transitionBattery(
                "BAT-002", BatteryEvent.DEVICE_FAILURE, "Check timeline", "JUnit", true);
        assertThat(repository.findBatteryTransitions("BAT-002")).isNotEmpty();
        batteryStateMachineService.transitionBattery(
                "BAT-002", BatteryEvent.RECOVER_DEVICE, "Recover timeline", "JUnit", true);

        var health = metricsService.buildSystemHealthStatus();
        assertThat(health.actuatorHealthStatus()).isNotBlank();
    }
}

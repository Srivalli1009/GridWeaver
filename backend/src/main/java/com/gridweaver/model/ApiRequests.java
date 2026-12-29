package com.gridweaver.model;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.util.List;

public final class ApiRequests {
    private ApiRequests() {}

    public record DeviceRegistrationRequest(
            @NotBlank(message = "deviceId is required") String deviceId,
            @NotBlank(message = "name is required") String name,
            @NotNull(message = "type is required") DeviceType type,
            @NotBlank(message = "zoneId is required") String zoneId,
            @DecimalMin("-90.0") @DecimalMax("90.0") double latitude,
            @DecimalMin("-180.0") @DecimalMax("180.0") double longitude,
            @DecimalMin("0.1") double ratedCapacityKw,
            @DecimalMin("0.0") double batteryCapacityKwh,
            @DecimalMin("0.0") @DecimalMax("100.0") double batteryPercentage,
            boolean simulated
    ) {}

    public record DeviceStatusUpdateRequest(
            @NotNull(message = "operatingState is required") DeviceOperatingState operatingState,
            boolean connectionActive,
            String reason
    ) {}

    public record BatteryTransitionRequest(
            @NotNull(message = "event is required") BatteryEvent event,
            String reason
    ) {}

    public record StressTestRequest(
            @Min(100) @Max(60000) int deviceCount,
            @Min(1) @Max(10) int messagesPerDevice
    ) {}

    public record ThresholdUpdateRequest(
            @DecimalMin("10.0") @DecimalMax("100.0") double demandDischargeThresholdPct,
            @DecimalMin("100.0") @DecimalMax("200.0") double solarSurplusThresholdPct,
            @DecimalMin("50.0") @DecimalMax("100.0") double batteryMaxChargePct,
            @DecimalMin("1.0") @DecimalMax("50.0") double batteryMinReservePct,
            @DecimalMin("5.0") @DecimalMax("80.0") double lowSolarThresholdPct
    ) {}

    public record SimulationStatusResponse(
            boolean running,
            SimulationScenario scenario,
            boolean stormActive,
            boolean highDemandActive,
            int totalDevices,
            int solarDevices,
            int batteryDevices,
            int monitorDevices,
            long processedEvents,
            Instant lastActionTime,
            String statusMessage,
            List<String> affectedSolarNodes,
            List<String> activatedBatteryNodes,
            boolean simulated
    ) {}

    public record BatteryTransitionResult(
            String batteryId,
            BatteryEvent event,
            BatteryState previousState,
            BatteryState newState,
            boolean accepted,
            String message,
            Instant timestamp
    ) {}

    public record WebSocketEnvelope(
            String type,
            Instant timestamp,
            Object payload
    ) {}
}

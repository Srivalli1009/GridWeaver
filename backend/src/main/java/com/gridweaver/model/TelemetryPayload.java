package com.gridweaver.model;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;

public record TelemetryPayload(
        @NotBlank(message = "deviceId is required")
        String deviceId,

        @NotNull(message = "deviceType is required")
        DeviceType deviceType,

        @NotBlank(message = "zoneId is required")
        String zoneId,

        @DecimalMin(value = "-90.0", message = "latitude must be >= -90")
        @DecimalMax(value = "90.0", message = "latitude must be <= 90")
        double latitude,

        @DecimalMin(value = "-180.0", message = "longitude must be >= -180")
        @DecimalMax(value = "180.0", message = "longitude must be <= 180")
        double longitude,

        @DecimalMin(value = "0.0", message = "powerGenerationKw cannot be negative")
        double powerGenerationKw,

        @DecimalMin(value = "0.0", message = "powerConsumptionKw cannot be negative")
        double powerConsumptionKw,

        @DecimalMin(value = "0.0", message = "batteryPercentage must be >= 0")
        @DecimalMax(value = "100.0", message = "batteryPercentage must be <= 100")
        double batteryPercentage,

        boolean faultDetected,
        String faultReason,
        Instant timestamp,
        boolean simulated
) {}

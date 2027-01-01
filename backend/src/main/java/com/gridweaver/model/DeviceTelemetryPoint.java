package com.gridweaver.model;

import java.time.Instant;

public record DeviceTelemetryPoint(
        Instant timestamp,
        String timeLabel,
        double powerGenerationKw,
        double powerConsumptionKw,
        double batteryPercentage,
        double temperatureC,
        double voltageV,
        double currentA
) {}

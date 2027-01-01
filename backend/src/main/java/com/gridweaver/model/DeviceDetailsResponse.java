package com.gridweaver.model;

import java.util.List;

public record DeviceDetailsResponse(
        MicrogridDevice device,
        List<DeviceTelemetryPoint> telemetryHistory,
        List<GridEvent> recentEvents,
        List<BatteryTransitionRecord> transitionHistory
) {}

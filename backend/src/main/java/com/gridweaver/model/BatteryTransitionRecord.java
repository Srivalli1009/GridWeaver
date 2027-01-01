package com.gridweaver.model;

import java.time.Instant;

public record BatteryTransitionRecord(
        String id,
        String batteryId,
        String previousState,
        String newState,
        String triggeringEvent,
        Instant timestamp,
        String reason,
        boolean automatic,
        boolean accepted,
        String source
) {}

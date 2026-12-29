package com.gridweaver.model;

import java.time.Instant;

public record GridEvent(
        String id,
        Instant timestamp,
        String deviceId,
        String zoneId,
        String eventType,
        String previousState,
        String newState,
        String description,
        EventSeverity severity,
        String source,
        boolean simulated
) {}

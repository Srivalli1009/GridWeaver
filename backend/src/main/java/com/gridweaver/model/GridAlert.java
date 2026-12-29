package com.gridweaver.model;

import java.time.Instant;
import java.util.List;

public record GridAlert(
        String id,
        Instant timestamp,
        String title,
        String message,
        EventSeverity severity,
        String zoneId,
        List<String> affectedSolarNodes,
        List<String> activatedBatteryNodes,
        boolean active,
        boolean simulated
) {}

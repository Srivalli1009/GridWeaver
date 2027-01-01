package com.gridweaver.model;

public record EventSummaryStats(
        long totalEvents,
        long activeAlerts,
        long criticalAlerts,
        long unacknowledgedEvents,
        long resolvedEvents
) {}

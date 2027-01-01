package com.gridweaver.model;

import java.time.Instant;

public record GridEvent(
        String id,
        Instant timestamp,
        String title,
        String deviceId,
        String zoneId,
        String eventType,
        EventCategory category,
        String previousState,
        String newState,
        String description,
        EventSeverity severity,
        String source,
        boolean simulated,
        boolean acknowledged,
        Instant acknowledgedAt,
        String acknowledgedBy,
        boolean resolved,
        Instant resolvedAt,
        String resolvedBy
) {
    /**
     * Convenience constructor preserving 11-arg callers while filling rich event metadata.
     */
    public GridEvent(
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
    ) {
        this(
                id,
                timestamp,
                deriveTitle(eventType),
                deviceId,
                zoneId,
                eventType,
                deriveCategory(eventType, deviceId),
                previousState,
                newState,
                description,
                severity,
                source,
                simulated,
                false,
                null,
                null,
                false,
                null,
                null
        );
    }

    public GridEvent withAcknowledged(String operator, Instant at) {
        return new GridEvent(
                id, timestamp, title, deviceId, zoneId, eventType, category,
                previousState, newState, description, severity, source, simulated,
                true, at, operator, resolved, resolvedAt, resolvedBy
        );
    }

    public GridEvent withResolved(String operator, Instant at) {
        return new GridEvent(
                id, timestamp, title, deviceId, zoneId, eventType, category,
                previousState, newState, description, severity, source, simulated,
                acknowledged, acknowledgedAt, acknowledgedBy, true, at, operator
        );
    }

    private static String deriveTitle(String eventType) {
        if (eventType == null) return "SYSTEM EVENT";
        return switch (eventType) {
            case "STORM_TRIGGERED" -> "STORM DETECTED";
            case "DEMAND_INCREASED" -> "POWER IMBALANCE";
            case "NORMAL_RESTORED" -> "GRID STABILIZED";
            case "BATTERY_START_DISCHARGING" -> "BATTERY ACTIVATED";
            case "BATTERY_START_CHARGING" -> "BATTERY CHARGING";
            case "BATTERY_STOP_CHARGING", "BATTERY_STOP_DISCHARGING" -> "BATTERY STANDBY";
            case "BATTERY_DEVICE_FAILURE", "DEVICE_FAULT" -> "DEVICE FAULT DETECTED";
            case "BATTERY_RECOVER_DEVICE" -> "DEVICE RECOVERED";
            case "TRANSITION_REJECTED" -> "STATE TRANSITION DENIED";
            case "POWER_REDISTRIBUTION" -> "REGIONAL POWER TRANSFER";
            case "SIMULATOR_INITIALIZED" -> "MICROGRID INITIALIZED";
            default -> eventType.replace('_', ' ');
        };
    }

    private static EventCategory deriveCategory(String eventType, String deviceId) {
        if (eventType != null && (eventType.startsWith("BATTERY_") || eventType.equals("TRANSITION_REJECTED"))) {
            return EventCategory.BATTERY;
        }
        if (deviceId != null && deviceId.startsWith("BAT-")) {
            return EventCategory.BATTERY;
        }
        if (eventType != null && (eventType.contains("STORM") || eventType.contains("DEMAND")
                || eventType.contains("REDISTRIBUTION") || eventType.contains("NORMAL"))) {
            return EventCategory.GRID;
        }
        if (eventType != null && (eventType.contains("SIMULAT") || eventType.contains("STRESS"))) {
            return EventCategory.SYSTEM;
        }
        return EventCategory.DEVICE;
    }
}

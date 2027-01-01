package com.gridweaver.model;

import java.time.Instant;

public record EnergyFlowLink(
        String id,
        String flowType,
        String fromId,
        String fromLabel,
        String toId,
        String toLabel,
        double fromLat,
        double fromLng,
        double toLat,
        double toLng,
        double powerKw,
        String zoneId,
        String reason,
        Instant timestamp
) {}

package com.gridweaver.model;

import java.time.Instant;

public record PowerRedistribution(
        String id,
        String fromZoneId,
        String fromZoneName,
        String toZoneId,
        String toZoneName,
        double fromLat,
        double fromLng,
        double toLat,
        double toLng,
        double powerTransferredKw,
        String reason,
        Instant timestamp,
        boolean active
) {}

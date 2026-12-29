package com.gridweaver.model;

public record ZoneStatus(
        String zoneId,
        String zoneName,
        double centerLat,
        double centerLng,
        double solarGenerationKw,
        double powerConsumptionKw,
        double totalCapacityKw,
        double batteryCapacityKwh,
        double availableBatteryKwh,
        double currentLoadPct,
        double gridStabilityPct,
        int activeSolarCount,
        int totalSolarCount,
        int activeBatteryCount,
        int chargingBatteryCount,
        int dischargingBatteryCount,
        int faultyDeviceCount,
        double netPowerKw,
        String balancingStatus
) {}

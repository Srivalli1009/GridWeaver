package com.gridweaver.model;

import java.time.Instant;
import java.util.List;

public record DashboardOverview(
        int totalIoTDevices,
        int activeSolarPanels,
        int totalBatteryDevices,
        double totalPowerGenerationKw,
        double totalPowerConsumptionKw,
        double availableBatteryCapacityKwh,
        double totalBatteryCapacityKwh,
        int chargingBatteries,
        int dischargingBatteries,
        int idleBatteries,
        int faultyDevices,
        double overallGridStabilityPct,
        String gridHealthStatus,
        boolean stormActive,
        String stormBanner,
        SimulationScenario scenario,
        boolean simulationRunning,
        List<ZoneStatus> zones,
        List<PowerRedistribution> activeRedistributions,
        List<GridAlert> activeAlerts,
        List<GridEvent> recentEvents,
        Instant timestamp
) {}

package com.gridweaver.model;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public record EnergyAnalyticsResponse(
        List<AnalyticsPoint> timeSeries,
        List<ZoneAnalytics> zoneStats,
        BatteryDistributionStats batteryStats,
        Instant timestamp
) {
    public record AnalyticsPoint(
            Instant timestamp,
            String timeLabel,
            double solarGenerationKw,
            double powerConsumptionKw,
            double batteryChargingKw,
            double batteryDischargingKw,
            int chargingCount,
            int dischargingCount,
            double gridStabilityPct
    ) {}

    public record ZoneAnalytics(
            String zoneId,
            String zoneName,
            double generationKw,
            double demandKw,
            double availableBatteryKwh,
            double stabilityPct
    ) {}

    public record BatteryDistributionStats(
            int charging,
            int discharging,
            int idle,
            int fault,
            double averageChargePct,
            Map<String, Double> zoneChargeAvgPct
    ) {}
}

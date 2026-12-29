package com.gridweaver.model;

import java.time.Instant;

/**
 * Thread-safe representation of an IoT microgrid device (solar panel, home battery, or grid monitor).
 */
public class MicrogridDevice {
    private String deviceId;
    private String name;
    private DeviceType type;
    private String zoneId;
    private String zoneName;
    private double latitude;
    private double longitude;
    private double ratedCapacityKw;
    private double batteryCapacityKwh;
    private volatile double currentGenerationKw;
    private volatile double currentConsumptionKw;
    private volatile double batteryPercentage;
    private volatile DeviceOperatingState operatingState;
    private volatile BatteryState batteryState;
    private volatile String faultReason;
    private volatile Instant lastUpdated;
    private volatile boolean connectionActive;
    private boolean simulated;

    public MicrogridDevice() {
    }

    public MicrogridDevice(
            String deviceId,
            String name,
            DeviceType type,
            String zoneId,
            String zoneName,
            double latitude,
            double longitude,
            double ratedCapacityKw,
            double batteryCapacityKwh,
            double currentGenerationKw,
            double currentConsumptionKw,
            double batteryPercentage,
            DeviceOperatingState operatingState,
            BatteryState batteryState,
            String faultReason,
            Instant lastUpdated,
            boolean connectionActive,
            boolean simulated
    ) {
        this.deviceId = deviceId;
        this.name = name;
        this.type = type;
        this.zoneId = zoneId;
        this.zoneName = zoneName;
        this.latitude = latitude;
        this.longitude = longitude;
        this.ratedCapacityKw = ratedCapacityKw;
        this.batteryCapacityKwh = batteryCapacityKwh;
        this.currentGenerationKw = currentGenerationKw;
        this.currentConsumptionKw = currentConsumptionKw;
        this.batteryPercentage = batteryPercentage;
        this.operatingState = operatingState;
        this.batteryState = batteryState;
        this.faultReason = faultReason;
        this.lastUpdated = lastUpdated;
        this.connectionActive = connectionActive;
        this.simulated = simulated;
    }

    public MicrogridDevice copy() {
        return new MicrogridDevice(
                deviceId,
                name,
                type,
                zoneId,
                zoneName,
                latitude,
                longitude,
                ratedCapacityKw,
                batteryCapacityKwh,
                currentGenerationKw,
                currentConsumptionKw,
                batteryPercentage,
                operatingState,
                batteryState,
                faultReason,
                lastUpdated,
                connectionActive,
                simulated
        );
    }

    public String getDeviceId() { return deviceId; }
    public void setDeviceId(String deviceId) { this.deviceId = deviceId; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public DeviceType getType() { return type; }
    public void setType(DeviceType type) { this.type = type; }

    public String getZoneId() { return zoneId; }
    public void setZoneId(String zoneId) { this.zoneId = zoneId; }

    public String getZoneName() { return zoneName; }
    public void setZoneName(String zoneName) { this.zoneName = zoneName; }

    public double getLatitude() { return latitude; }
    public void setLatitude(double latitude) { this.latitude = latitude; }

    public double getLongitude() { return longitude; }
    public void setLongitude(double longitude) { this.longitude = longitude; }

    public double getRatedCapacityKw() { return ratedCapacityKw; }
    public void setRatedCapacityKw(double ratedCapacityKw) { this.ratedCapacityKw = ratedCapacityKw; }

    public double getBatteryCapacityKwh() { return batteryCapacityKwh; }
    public void setBatteryCapacityKwh(double batteryCapacityKwh) { this.batteryCapacityKwh = batteryCapacityKwh; }

    public double getCurrentGenerationKw() { return currentGenerationKw; }
    public void setCurrentGenerationKw(double currentGenerationKw) { this.currentGenerationKw = currentGenerationKw; }

    public double getCurrentConsumptionKw() { return currentConsumptionKw; }
    public void setCurrentConsumptionKw(double currentConsumptionKw) { this.currentConsumptionKw = currentConsumptionKw; }

    public double getBatteryPercentage() { return batteryPercentage; }
    public void setBatteryPercentage(double batteryPercentage) { this.batteryPercentage = batteryPercentage; }

    public DeviceOperatingState getOperatingState() { return operatingState; }
    public void setOperatingState(DeviceOperatingState operatingState) { this.operatingState = operatingState; }

    public BatteryState getBatteryState() { return batteryState; }
    public void setBatteryState(BatteryState batteryState) { this.batteryState = batteryState; }

    public String getFaultReason() { return faultReason; }
    public void setFaultReason(String faultReason) { this.faultReason = faultReason; }

    public Instant getLastUpdated() { return lastUpdated; }
    public void setLastUpdated(Instant lastUpdated) { this.lastUpdated = lastUpdated; }

    public boolean isConnectionActive() { return connectionActive; }
    public void setConnectionActive(boolean connectionActive) { this.connectionActive = connectionActive; }

    public boolean isSimulated() { return simulated; }
    public void setSimulated(boolean simulated) { this.simulated = simulated; }
}

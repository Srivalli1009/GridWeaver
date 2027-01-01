package com.gridweaver.model;

import java.time.Instant;

/**
 * Thread-safe representation of an IoT microgrid device with BESS & electrical telemetry.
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
    private volatile double stateOfHealthPct = 97.5;
    private volatile double temperatureC = 28.0;
    private volatile double voltageV = 400.0;
    private volatile double currentA = 0.0;
    private volatile double deviceHealthPct = 98.0;
    private volatile String connectivityStatus = "ONLINE";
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
        this.connectivityStatus = connectionActive ? "ONLINE" : "OFFLINE";
        this.voltageV = type == DeviceType.HOME_BATTERY ? 412.0 : (type == DeviceType.SOLAR_PANEL ? 380.0 : 480.0);
    }

    public MicrogridDevice copy() {
        MicrogridDevice copy = new MicrogridDevice(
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
        copy.setStateOfHealthPct(stateOfHealthPct);
        copy.setTemperatureC(temperatureC);
        copy.setVoltageV(voltageV);
        copy.setCurrentA(currentA);
        copy.setDeviceHealthPct(deviceHealthPct);
        copy.setConnectivityStatus(connectivityStatus);
        return copy;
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

    public double getStateOfHealthPct() { return stateOfHealthPct; }
    public void setStateOfHealthPct(double stateOfHealthPct) { this.stateOfHealthPct = stateOfHealthPct; }

    public double getTemperatureC() { return temperatureC; }
    public void setTemperatureC(double temperatureC) { this.temperatureC = temperatureC; }

    public double getVoltageV() { return voltageV; }
    public void setVoltageV(double voltageV) { this.voltageV = voltageV; }

    public double getCurrentA() { return currentA; }
    public void setCurrentA(double currentA) { this.currentA = currentA; }

    public double getDeviceHealthPct() { return deviceHealthPct; }
    public void setDeviceHealthPct(double deviceHealthPct) { this.deviceHealthPct = deviceHealthPct; }

    public String getConnectivityStatus() { return connectivityStatus; }
    public void setConnectivityStatus(String connectivityStatus) { this.connectivityStatus = connectivityStatus; }

    public DeviceOperatingState getOperatingState() { return operatingState; }
    public void setOperatingState(DeviceOperatingState operatingState) { this.operatingState = operatingState; }

    public BatteryState getBatteryState() { return batteryState; }
    public void setBatteryState(BatteryState batteryState) { this.batteryState = batteryState; }

    public String getFaultReason() { return faultReason; }
    public void setFaultReason(String faultReason) { this.faultReason = faultReason; }

    public Instant getLastUpdated() { return lastUpdated; }
    public void setLastUpdated(Instant lastUpdated) { this.lastUpdated = lastUpdated; }

    public boolean isConnectionActive() { return connectionActive; }
    public void setConnectionActive(boolean connectionActive) {
        this.connectionActive = connectionActive;
        this.connectivityStatus = connectionActive ? "ONLINE" : "OFFLINE";
    }

    public boolean isSimulated() { return simulated; }
    public void setSimulated(boolean simulated) { this.simulated = simulated; }
}

package com.gridweaver.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Externalized configuration properties for GridWeaver thresholds, Kafka topics, and simulator settings.
 */
@ConfigurationProperties(prefix = "gridweaver")
public class GridWeaverProperties {

    private KafkaProperties kafka = new KafkaProperties();
    private ThresholdProperties thresholds = new ThresholdProperties();
    private SimulatorProperties simulator = new SimulatorProperties();

    public KafkaProperties getKafka() {
        return kafka;
    }

    public void setKafka(KafkaProperties kafka) {
        this.kafka = kafka;
    }

    public ThresholdProperties getThresholds() {
        return thresholds;
    }

    public void setThresholds(ThresholdProperties thresholds) {
        this.thresholds = thresholds;
    }

    public SimulatorProperties getSimulator() {
        return simulator;
    }

    public void setSimulator(SimulatorProperties simulator) {
        this.simulator = simulator;
    }

    public static class KafkaProperties {
        private String mode = "external";
        private Topics topics = new Topics();

        public String getMode() {
            return mode;
        }

        public void setMode(String mode) {
            this.mode = mode;
        }

        public Topics getTopics() {
            return topics;
        }

        public void setTopics(Topics topics) {
            this.topics = topics;
        }
    }

    public static class Topics {
        private String telemetry = "iot-telemetry";
        private String batteryEvents = "battery-events";
        private String gridAlerts = "grid-alerts";
        private String deviceStatus = "device-status";

        public String getTelemetry() {
            return telemetry;
        }

        public void setTelemetry(String telemetry) {
            this.telemetry = telemetry;
        }

        public String getBatteryEvents() {
            return batteryEvents;
        }

        public void setBatteryEvents(String batteryEvents) {
            this.batteryEvents = batteryEvents;
        }

        public String getGridAlerts() {
            return gridAlerts;
        }

        public void setGridAlerts(String gridAlerts) {
            this.gridAlerts = gridAlerts;
        }

        public String getDeviceStatus() {
            return deviceStatus;
        }

        public void setDeviceStatus(String deviceStatus) {
            this.deviceStatus = deviceStatus;
        }
    }

    public static class ThresholdProperties {
        private volatile double demandDischargeThresholdPct = 80.0;
        private volatile double solarSurplusThresholdPct = 105.0;
        private volatile double batteryMaxChargePct = 98.0;
        private volatile double batteryMinReservePct = 12.0;
        private volatile double lowSolarThresholdPct = 35.0;

        public double getDemandDischargeThresholdPct() {
            return demandDischargeThresholdPct;
        }

        public void setDemandDischargeThresholdPct(double demandDischargeThresholdPct) {
            this.demandDischargeThresholdPct = demandDischargeThresholdPct;
        }

        public double getSolarSurplusThresholdPct() {
            return solarSurplusThresholdPct;
        }

        public void setSolarSurplusThresholdPct(double solarSurplusThresholdPct) {
            this.solarSurplusThresholdPct = solarSurplusThresholdPct;
        }

        public double getBatteryMaxChargePct() {
            return batteryMaxChargePct;
        }

        public void setBatteryMaxChargePct(double batteryMaxChargePct) {
            this.batteryMaxChargePct = batteryMaxChargePct;
        }

        public double getBatteryMinReservePct() {
            return batteryMinReservePct;
        }

        public void setBatteryMinReservePct(double batteryMinReservePct) {
            this.batteryMinReservePct = batteryMinReservePct;
        }

        public double getLowSolarThresholdPct() {
            return lowSolarThresholdPct;
        }

        public void setLowSolarThresholdPct(double lowSolarThresholdPct) {
            this.lowSolarThresholdPct = lowSolarThresholdPct;
        }
    }

    public static class SimulatorProperties {
        private int initialSolarNodes = 100;
        private int initialBatteryNodes = 50;
        private int initialMonitorNodes = 20;
        private long tickIntervalMs = 2000;
        private boolean autoStart = true;
        private int maxStressDevices = 60000;

        public int getInitialSolarNodes() {
            return initialSolarNodes;
        }

        public void setInitialSolarNodes(int initialSolarNodes) {
            this.initialSolarNodes = initialSolarNodes;
        }

        public int getInitialBatteryNodes() {
            return initialBatteryNodes;
        }

        public void setInitialBatteryNodes(int initialBatteryNodes) {
            this.initialBatteryNodes = initialBatteryNodes;
        }

        public int getInitialMonitorNodes() {
            return initialMonitorNodes;
        }

        public void setInitialMonitorNodes(int initialMonitorNodes) {
            this.initialMonitorNodes = initialMonitorNodes;
        }

        public long getTickIntervalMs() {
            return tickIntervalMs;
        }

        public void setTickIntervalMs(long tickIntervalMs) {
            this.tickIntervalMs = tickIntervalMs;
        }

        public boolean isAutoStart() {
            return autoStart;
        }

        public void setAutoStart(boolean autoStart) {
            this.autoStart = autoStart;
        }

        public int getMaxStressDevices() {
            return maxStressDevices;
        }

        public void setMaxStressDevices(int maxStressDevices) {
            this.maxStressDevices = maxStressDevices;
        }
    }
}

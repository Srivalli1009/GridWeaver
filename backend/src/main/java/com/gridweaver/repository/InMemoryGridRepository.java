package com.gridweaver.repository;

import com.gridweaver.model.DeviceType;
import com.gridweaver.model.EnergyAnalyticsResponse.AnalyticsPoint;
import com.gridweaver.model.GridAlert;
import com.gridweaver.model.GridEvent;
import com.gridweaver.model.MicrogridDevice;
import com.gridweaver.model.PowerRedistribution;
import com.gridweaver.model.ZoneStatus;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Thread-safe in-memory state store for microgrid devices, zones, alerts, events, and analytics history.
 */
@Repository
public class InMemoryGridRepository {

    public record ZoneDefinition(String zoneId, String zoneName, double centerLat, double centerLng, double spreadDegrees) {}

    public static final List<ZoneDefinition> ZONE_DEFINITIONS = List.of(
            new ZoneDefinition("ZONE-A", "Zone A - North Solar District", 30.3120, -97.7420, 0.018),
            new ZoneDefinition("ZONE-B", "Zone B - Downtown Commercial Core", 30.2680, -97.7430, 0.015),
            new ZoneDefinition("ZONE-C", "Zone C - East Residential Microgrid", 30.2690, -97.7010, 0.017),
            new ZoneDefinition("ZONE-D", "Zone D - South Industrial & Storage Park", 30.2260, -97.7450, 0.018)
    );

    private static final int MAX_EVENTS = 500;
    private static final int MAX_ALERTS = 100;
    private static final int MAX_ANALYTICS_POINTS = 120;

    private final ConcurrentHashMap<String, MicrogridDevice> devices = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, ZoneStatus> zoneStatuses = new ConcurrentHashMap<>();
    private final ConcurrentLinkedDeque<GridEvent> events = new ConcurrentLinkedDeque<>();
    private final ConcurrentLinkedDeque<GridAlert> alerts = new ConcurrentLinkedDeque<>();
    private final ConcurrentLinkedDeque<AnalyticsPoint> analyticsHistory = new ConcurrentLinkedDeque<>();
    private final CopyOnWriteArrayList<PowerRedistribution> activeRedistributions = new CopyOnWriteArrayList<>();

    public Optional<ZoneDefinition> findZoneDefinition(String zoneId) {
        return ZONE_DEFINITIONS.stream()
                .filter(z -> z.zoneId().equalsIgnoreCase(zoneId))
                .findFirst();
    }

    public ZoneDefinition resolveZoneOrDefault(String zoneId) {
        return findZoneDefinition(zoneId).orElse(ZONE_DEFINITIONS.getFirst());
    }

    public void saveDevice(MicrogridDevice device) {
        devices.put(device.getDeviceId(), device);
    }

    public Optional<MicrogridDevice> findDevice(String deviceId) {
        return Optional.ofNullable(devices.get(deviceId));
    }

    public Collection<MicrogridDevice> findAllDevicesRaw() {
        return devices.values();
    }

    public List<MicrogridDevice> findAllDevicesSnapshot() {
        List<MicrogridDevice> list = new ArrayList<>(devices.size());
        for (MicrogridDevice d : devices.values()) {
            list.add(d.copy());
        }
        return list;
    }

    public List<MicrogridDevice> findDevicesByType(DeviceType type) {
        List<MicrogridDevice> list = new ArrayList<>();
        for (MicrogridDevice d : devices.values()) {
            if (d.getType() == type) {
                list.add(d.copy());
            }
        }
        return list;
    }

    public int removeStressTestDevices() {
        int removed = 0;
        for (Map.Entry<String, MicrogridDevice> entry : devices.entrySet()) {
            if (entry.getKey().startsWith("STRESS-")) {
                if (devices.remove(entry.getKey()) != null) {
                    removed++;
                }
            }
        }
        return removed;
    }

    public int countDevices() {
        return devices.size();
    }

    public void saveZoneStatus(ZoneStatus status) {
        zoneStatuses.put(status.zoneId(), status);
    }

    public List<ZoneStatus> findAllZoneStatuses() {
        List<ZoneStatus> result = new ArrayList<>(ZONE_DEFINITIONS.size());
        for (ZoneDefinition def : ZONE_DEFINITIONS) {
            ZoneStatus status = zoneStatuses.get(def.zoneId());
            if (status != null) {
                result.add(status);
            }
        }
        return result;
    }

    public void addEvent(GridEvent event) {
        events.addFirst(event);
        while (events.size() > MAX_EVENTS) {
            events.pollLast();
        }
    }

    public List<GridEvent> findRecentEvents(int limit) {
        List<GridEvent> result = new ArrayList<>(Math.min(limit, events.size()));
        int count = 0;
        for (GridEvent event : events) {
            if (count >= limit) break;
            result.add(event);
            count++;
        }
        return result;
    }

    public void addAlert(GridAlert alert) {
        alerts.addFirst(alert);
        while (alerts.size() > MAX_ALERTS) {
            alerts.pollLast();
        }
    }

    public void clearActiveAlerts() {
        List<GridAlert> updated = new ArrayList<>(alerts.size());
        for (GridAlert alert : alerts) {
            updated.add(new GridAlert(
                    alert.id(),
                    alert.timestamp(),
                    alert.title(),
                    alert.message(),
                    alert.severity(),
                    alert.zoneId(),
                    alert.affectedSolarNodes(),
                    alert.activatedBatteryNodes(),
                    false,
                    alert.simulated()
            ));
        }
        alerts.clear();
        alerts.addAll(updated);
    }

    public List<GridAlert> findAlerts(boolean activeOnly, int limit) {
        List<GridAlert> result = new ArrayList<>();
        for (GridAlert alert : alerts) {
            if (!activeOnly || alert.active()) {
                result.add(alert);
                if (result.size() >= limit) break;
            }
        }
        return result;
    }

    public void addAnalyticsPoint(AnalyticsPoint point) {
        analyticsHistory.addLast(point);
        while (analyticsHistory.size() > MAX_ANALYTICS_POINTS) {
            analyticsHistory.pollFirst();
        }
    }

    public List<AnalyticsPoint> findAnalyticsHistory() {
        return new ArrayList<>(analyticsHistory);
    }

    public void replaceRedistributions(List<PowerRedistribution> redistributions) {
        activeRedistributions.clear();
        activeRedistributions.addAll(redistributions);
    }

    public List<PowerRedistribution> findActiveRedistributions() {
        return new ArrayList<>(activeRedistributions);
    }
}

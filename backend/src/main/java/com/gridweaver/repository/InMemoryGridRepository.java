package com.gridweaver.repository;

import com.gridweaver.model.BatteryTransitionRecord;
import com.gridweaver.model.DeviceTelemetryPoint;
import com.gridweaver.model.DeviceType;
import com.gridweaver.model.EnergyAnalyticsResponse.AnalyticsPoint;
import com.gridweaver.model.EnergyFlowLink;
import com.gridweaver.model.EventSeverity;
import com.gridweaver.model.EventSummaryStats;
import com.gridweaver.model.GridAlert;
import com.gridweaver.model.GridEvent;
import com.gridweaver.model.MicrogridDevice;
import com.gridweaver.model.PowerRedistribution;
import com.gridweaver.model.ZoneStatus;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Thread-safe in-memory state store for microgrid devices, BESS history, events, alerts, flows, and analytics.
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

    private static final int MAX_EVENTS = 600;
    private static final int MAX_ALERTS = 100;
    private static final int MAX_ANALYTICS_POINTS = 2000;
    private static final int MAX_DEVICE_HISTORY = 40;
    private static final int MAX_TRANSITION_HISTORY = 50;

    private final ConcurrentHashMap<String, MicrogridDevice> devices = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, ZoneStatus> zoneStatuses = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, GridEvent> eventsById = new ConcurrentHashMap<>();
    private final ConcurrentLinkedDeque<String> eventOrder = new ConcurrentLinkedDeque<>();
    private final ConcurrentLinkedDeque<GridAlert> alerts = new ConcurrentLinkedDeque<>();
    private final ConcurrentLinkedDeque<AnalyticsPoint> analyticsHistory = new ConcurrentLinkedDeque<>();
    private final CopyOnWriteArrayList<PowerRedistribution> activeRedistributions = new CopyOnWriteArrayList<>();
    private final CopyOnWriteArrayList<EnergyFlowLink> energyFlows = new CopyOnWriteArrayList<>();
    private final ConcurrentHashMap<String, ConcurrentLinkedDeque<DeviceTelemetryPoint>> deviceTelemetryHistory =
            new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, ConcurrentLinkedDeque<BatteryTransitionRecord>> batteryTransitionHistory =
            new ConcurrentHashMap<>();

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
        eventsById.put(event.id(), event);
        eventOrder.addFirst(event.id());
        while (eventOrder.size() > MAX_EVENTS) {
            String oldestId = eventOrder.pollLast();
            if (oldestId != null) {
                eventsById.remove(oldestId);
            }
        }
    }

    public Optional<GridEvent> findEvent(String eventId) {
        return Optional.ofNullable(eventsById.get(eventId));
    }

    public GridEvent acknowledgeEvent(String eventId, String operator) {
        GridEvent updated = eventsById.compute(eventId, (id, existing) -> {
            if (existing == null) {
                throw new NoSuchElementException("Event not found: " + eventId);
            }
            return existing.acknowledged() ? existing : existing.withAcknowledged(operator, Instant.now());
        });
        return updated;
    }

    public GridEvent resolveEvent(String eventId, String operator) {
        GridEvent updated = eventsById.compute(eventId, (id, existing) -> {
            if (existing == null) {
                throw new NoSuchElementException("Event not found: " + eventId);
            }
            return existing.resolved() ? existing : existing.withResolved(operator, Instant.now());
        });
        return updated;
    }

    public List<GridEvent> findRecentEvents(int limit) {
        List<GridEvent> result = new ArrayList<>(Math.min(limit, eventOrder.size()));
        int count = 0;
        for (String id : eventOrder) {
            if (count >= limit) break;
            GridEvent event = eventsById.get(id);
            if (event != null) {
                result.add(event);
                count++;
            }
        }
        return result;
    }

    public List<GridEvent> findEventsForDevice(String deviceId, int limit) {
        List<GridEvent> result = new ArrayList<>();
        for (String id : eventOrder) {
            GridEvent event = eventsById.get(id);
            if (event != null && deviceId.equalsIgnoreCase(event.deviceId())) {
                result.add(event);
                if (result.size() >= limit) break;
            }
        }
        return result;
    }

    public EventSummaryStats computeEventSummary() {
        long total = 0;
        long unacknowledged = 0;
        long resolved = 0;
        for (String id : eventOrder) {
            GridEvent event = eventsById.get(id);
            if (event == null) continue;
            total++;
            if (!event.acknowledged()) unacknowledged++;
            if (event.resolved()) resolved++;
        }
        long activeAlerts = 0;
        long criticalAlerts = 0;
        for (GridAlert alert : alerts) {
            if (alert.active()) {
                activeAlerts++;
                if (alert.severity() == EventSeverity.CRITICAL) {
                    criticalAlerts++;
                }
            }
        }
        return new EventSummaryStats(total, activeAlerts, criticalAlerts, unacknowledged, resolved);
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
        return findAnalyticsHistory("1h");
    }

    public List<AnalyticsPoint> findAnalyticsHistory(String range) {
        Duration window = switch (range == null ? "1h" : range.toLowerCase()) {
            case "15m" -> Duration.ofMinutes(15);
            case "24h" -> Duration.ofHours(24);
            case "7d" -> Duration.ofDays(7);
            default -> Duration.ofHours(1);
        };
        Instant cutoff = Instant.now().minus(window);
        List<AnalyticsPoint> filtered = new ArrayList<>();
        for (AnalyticsPoint pt : analyticsHistory) {
            if (!pt.timestamp().isBefore(cutoff)) {
                filtered.add(pt);
            }
        }
        // Keep charting responsive by returning up to 120 evenly sampled points
        if (filtered.size() <= 120) {
            return filtered;
        }
        List<AnalyticsPoint> sampled = new ArrayList<>(120);
        double step = filtered.size() / 120.0;
        for (int i = 0; i < 120; i++) {
            sampled.add(filtered.get(Math.min(filtered.size() - 1, (int) (i * step))));
        }
        return sampled;
    }

    public void replaceRedistributions(List<PowerRedistribution> redistributions) {
        activeRedistributions.clear();
        activeRedistributions.addAll(redistributions);
    }

    public List<PowerRedistribution> findActiveRedistributions() {
        return new ArrayList<>(activeRedistributions);
    }

    public void replaceEnergyFlows(List<EnergyFlowLink> flows) {
        energyFlows.clear();
        energyFlows.addAll(flows);
    }

    public List<EnergyFlowLink> findEnergyFlows() {
        return new ArrayList<>(energyFlows);
    }

    public void addDeviceTelemetryPoint(String deviceId, DeviceTelemetryPoint point) {
        ConcurrentLinkedDeque<DeviceTelemetryPoint> deque =
                deviceTelemetryHistory.computeIfAbsent(deviceId, ignored -> new ConcurrentLinkedDeque<>());
        deque.addLast(point);
        while (deque.size() > MAX_DEVICE_HISTORY) {
            deque.pollFirst();
        }
    }

    public List<DeviceTelemetryPoint> findDeviceTelemetryHistory(String deviceId) {
        ConcurrentLinkedDeque<DeviceTelemetryPoint> deque = deviceTelemetryHistory.get(deviceId);
        return deque == null ? List.of() : new ArrayList<>(deque);
    }

    public void addBatteryTransition(BatteryTransitionRecord record) {
        ConcurrentLinkedDeque<BatteryTransitionRecord> deque =
                batteryTransitionHistory.computeIfAbsent(record.batteryId(), ignored -> new ConcurrentLinkedDeque<>());
        deque.addFirst(record);
        while (deque.size() > MAX_TRANSITION_HISTORY) {
            deque.pollLast();
        }
    }

    public List<BatteryTransitionRecord> findBatteryTransitions(String batteryId) {
        ConcurrentLinkedDeque<BatteryTransitionRecord> deque = batteryTransitionHistory.get(batteryId);
        return deque == null ? List.of() : new ArrayList<>(deque);
    }
}

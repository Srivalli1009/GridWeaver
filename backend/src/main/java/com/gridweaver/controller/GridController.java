package com.gridweaver.controller;

import com.gridweaver.config.GridWeaverProperties;
import com.gridweaver.model.ApiRequests.BatteryTransitionRequest;
import com.gridweaver.model.ApiRequests.BatteryTransitionResult;
import com.gridweaver.model.ApiRequests.DeviceRegistrationRequest;
import com.gridweaver.model.ApiRequests.ThresholdUpdateRequest;
import com.gridweaver.model.DashboardOverview;
import com.gridweaver.model.DeviceDetailsResponse;
import com.gridweaver.model.DeviceType;
import com.gridweaver.model.EnergyAnalyticsResponse;
import com.gridweaver.model.EventSummaryStats;
import com.gridweaver.model.GridAlert;
import com.gridweaver.model.GridEvent;
import com.gridweaver.model.MicrogridDevice;
import com.gridweaver.model.PerformanceMetrics;
import com.gridweaver.model.SystemHealthStatus;
import com.gridweaver.model.ZoneStatus;
import com.gridweaver.repository.InMemoryGridRepository;
import com.gridweaver.service.BatteryStateMachineService;
import com.gridweaver.service.GridEvaluationService;
import com.gridweaver.service.GridWebSocketHandler;
import com.gridweaver.service.MetricsService;
import com.gridweaver.service.VirtualThreadIngestionService;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

/**
 * REST endpoints for GridWeaver dashboard metrics, devices, BESS batteries, events, analytics, health, and configuration.
 */
@RestController
@RequestMapping("/api")
public class GridController {

    private final InMemoryGridRepository repository;
    private final GridEvaluationService evaluationService;
    private final BatteryStateMachineService batteryStateMachineService;
    private final VirtualThreadIngestionService ingestionService;
    private final MetricsService metricsService;
    private final GridWebSocketHandler webSocketHandler;
    private final GridWeaverProperties properties;

    public GridController(
            InMemoryGridRepository repository,
            GridEvaluationService evaluationService,
            BatteryStateMachineService batteryStateMachineService,
            VirtualThreadIngestionService ingestionService,
            MetricsService metricsService,
            GridWebSocketHandler webSocketHandler,
            GridWeaverProperties properties
    ) {
        this.repository = repository;
        this.evaluationService = evaluationService;
        this.batteryStateMachineService = batteryStateMachineService;
        this.ingestionService = ingestionService;
        this.metricsService = metricsService;
        this.webSocketHandler = webSocketHandler;
        this.properties = properties;
    }

    @GetMapping("/dashboard/overview")
    public DashboardOverview getDashboardOverview() {
        return evaluationService.buildDashboardOverview();
    }

    @GetMapping("/devices")
    public List<MicrogridDevice> getDevices(
            @RequestParam(required = false) DeviceType type,
            @RequestParam(required = false) String zoneId
    ) {
        return repository.findAllDevicesSnapshot().stream()
                .filter(d -> type == null || d.getType() == type)
                .filter(d -> zoneId == null || zoneId.isBlank() || d.getZoneId().equalsIgnoreCase(zoneId))
                .sorted(Comparator.comparing(MicrogridDevice::getDeviceId))
                .toList();
    }

    @GetMapping("/devices/{deviceId}")
    public MicrogridDevice getDevice(@PathVariable String deviceId) {
        return repository.findDevice(deviceId)
                .map(MicrogridDevice::copy)
                .orElseThrow(() -> new NoSuchElementException("Device not found: " + deviceId));
    }

    @GetMapping("/devices/{deviceId}/details")
    public DeviceDetailsResponse getDeviceDetails(@PathVariable String deviceId) {
        MicrogridDevice device = repository.findDevice(deviceId)
                .map(MicrogridDevice::copy)
                .orElseThrow(() -> new NoSuchElementException("Device not found: " + deviceId));
        return new DeviceDetailsResponse(
                device,
                repository.findDeviceTelemetryHistory(deviceId),
                repository.findEventsForDevice(deviceId, 25),
                device.getType() == DeviceType.HOME_BATTERY ? repository.findBatteryTransitions(deviceId) : List.of()
        );
    }

    @PostMapping("/devices/register")
    public ResponseEntity<MicrogridDevice> registerDevice(@Valid @RequestBody DeviceRegistrationRequest request) {
        MicrogridDevice created = ingestionService.registerDeviceAsync(request).join();
        evaluationService.evaluateGridAndBroadcast(false, false);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/batteries")
    public List<MicrogridDevice> getBatteries(@RequestParam(required = false) String zoneId) {
        return repository.findDevicesByType(DeviceType.HOME_BATTERY).stream()
                .filter(b -> zoneId == null || zoneId.isBlank() || b.getZoneId().equalsIgnoreCase(zoneId))
                .sorted(Comparator.comparing(MicrogridDevice::getDeviceId))
                .toList();
    }

    @GetMapping("/batteries/{batteryId}/details")
    public DeviceDetailsResponse getBatteryDetails(@PathVariable String batteryId) {
        MicrogridDevice device = repository.findDevice(batteryId)
                .map(MicrogridDevice::copy)
                .orElseThrow(() -> new NoSuchElementException("Battery not found: " + batteryId));
        if (device.getType() != DeviceType.HOME_BATTERY) {
            throw new IllegalArgumentException("Device " + batteryId + " is not a battery node");
        }
        return new DeviceDetailsResponse(
                device,
                repository.findDeviceTelemetryHistory(batteryId),
                repository.findEventsForDevice(batteryId, 25),
                repository.findBatteryTransitions(batteryId)
        );
    }

    @PostMapping("/batteries/{batteryId}/transition")
    public ResponseEntity<BatteryTransitionResult> transitionBattery(
            @PathVariable String batteryId,
            @Valid @RequestBody BatteryTransitionRequest request
    ) {
        BatteryTransitionResult result = batteryStateMachineService.transitionBattery(
                batteryId,
                request.event(),
                request.reason(),
                "RestOperator",
                true
        );
        evaluationService.evaluateGridAndBroadcast(false, false);
        return result.accepted()
                ? ResponseEntity.ok(result)
                : ResponseEntity.status(HttpStatus.CONFLICT).body(result);
    }

    @GetMapping("/zones")
    public List<ZoneStatus> getZones() {
        return repository.findAllZoneStatuses();
    }

    @GetMapping("/events")
    public List<GridEvent> getEvents(@RequestParam(defaultValue = "200") int limit) {
        int safeLimit = Math.min(600, Math.max(1, limit));
        return repository.findRecentEvents(safeLimit);
    }

    @GetMapping("/events/summary")
    public EventSummaryStats getEventSummary() {
        return repository.computeEventSummary();
    }

    @PostMapping("/events/{eventId}/acknowledge")
    public GridEvent acknowledgeEvent(
            @PathVariable String eventId,
            @RequestParam(defaultValue = "GridOperator") String operator
    ) {
        GridEvent updated = repository.acknowledgeEvent(eventId, operator);
        webSocketHandler.broadcast("EVENT_UPDATED", updated);
        return updated;
    }

    @PostMapping("/events/{eventId}/resolve")
    public GridEvent resolveEvent(
            @PathVariable String eventId,
            @RequestParam(defaultValue = "GridOperator") String operator
    ) {
        GridEvent updated = repository.resolveEvent(eventId, operator);
        webSocketHandler.broadcast("EVENT_UPDATED", updated);
        return updated;
    }

    @GetMapping(value = "/events/export", produces = "text/csv")
    public ResponseEntity<String> exportEventsCsv(@RequestParam(defaultValue = "500") int limit) {
        List<GridEvent> list = repository.findRecentEvents(Math.min(600, Math.max(1, limit)));
        StringBuilder csv = new StringBuilder(
                "id,timestamp,title,deviceId,zoneId,category,severity,eventType,previousState,newState,acknowledged,resolved,source,description\n"
        );
        for (GridEvent evt : list) {
            csv.append(escapeCsv(evt.id())).append(',')
                    .append(escapeCsv(evt.timestamp().toString())).append(',')
                    .append(escapeCsv(evt.title())).append(',')
                    .append(escapeCsv(evt.deviceId())).append(',')
                    .append(escapeCsv(evt.zoneId())).append(',')
                    .append(escapeCsv(evt.category().name())).append(',')
                    .append(escapeCsv(evt.severity().name())).append(',')
                    .append(escapeCsv(evt.eventType())).append(',')
                    .append(escapeCsv(evt.previousState())).append(',')
                    .append(escapeCsv(evt.newState())).append(',')
                    .append(evt.acknowledged()).append(',')
                    .append(evt.resolved()).append(',')
                    .append(escapeCsv(evt.source())).append(',')
                    .append(escapeCsv(evt.description())).append('\n');
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=gridweaver-events.csv")
                .contentType(MediaType.parseMediaType("text/csv"))
                .body(csv.toString());
    }

    @GetMapping("/alerts")
    public List<GridAlert> getAlerts(
            @RequestParam(defaultValue = "false") boolean activeOnly,
            @RequestParam(defaultValue = "50") int limit
    ) {
        return repository.findAlerts(activeOnly, Math.min(100, Math.max(1, limit)));
    }

    @GetMapping("/analytics")
    public EnergyAnalyticsResponse getEnergyAnalytics(@RequestParam(defaultValue = "1h") String range) {
        return evaluationService.buildAnalytics(range);
    }

    @GetMapping("/metrics/performance")
    public PerformanceMetrics getPerformanceMetrics() {
        return metricsService.snapshot();
    }

    @GetMapping("/health/system")
    public SystemHealthStatus getSystemHealth() {
        return metricsService.buildSystemHealthStatus();
    }

    @GetMapping("/config/thresholds")
    public GridWeaverProperties.ThresholdProperties getThresholds() {
        return properties.getThresholds();
    }

    @PutMapping("/config/thresholds")
    public GridWeaverProperties.ThresholdProperties updateThresholds(@Valid @RequestBody ThresholdUpdateRequest request) {
        var thresholds = properties.getThresholds();
        thresholds.setDemandDischargeThresholdPct(request.demandDischargeThresholdPct());
        thresholds.setSolarSurplusThresholdPct(request.solarSurplusThresholdPct());
        thresholds.setBatteryMaxChargePct(request.batteryMaxChargePct());
        thresholds.setBatteryMinReservePct(request.batteryMinReservePct());
        thresholds.setLowSolarThresholdPct(request.lowSolarThresholdPct());
        evaluationService.evaluateGridAndBroadcast(true, false);
        return thresholds;
    }

    @GetMapping("/docs")
    public Map<String, Object> getApiDocumentation() {
        Map<String, Object> docs = new LinkedHashMap<>();
        docs.put("service", "GridWeaver Virtual Thread IoT Microgrid State Engine");
        docs.put("version", "2.0.0");
        docs.put("websocketEndpoint", "/ws/grid");
        docs.put("kafkaTopics", List.of("iot-telemetry", "battery-events", "grid-alerts", "device-status"));
        docs.put("endpoints", List.of(
                Map.of("method", "GET", "path", "/api/dashboard/overview", "description", "Fetch real-time KPIs, zones, energy flows, active alerts, and recent events"),
                Map.of("method", "GET", "path", "/api/devices", "description", "List all microgrid devices with optional type and zoneId filters"),
                Map.of("method", "GET", "path", "/api/devices/{deviceId}/details", "description", "Retrieve device telemetry history, health, and recent events"),
                Map.of("method", "POST", "path", "/api/devices/register", "description", "Register a new IoT device via Virtual Thread ingestion"),
                Map.of("method", "PATCH", "path", "/api/devices/{deviceId}/status", "description", "Update device operating state (including OFFLINE) and connection status"),
                Map.of("method", "GET", "path", "/api/batteries", "description", "Retrieve all BESS battery devices and current states"),
                Map.of("method", "GET", "path", "/api/batteries/{batteryId}/details", "description", "Retrieve BESS SOC/temperature telemetry history and Spring State Machine transition timeline"),
                Map.of("method", "POST", "path", "/api/batteries/{batteryId}/transition", "description", "Trigger a Spring State Machine transition event on a battery"),
                Map.of("method", "GET", "path", "/api/events", "description", "Fetch chronological grid & state transition events"),
                Map.of("method", "GET", "path", "/api/events/summary", "description", "Fetch event and alert summary counts"),
                Map.of("method", "POST", "path", "/api/events/{eventId}/acknowledge", "description", "Acknowledge an event without marking it resolved"),
                Map.of("method", "POST", "path", "/api/events/{eventId}/resolve", "description", "Resolve an event"),
                Map.of("method", "GET", "path", "/api/events/export", "description", "Export recent events as CSV"),
                Map.of("method", "GET", "path", "/api/analytics?range=15m|1h|24h|7d", "description", "Retrieve time-windowed energy analytics, import/export, and zone statistics"),
                Map.of("method", "GET", "path", "/api/metrics/performance", "description", "Retrieve live Virtual Thread, Kafka, throughput, latency, and JVM memory metrics"),
                Map.of("method", "GET", "path", "/api/health/system", "description", "Retrieve Actuator, Micrometer, Kafka producer/consumer, and WebSocket health status"),
                Map.of("method", "POST", "path", "/api/telemetry/ingest", "description", "Ingest single IoT telemetry payload on a Java 21 Virtual Thread"),
                Map.of("method", "POST", "path", "/api/telemetry/ingest-batch", "description", "Ingest concurrent batch of IoT telemetry payloads across virtual threads"),
                Map.of("method", "POST", "path", "/api/simulation/start", "description", "Start continuous simulated IoT telemetry"),
                Map.of("method", "POST", "path", "/api/simulation/stop", "description", "Pause continuous simulated IoT telemetry"),
                Map.of("method", "POST", "path", "/api/simulation/storm", "description", "Trigger storm scenario reducing solar generation and activating battery discharge"),
                Map.of("method", "POST", "path", "/api/simulation/demand", "description", "Simulate peak electricity demand surge (>80% threshold)"),
                Map.of("method", "POST", "path", "/api/simulation/restore", "description", "Restore normal generation, balanced demand, and healthy device states"),
                Map.of("method", "POST", "path", "/api/simulation/failure", "description", "Simulate device failure via Spring State Machine DEVICE_FAILURE"),
                Map.of("method", "POST", "path", "/api/simulation/stress-test", "description", "Run 10,000 to 50,000+ concurrent Java 21 Virtual Thread IoT load test")
        ));
        return docs;
    }

    private static String escapeCsv(String value) {
        if (value == null) return "\"\"";
        return "\"" + value.replace("\"", "\"\"") + "\"";
    }
}

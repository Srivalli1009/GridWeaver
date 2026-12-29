package com.gridweaver.controller;

import com.gridweaver.model.ApiRequests.DeviceStatusUpdateRequest;
import com.gridweaver.model.MicrogridDevice;
import com.gridweaver.model.TelemetryPayload;
import com.gridweaver.service.GridEvaluationService;
import com.gridweaver.service.VirtualThreadIngestionService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * High-concurrency IoT device telemetry and status ingestion endpoints backed by Java 21 Virtual Threads.
 */
@RestController
@RequestMapping("/api")
public class TelemetryController {

    private final VirtualThreadIngestionService ingestionService;
    private final GridEvaluationService evaluationService;

    public TelemetryController(
            VirtualThreadIngestionService ingestionService,
            GridEvaluationService evaluationService
    ) {
        this.ingestionService = ingestionService;
        this.evaluationService = evaluationService;
    }

    @PostMapping("/telemetry/ingest")
    public ResponseEntity<Map<String, Object>> ingestTelemetry(@Valid @RequestBody TelemetryPayload payload) {
        Map<String, Object> ack = ingestionService.ingestTelemetryAsync(payload).join();
        return ResponseEntity.accepted().body(ack);
    }

    @PostMapping("/telemetry/ingest-batch")
    public ResponseEntity<Map<String, Object>> ingestBatch(@Valid @RequestBody List<@Valid TelemetryPayload> payloads) {
        Map<String, Object> ack = ingestionService.ingestBatchAsync(payloads).join();
        return ResponseEntity.accepted().body(ack);
    }

    @PatchMapping("/devices/{deviceId}/status")
    public ResponseEntity<MicrogridDevice> updateDeviceStatus(
            @PathVariable String deviceId,
            @Valid @RequestBody DeviceStatusUpdateRequest request
    ) {
        MicrogridDevice updated = ingestionService.updateDeviceStatusAsync(deviceId, request).join();
        evaluationService.evaluateGridAndBroadcast(false, false);
        return ResponseEntity.ok(updated);
    }
}

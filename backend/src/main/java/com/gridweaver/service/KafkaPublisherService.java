package com.gridweaver.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gridweaver.config.GridWeaverProperties;
import com.gridweaver.model.ApiRequests.BatteryTransitionResult;
import com.gridweaver.model.GridAlert;
import com.gridweaver.model.TelemetryPayload;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;

import java.util.Map;

/**
 * Publishes IoT telemetry, battery events, grid alerts, and device status updates to Apache Kafka topics.
 */
@Service
public class KafkaPublisherService {

    private static final Logger log = LoggerFactory.getLogger(KafkaPublisherService.class);

    private final KafkaTemplate<String, String> kafkaTemplate;
    private final ObjectMapper objectMapper;
    private final GridWeaverProperties properties;
    private final MetricsService metricsService;

    public KafkaPublisherService(
            KafkaTemplate<String, String> kafkaTemplate,
            ObjectMapper objectMapper,
            GridWeaverProperties properties,
            MetricsService metricsService
    ) {
        this.kafkaTemplate = kafkaTemplate;
        this.objectMapper = objectMapper;
        this.properties = properties;
        this.metricsService = metricsService;
    }

    public void publishTelemetry(TelemetryPayload payload) {
        publish(properties.getKafka().getTopics().getTelemetry(), payload.deviceId(), payload);
    }

    public void publishBatteryEvent(BatteryTransitionResult event) {
        publish(properties.getKafka().getTopics().getBatteryEvents(), event.batteryId(), event);
    }

    public void publishGridAlert(GridAlert alert) {
        publish(properties.getKafka().getTopics().getGridAlerts(), alert.id(), alert);
    }

    public void publishDeviceStatus(String deviceId, Map<String, Object> statusPayload) {
        publish(properties.getKafka().getTopics().getDeviceStatus(), deviceId, statusPayload);
    }

    private void publish(String topic, String key, Object payload) {
        try {
            String json = objectMapper.writeValueAsString(payload);
            kafkaTemplate.send(topic, key, json).whenComplete((result, ex) -> {
                if (ex != null) {
                    metricsService.recordKafkaError();
                    log.warn("Kafka publish failed for topic={} key={}: {}", topic, key, ex.getMessage());
                } else {
                    metricsService.recordKafkaPublished(topic);
                }
            });
        } catch (Exception e) {
            metricsService.recordKafkaError();
            log.warn("Failed to serialize Kafka payload for topic={}: {}", topic, e.getMessage());
        }
    }
}

package com.gridweaver.model;

import java.time.Instant;
import java.util.Map;

public record SystemHealthStatus(
        PerformanceMetrics performance,
        String kafkaProducerStatus,
        String kafkaConsumerStatus,
        String websocketStatus,
        int connectedWebsocketClients,
        String actuatorHealthStatus,
        Map<String, Object> micrometerMetrics,
        Instant timestamp
) {}

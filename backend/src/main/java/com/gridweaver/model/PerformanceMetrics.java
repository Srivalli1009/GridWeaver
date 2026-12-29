package com.gridweaver.model;

import java.time.Instant;
import java.util.Map;

public record PerformanceMetrics(
        long activeVirtualThreads,
        int jvmPlatformThreads,
        long activeDeviceConnections,
        long totalEventsReceived,
        long totalEventsProcessed,
        long totalErrors,
        double avgProcessingLatencyMs,
        double maxProcessingLatencyMs,
        double throughputEventsPerSec,
        long kafkaPublishedCount,
        long kafkaConsumedCount,
        long kafkaErrorCount,
        Map<String, Long> kafkaTopicCounts,
        double heapUsedMb,
        double heapMaxMb,
        double nonHeapUsedMb,
        int availableProcessors,
        long uptimeSeconds,
        boolean stressTestRunning,
        int stressTestTargetConnections,
        long stressTestCompletedMessages,
        String kafkaMode,
        Instant timestamp
) {}

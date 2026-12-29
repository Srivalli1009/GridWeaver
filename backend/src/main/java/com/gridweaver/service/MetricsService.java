package com.gridweaver.service;

import com.gridweaver.config.GridWeaverProperties;
import com.gridweaver.model.PerformanceMetrics;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.lang.management.ManagementFactory;
import java.lang.management.MemoryMXBean;
import java.lang.management.ThreadMXBean;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.LongAdder;

/**
 * Collects authentic JVM, Virtual Thread, Kafka, and telemetry ingestion performance metrics.
 */
@Service
public class MetricsService {

    private final GridWeaverProperties properties;
    private final Instant startedAt = Instant.now();

    private final AtomicLong activeVirtualThreads = new AtomicLong(0);
    private final AtomicLong activeDeviceConnections = new AtomicLong(0);

    private final LongAdder totalEventsReceived = new LongAdder();
    private final LongAdder totalEventsProcessed = new LongAdder();
    private final LongAdder totalErrors = new LongAdder();

    private final LongAdder latencySumNanos = new LongAdder();
    private final LongAdder latencyCount = new LongAdder();
    private final AtomicLong maxLatencyNanos = new AtomicLong(0);

    private final LongAdder currentSecondEvents = new LongAdder();
    private volatile double lastThroughputPerSec = 0.0;

    private final LongAdder kafkaPublishedCount = new LongAdder();
    private final LongAdder kafkaConsumedCount = new LongAdder();
    private final LongAdder kafkaErrorCount = new LongAdder();
    private final ConcurrentHashMap<String, LongAdder> kafkaTopicCounts = new ConcurrentHashMap<>();

    private final AtomicBoolean stressTestRunning = new AtomicBoolean(false);
    private final AtomicInteger stressTestTargetConnections = new AtomicInteger(0);
    private final AtomicLong stressTestCompletedMessages = new AtomicLong(0);

    public MetricsService(GridWeaverProperties properties) {
        this.properties = properties;
        kafkaTopicCounts.put(properties.getKafka().getTopics().getTelemetry(), new LongAdder());
        kafkaTopicCounts.put(properties.getKafka().getTopics().getBatteryEvents(), new LongAdder());
        kafkaTopicCounts.put(properties.getKafka().getTopics().getGridAlerts(), new LongAdder());
        kafkaTopicCounts.put(properties.getKafka().getTopics().getDeviceStatus(), new LongAdder());
    }

    @Scheduled(fixedRate = 1000)
    public void rolloverThroughputWindow() {
        long count = currentSecondEvents.sumThenReset();
        lastThroughputPerSec = (lastThroughputPerSec * 0.35) + (count * 0.65);
    }

    public void incrementActiveVirtualThreads() {
        activeVirtualThreads.incrementAndGet();
    }

    public void decrementActiveVirtualThreads() {
        activeVirtualThreads.updateAndGet(v -> Math.max(0, v - 1));
    }

    public void setActiveDeviceConnections(long count) {
        activeDeviceConnections.set(Math.max(0, count));
    }

    public void incrementActiveDeviceConnections(long delta) {
        activeDeviceConnections.addAndGet(delta);
    }

    public void decrementActiveDeviceConnections(long delta) {
        activeDeviceConnections.updateAndGet(v -> Math.max(0, v - delta));
    }

    public void recordEventReceived() {
        totalEventsReceived.increment();
    }

    public void recordIngestionLatency(long durationNanos) {
        latencySumNanos.add(durationNanos);
        latencyCount.increment();
        maxLatencyNanos.accumulateAndGet(durationNanos, Math::max);
    }

    public void recordEventProcessed(long durationNanos) {
        totalEventsProcessed.increment();
        currentSecondEvents.increment();
        latencySumNanos.add(durationNanos);
        latencyCount.increment();
        maxLatencyNanos.accumulateAndGet(durationNanos, Math::max);
    }

    public void recordKafkaEventProcessed() {
        totalEventsProcessed.increment();
        currentSecondEvents.increment();
    }

    public void recordError() {
        totalErrors.increment();
    }

    public void recordKafkaPublished(String topic) {
        kafkaPublishedCount.increment();
        kafkaTopicCounts.computeIfAbsent(topic, ignored -> new LongAdder()).increment();
    }

    public void recordKafkaConsumed(String topic) {
        kafkaConsumedCount.increment();
        kafkaTopicCounts.computeIfAbsent(topic + ":consumed", ignored -> new LongAdder()).increment();
    }

    public void recordKafkaError() {
        kafkaErrorCount.increment();
        totalErrors.increment();
    }

    public void startStressTest(int targetConnections) {
        stressTestRunning.set(true);
        stressTestTargetConnections.set(targetConnections);
        stressTestCompletedMessages.set(0);
    }

    public void addStressTestCompleted(long count) {
        stressTestCompletedMessages.addAndGet(count);
    }

    public void finishStressTest() {
        stressTestRunning.set(false);
    }

    public long getTotalProcessedEvents() {
        return totalEventsProcessed.sum();
    }

    public PerformanceMetrics snapshot() {
        MemoryMXBean memoryMXBean = ManagementFactory.getMemoryMXBean();
        ThreadMXBean threadMXBean = ManagementFactory.getThreadMXBean();

        double heapUsedMb = memoryMXBean.getHeapMemoryUsage().getUsed() / (1024.0 * 1024.0);
        double heapMaxMb = memoryMXBean.getHeapMemoryUsage().getMax() / (1024.0 * 1024.0);
        double nonHeapUsedMb = memoryMXBean.getNonHeapMemoryUsage().getUsed() / (1024.0 * 1024.0);

        long count = latencyCount.sum();
        double avgLatencyMs = count == 0 ? 0.0 : (latencySumNanos.sum() / (double) count) / 1_000_000.0;
        double maxLatencyMs = maxLatencyNanos.get() / 1_000_000.0;

        Map<String, Long> topicSnapshot = new LinkedHashMap<>();
        kafkaTopicCounts.forEach((k, v) -> topicSnapshot.put(k, v.sum()));

        long uptimeSeconds = Math.max(1L, Instant.now().getEpochSecond() - startedAt.getEpochSecond());

        return new PerformanceMetrics(
                activeVirtualThreads.get(),
                threadMXBean.getThreadCount(),
                activeDeviceConnections.get(),
                totalEventsReceived.sum(),
                totalEventsProcessed.sum(),
                totalErrors.sum(),
                round2(avgLatencyMs),
                round2(maxLatencyMs),
                round2(lastThroughputPerSec),
                kafkaPublishedCount.sum(),
                kafkaConsumedCount.sum(),
                kafkaErrorCount.sum(),
                topicSnapshot,
                round2(heapUsedMb),
                round2(heapMaxMb),
                round2(nonHeapUsedMb),
                Runtime.getRuntime().availableProcessors(),
                uptimeSeconds,
                stressTestRunning.get(),
                stressTestTargetConnections.get(),
                stressTestCompletedMessages.get(),
                properties.getKafka().getMode(),
                Instant.now()
        );
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}

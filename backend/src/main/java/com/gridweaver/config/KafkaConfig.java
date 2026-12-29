package com.gridweaver.config;

import com.gridweaver.service.MetricsService;
import org.apache.kafka.clients.admin.NewTopic;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.ConcurrentKafkaListenerContainerFactory;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.ConsumerFactory;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.util.backoff.FixedBackOff;

/**
 * Configures Kafka topics and resilient consumer error handling.
 */
@Configuration
public class KafkaConfig {

    private static final Logger log = LoggerFactory.getLogger(KafkaConfig.class);

    @Bean
    public NewTopic iotTelemetryTopic(GridWeaverProperties props) {
        return TopicBuilder.name(props.getKafka().getTopics().getTelemetry())
                .partitions(3)
                .replicas(1)
                .build();
    }

    @Bean
    public NewTopic batteryEventsTopic(GridWeaverProperties props) {
        return TopicBuilder.name(props.getKafka().getTopics().getBatteryEvents())
                .partitions(3)
                .replicas(1)
                .build();
    }

    @Bean
    public NewTopic gridAlertsTopic(GridWeaverProperties props) {
        return TopicBuilder.name(props.getKafka().getTopics().getGridAlerts())
                .partitions(3)
                .replicas(1)
                .build();
    }

    @Bean
    public NewTopic deviceStatusTopic(GridWeaverProperties props) {
        return TopicBuilder.name(props.getKafka().getTopics().getDeviceStatus())
                .partitions(3)
                .replicas(1)
                .build();
    }

    @Bean
    public DefaultErrorHandler kafkaErrorHandler(MetricsService metricsService) {
        DefaultErrorHandler handler = new DefaultErrorHandler((record, exception) -> {
            metricsService.recordKafkaError();
            log.warn("Kafka record processing failed on topic={} key={}: {}",
                    record != null ? record.topic() : "unknown",
                    record != null ? record.key() : "unknown",
                    exception.getMessage());
        }, new FixedBackOff(300L, 1L));
        handler.setAckAfterHandle(true);
        return handler;
    }

    @Bean
    public ConcurrentKafkaListenerContainerFactory<String, String> kafkaListenerContainerFactory(
            ConsumerFactory<String, String> consumerFactory,
            DefaultErrorHandler kafkaErrorHandler
    ) {
        ConcurrentKafkaListenerContainerFactory<String, String> factory =
                new ConcurrentKafkaListenerContainerFactory<>();
        factory.setConsumerFactory(consumerFactory);
        factory.setConcurrency(3);
        factory.setCommonErrorHandler(kafkaErrorHandler);
        return factory;
    }
}

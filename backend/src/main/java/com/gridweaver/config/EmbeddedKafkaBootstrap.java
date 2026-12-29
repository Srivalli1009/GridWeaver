package com.gridweaver.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.context.ApplicationContextInitializer;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.event.ContextClosedEvent;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;
import org.springframework.kafka.test.EmbeddedKafkaKraftBroker;

import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Optional in-process KRaft Apache Kafka broker activated when profile "embedded-kafka"
 * or KAFKA_MODE=embedded is set, allowing full real Kafka processing without Docker.
 */
public class EmbeddedKafkaBootstrap implements ApplicationContextInitializer<ConfigurableApplicationContext> {

    private static final Logger log = LoggerFactory.getLogger(EmbeddedKafkaBootstrap.class);
    private static final AtomicBoolean STARTED = new AtomicBoolean(false);
    private static volatile EmbeddedKafkaKraftBroker broker;

    @Override
    public void initialize(ConfigurableApplicationContext applicationContext) {
        ConfigurableEnvironment env = applicationContext.getEnvironment();
        String mode = env.getProperty("gridweaver.kafka.mode", "external");
        boolean embeddedProfile = java.util.Arrays.asList(env.getActiveProfiles()).contains("embedded-kafka");

        if (!"embedded".equalsIgnoreCase(mode) && !embeddedProfile) {
            return;
        }

        if (STARTED.compareAndSet(false, true)) {
            log.info("Starting embedded KRaft Apache Kafka broker for GridWeaver...");
            EmbeddedKafkaKraftBroker kraftBroker = new EmbeddedKafkaKraftBroker(
                    1,
                    3,
                    "iot-telemetry",
                    "battery-events",
                    "grid-alerts",
                    "device-status"
            );
            kraftBroker.afterPropertiesSet();
            broker = kraftBroker;

            String bootstrap = kraftBroker.getBrokersAsString();
            log.info("Embedded KRaft Kafka broker started at {}", bootstrap);

            env.getPropertySources().addFirst(new MapPropertySource("embeddedKafkaOverride", Map.of(
                    "spring.kafka.bootstrap-servers", bootstrap,
                    "gridweaver.kafka.mode", "embedded"
            )));
        }

        applicationContext.addApplicationListener(event -> {
            if (event instanceof ContextClosedEvent && broker != null && STARTED.compareAndSet(true, false)) {
                log.info("Shutting down embedded KRaft Apache Kafka broker...");
                try {
                    broker.destroy();
                } catch (Exception e) {
                    log.warn("Error stopping embedded Kafka broker: {}", e.getMessage());
                }
            }
        });
    }
}

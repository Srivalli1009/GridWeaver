package com.gridweaver.config;

import org.springframework.boot.web.embedded.tomcat.TomcatProtocolHandlerCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.task.AsyncTaskExecutor;
import org.springframework.core.task.support.TaskExecutorAdapter;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadFactory;

/**
 * Configures actual Java 21 Virtual Threads (Project Loom) for IoT telemetry ingestion,
 * Tomcat HTTP requests, and device connection simulation.
 */
@Configuration
public class VirtualThreadConfig {

    @Bean(name = "virtualThreadExecutor", destroyMethod = "close")
    public ExecutorService virtualThreadExecutor() {
        ThreadFactory factory = Thread.ofVirtual()
                .name("gridweaver-vt-", 0)
                .factory();
        return Executors.newThreadPerTaskExecutor(factory);
    }

    @Bean(name = "applicationTaskExecutor")
    public AsyncTaskExecutor applicationTaskExecutor(ExecutorService virtualThreadExecutor) {
        return new TaskExecutorAdapter(virtualThreadExecutor);
    }

    @Bean
    public TomcatProtocolHandlerCustomizer<?> protocolHandlerVirtualThreadExecutorCustomizer() {
        return protocolHandler -> protocolHandler.setExecutor(
                Executors.newThreadPerTaskExecutor(
                        Thread.ofVirtual().name("tomcat-vt-", 0).factory()
                )
        );
    }
}

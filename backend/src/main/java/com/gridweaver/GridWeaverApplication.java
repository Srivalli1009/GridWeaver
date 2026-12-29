package com.gridweaver;

import com.gridweaver.config.EmbeddedKafkaBootstrap;
import com.gridweaver.config.GridWeaverProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * GridWeaver - Virtual Thread IoT Microgrid State Engine.
 */
@SpringBootApplication
@EnableScheduling
@EnableConfigurationProperties(GridWeaverProperties.class)
public class GridWeaverApplication {

    public static void main(String[] args) {
        SpringApplication app = new SpringApplication(GridWeaverApplication.class);
        app.addInitializers(new EmbeddedKafkaBootstrap());
        app.run(args);
    }
}

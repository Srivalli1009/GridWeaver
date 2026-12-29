package com.gridweaver.config;

import com.gridweaver.model.BatteryEvent;
import com.gridweaver.model.BatteryState;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.statemachine.config.EnableStateMachineFactory;
import org.springframework.statemachine.config.EnumStateMachineConfigurerAdapter;
import org.springframework.statemachine.config.builders.StateMachineStateConfigurer;
import org.springframework.statemachine.config.builders.StateMachineTransitionConfigurer;
import org.springframework.statemachine.guard.Guard;

import java.util.EnumSet;

/**
 * Spring State Machine definition governing valid battery state transitions and threshold guards.
 */
@Configuration
@EnableStateMachineFactory
public class BatteryStateMachineConfig extends EnumStateMachineConfigurerAdapter<BatteryState, BatteryEvent> {

    private final GridWeaverProperties properties;

    public BatteryStateMachineConfig(GridWeaverProperties properties) {
        this.properties = properties;
    }

    @Override
    public void configure(StateMachineStateConfigurer<BatteryState, BatteryEvent> states) throws Exception {
        states
                .withStates()
                .initial(BatteryState.IDLE)
                .states(EnumSet.allOf(BatteryState.class));
    }

    @Override
    public void configure(StateMachineTransitionConfigurer<BatteryState, BatteryEvent> transitions) throws Exception {
        transitions
                // IDLE transitions
                .withExternal()
                    .source(BatteryState.IDLE)
                    .target(BatteryState.CHARGING)
                    .event(BatteryEvent.START_CHARGING)
                    .guard(canChargeGuard())
                    .and()
                .withExternal()
                    .source(BatteryState.IDLE)
                    .target(BatteryState.DISCHARGING)
                    .event(BatteryEvent.START_DISCHARGING)
                    .guard(canDischargeGuard())
                    .and()
                .withExternal()
                    .source(BatteryState.IDLE)
                    .target(BatteryState.FAULT)
                    .event(BatteryEvent.DEVICE_FAILURE)
                    .and()

                // CHARGING transitions
                .withExternal()
                    .source(BatteryState.CHARGING)
                    .target(BatteryState.IDLE)
                    .event(BatteryEvent.STOP_CHARGING)
                    .and()
                .withExternal()
                    .source(BatteryState.CHARGING)
                    .target(BatteryState.DISCHARGING)
                    .event(BatteryEvent.START_DISCHARGING)
                    .guard(canDischargeGuard())
                    .and()
                .withExternal()
                    .source(BatteryState.CHARGING)
                    .target(BatteryState.FAULT)
                    .event(BatteryEvent.DEVICE_FAILURE)
                    .and()

                // DISCHARGING transitions
                .withExternal()
                    .source(BatteryState.DISCHARGING)
                    .target(BatteryState.IDLE)
                    .event(BatteryEvent.STOP_DISCHARGING)
                    .and()
                .withExternal()
                    .source(BatteryState.DISCHARGING)
                    .target(BatteryState.CHARGING)
                    .event(BatteryEvent.START_CHARGING)
                    .guard(canChargeGuard())
                    .and()
                .withExternal()
                    .source(BatteryState.DISCHARGING)
                    .target(BatteryState.FAULT)
                    .event(BatteryEvent.DEVICE_FAILURE)
                    .and()

                // FAULT recovery transition (invalid transitions like FAULT -> CHARGING are automatically denied)
                .withExternal()
                    .source(BatteryState.FAULT)
                    .target(BatteryState.IDLE)
                    .event(BatteryEvent.RECOVER_DEVICE);
    }

    @Bean
    public Guard<BatteryState, BatteryEvent> canChargeGuard() {
        return context -> {
            Object pctObj = context.getMessageHeaders().get("batteryPercentage");
            if (pctObj instanceof Number num) {
                return num.doubleValue() < properties.getThresholds().getBatteryMaxChargePct();
            }
            return true;
        };
    }

    @Bean
    public Guard<BatteryState, BatteryEvent> canDischargeGuard() {
        return context -> {
            Object pctObj = context.getMessageHeaders().get("batteryPercentage");
            if (pctObj instanceof Number num) {
                return num.doubleValue() > properties.getThresholds().getBatteryMinReservePct();
            }
            return true;
        };
    }
}

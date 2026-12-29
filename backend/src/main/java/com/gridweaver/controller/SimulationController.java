package com.gridweaver.controller;

import com.gridweaver.model.ApiRequests.SimulationStatusResponse;
import com.gridweaver.model.ApiRequests.StressTestRequest;
import com.gridweaver.service.IoTSimulatorService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Simulation Control Center REST APIs (start/stop, storm, demand surge, restore, fault, virtual-thread stress test).
 */
@RestController
@RequestMapping("/api/simulation")
public class SimulationController {

    private final IoTSimulatorService simulatorService;

    public SimulationController(IoTSimulatorService simulatorService) {
        this.simulatorService = simulatorService;
    }

    @GetMapping("/status")
    public SimulationStatusResponse getStatus() {
        return simulatorService.getSimulationStatus();
    }

    @PostMapping("/start")
    public SimulationStatusResponse startSimulation() {
        return simulatorService.startSimulation();
    }

    @PostMapping("/stop")
    public SimulationStatusResponse stopSimulation() {
        return simulatorService.stopSimulation();
    }

    @PostMapping("/storm")
    public SimulationStatusResponse triggerStorm() {
        return simulatorService.triggerStorm();
    }

    @PostMapping("/demand")
    public SimulationStatusResponse increaseDemand() {
        return simulatorService.increaseDemand();
    }

    @PostMapping("/restore")
    public SimulationStatusResponse restoreNormal() {
        return simulatorService.restoreNormalConditions();
    }

    @PostMapping("/failure")
    public SimulationStatusResponse simulateFailure(@RequestParam(required = false) String deviceId) {
        return simulatorService.simulateDeviceFailure(deviceId);
    }

    @PostMapping("/stress-test")
    public ResponseEntity<SimulationStatusResponse> runStressTest(@Valid @RequestBody(required = false) StressTestRequest request) {
        int devices = request != null ? request.deviceCount() : 10000;
        int msgs = request != null ? request.messagesPerDevice() : 1;
        return ResponseEntity.accepted().body(simulatorService.runConcurrencyStressTest(devices, msgs));
    }
}

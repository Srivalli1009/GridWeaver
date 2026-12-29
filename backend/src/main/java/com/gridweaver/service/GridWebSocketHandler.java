package com.gridweaver.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gridweaver.model.ApiRequests.WebSocketEnvelope;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.io.IOException;
import java.time.Instant;
import java.util.concurrent.CopyOnWriteArraySet;

/**
 * Broadcasts live grid snapshots, battery transitions, alerts, and events to connected dashboard clients.
 */
@Component
public class GridWebSocketHandler extends TextWebSocketHandler {

    private static final Logger log = LoggerFactory.getLogger(GridWebSocketHandler.class);

    private final CopyOnWriteArraySet<WebSocketSession> sessions = new CopyOnWriteArraySet<>();
    private final ObjectMapper objectMapper;

    public GridWebSocketHandler(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        sessions.add(session);
        log.debug("WebSocket client connected: {} (total={})", session.getId(), sessions.size());
        sendToSession(session, "CONNECTED", java.util.Map.of("sessionId", session.getId(), "status", "ok"));
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        sessions.remove(session);
        log.debug("WebSocket client disconnected: {} (total={})", session.getId(), sessions.size());
    }

    @Override
    public void handleTransportError(WebSocketSession session, Throwable exception) {
        sessions.remove(session);
        log.warn("WebSocket transport error for session {}: {}", session.getId(), exception.getMessage());
    }

    public int getConnectedClientCount() {
        return sessions.size();
    }

    public void broadcast(String type, Object payload) {
        if (sessions.isEmpty()) {
            return;
        }
        String json;
        try {
            json = objectMapper.writeValueAsString(new WebSocketEnvelope(type, Instant.now(), payload));
        } catch (Exception e) {
            log.warn("Failed to serialize WebSocket message type={}: {}", type, e.getMessage());
            return;
        }

        TextMessage message = new TextMessage(json);
        for (WebSocketSession session : sessions) {
            if (!session.isOpen()) {
                sessions.remove(session);
                continue;
            }
            sendSynchronized(session, message);
        }
    }

    private void sendToSession(WebSocketSession session, String type, Object payload) {
        try {
            String json = objectMapper.writeValueAsString(new WebSocketEnvelope(type, Instant.now(), payload));
            sendSynchronized(session, new TextMessage(json));
        } catch (Exception e) {
            log.debug("Failed initial WebSocket send: {}", e.getMessage());
        }
    }

    private void sendSynchronized(WebSocketSession session, TextMessage message) {
        synchronized (session) {
            try {
                if (session.isOpen()) {
                    session.sendMessage(message);
                }
            } catch (IOException | IllegalStateException e) {
                sessions.remove(session);
            }
        }
    }
}

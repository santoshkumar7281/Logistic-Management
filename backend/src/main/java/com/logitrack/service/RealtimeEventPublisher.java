package com.logitrack.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.util.Map;

@Service
public class RealtimeEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(RealtimeEventPublisher.class);

    private final SimpMessagingTemplate messagingTemplate;

    public RealtimeEventPublisher(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    public void publishTrackingUpdate(String trackingNumber, Map<String, Object> payload) {
        try {
            messagingTemplate.convertAndSend("/topic/tracking/" + trackingNumber.toUpperCase(), payload);
        } catch (Exception ex) {
            log.debug("WebSocket tracking publish skipped: {}", ex.getMessage());
        }
    }

    public void publishFleetLocation(Map<String, Object> payload) {
        try {
            messagingTemplate.convertAndSend("/topic/manager/fleet", payload);
        } catch (Exception ex) {
            log.debug("WebSocket fleet publish skipped: {}", ex.getMessage());
        }
    }

    public void publishManagerAlert(Map<String, Object> payload) {
        try {
            messagingTemplate.convertAndSend("/topic/manager/alerts", payload);
        } catch (Exception ex) {
            log.debug("WebSocket manager alert publish skipped: {}", ex.getMessage());
        }
    }

    public void publishUserNotification(Long userId, Map<String, Object> payload) {
        try {
            messagingTemplate.convertAndSendToUser(String.valueOf(userId), "/queue/notifications", payload);
            messagingTemplate.convertAndSend("/topic/notifications/" + userId, payload);
        } catch (Exception ex) {
            log.debug("WebSocket user notification publish skipped: {}", ex.getMessage());
        }
    }
}


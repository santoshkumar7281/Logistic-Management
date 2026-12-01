package com.logitrack.service;

import com.logitrack.entity.Notification;
import com.logitrack.entity.User;
import com.logitrack.entity.enums.NotificationType;
import com.logitrack.entity.enums.Role;
import com.logitrack.exception.ForbiddenOperationException;
import com.logitrack.exception.ResourceNotFoundException;
import com.logitrack.repository.NotificationRepository;
import com.logitrack.repository.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;
    private final RealtimeEventPublisher realtimePublisher;

    public NotificationService(
            NotificationRepository notificationRepository,
            UserRepository userRepository,
            RealtimeEventPublisher realtimePublisher
    ) {
        this.notificationRepository = notificationRepository;
        this.userRepository = userRepository;
        this.realtimePublisher = realtimePublisher;
    }

    @Transactional
    public Notification notifyUser(User user, String title, String message, NotificationType type, String referenceId) {
        Notification notification = new Notification();
        notification.setUser(user);
        notification.setTitle(title);
        notification.setMessage(message);
        notification.setNotificationType(type);
        notification.setReferenceId(referenceId);
        notification.setIsRead(false);
        Notification saved = notificationRepository.save(notification);

        Map<String, Object> wsPayload = new HashMap<>();
        wsPayload.put("notificationId", saved.getNotificationId());
        wsPayload.put("title", saved.getTitle());
        wsPayload.put("message", saved.getMessage());
        wsPayload.put("type", saved.getNotificationType().name());
        wsPayload.put("referenceId", saved.getReferenceId());
        wsPayload.put("createdAt", saved.getCreatedAt().toString());
        realtimePublisher.publishUserNotification(user.getUserId(), wsPayload);
        return saved;
    }

    @Transactional
    public void notifyAllByRole(Role role, String title, String message, NotificationType type, String referenceId) {
        List<User> recipients = userRepository.findByRoleAndDeletedAtIsNullOrderByCreatedAtDesc(role);
        for (User u : recipients) {
            if (Boolean.TRUE.equals(u.getIsActive())) {
                notifyUser(u, title, message, type, referenceId);
            }
        }
    }

    @Transactional(readOnly = true)
    public Page<Notification> getUserNotifications(Long userId, Pageable pageable) {
        return notificationRepository.findByUser_UserIdOrderByCreatedAtDesc(userId, pageable);
    }

    @Transactional(readOnly = true)
    public long getUnreadCount(Long userId) {
        return notificationRepository.countByUser_UserIdAndIsReadFalse(userId);
    }

    @Transactional
    public void markAsRead(Long notificationId, Long userId) {
        Notification notification = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found."));
        if (!notification.getUser().getUserId().equals(userId)) {
            throw new ForbiddenOperationException("Cannot modify another user's notification.");
        }
        notification.setIsRead(true);
        notificationRepository.save(notification);
    }

    @Transactional
    public int markAllAsRead(Long userId) {
        return notificationRepository.markAllReadForUser(userId);
    }
}


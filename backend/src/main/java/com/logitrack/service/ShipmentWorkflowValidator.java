package com.logitrack.service;

import com.logitrack.entity.enums.Role;
import com.logitrack.entity.enums.ShipmentStatus;
import com.logitrack.exception.ConflictException;
import com.logitrack.exception.ForbiddenOperationException;
import org.springframework.stereotype.Component;

import java.util.EnumMap;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

@Component
public class ShipmentWorkflowValidator {

    private final Map<ShipmentStatus, Set<ShipmentStatus>> allowedTransitions = new EnumMap<>(ShipmentStatus.class);

    public ShipmentWorkflowValidator() {
        allowedTransitions.put(ShipmentStatus.CREATED, EnumSet.of(
                ShipmentStatus.PENDING, ShipmentStatus.CANCELLED
        ));
        allowedTransitions.put(ShipmentStatus.PENDING, EnumSet.of(
                ShipmentStatus.VERIFIED, ShipmentStatus.CANCELLED
        ));
        allowedTransitions.put(ShipmentStatus.VERIFIED, EnumSet.of(
                ShipmentStatus.DRIVER_ASSIGNED, ShipmentStatus.CANCELLED
        ));
        allowedTransitions.put(ShipmentStatus.DRIVER_ASSIGNED, EnumSet.of(
                ShipmentStatus.VERIFIED, ShipmentStatus.PICKED_UP, ShipmentStatus.CANCELLED
        ));
        allowedTransitions.put(ShipmentStatus.PICKED_UP, EnumSet.of(
                ShipmentStatus.IN_TRANSIT
        ));
        allowedTransitions.put(ShipmentStatus.IN_TRANSIT, EnumSet.of(
                ShipmentStatus.OUT_FOR_DELIVERY
        ));
        allowedTransitions.put(ShipmentStatus.OUT_FOR_DELIVERY, EnumSet.of(
                ShipmentStatus.DELIVERED, ShipmentStatus.DELIVERY_FAILED
        ));
        allowedTransitions.put(ShipmentStatus.DELIVERY_FAILED, EnumSet.of(
                ShipmentStatus.OUT_FOR_DELIVERY, ShipmentStatus.RETURN_REQUESTED, ShipmentStatus.CANCELLED
        ));
        allowedTransitions.put(ShipmentStatus.DELIVERED, EnumSet.of(
                ShipmentStatus.RETURN_REQUESTED
        ));
        allowedTransitions.put(ShipmentStatus.RETURN_REQUESTED, EnumSet.of(
                ShipmentStatus.RETURNED
        ));
        allowedTransitions.put(ShipmentStatus.CANCELLED, EnumSet.noneOf(ShipmentStatus.class));
        allowedTransitions.put(ShipmentStatus.RETURNED, EnumSet.noneOf(ShipmentStatus.class));
    }

    public void validateTransition(ShipmentStatus current, ShipmentStatus target, Role actorRole) {
        if (current == target) {
            throw new ConflictException("Shipment is already in status " + current);
        }

        Set<ShipmentStatus> validNext = allowedTransitions.getOrDefault(current, EnumSet.noneOf(ShipmentStatus.class));
        if (!validNext.contains(target)) {
            throw new ConflictException(String.format(
                    "Invalid shipment status transition from %s to %s.", current, target
            ));
        }

        // Enforce strict role permissions per target transition
        switch (target) {
            case PENDING -> {
                if (actorRole == Role.DRIVER) {
                    throw new ForbiddenOperationException("Drivers cannot transition shipments to PENDING.");
                }
            }
            case VERIFIED, DRIVER_ASSIGNED -> {
                if (actorRole != Role.MANAGER && actorRole != Role.ADMIN &&
                        !(current == ShipmentStatus.DRIVER_ASSIGNED && target == ShipmentStatus.VERIFIED && actorRole == Role.DRIVER)) {
                    throw new ForbiddenOperationException("Only Managers or Admins can verify or assign shipments.");
                }
            }
            case PICKED_UP, IN_TRANSIT, DELIVERED, DELIVERY_FAILED -> {
                if (actorRole != Role.DRIVER && actorRole != Role.ADMIN) {
                    throw new ForbiddenOperationException("Only the assigned Driver (or Admin) can update transit/delivery status to " + target);
                }
            }
            case OUT_FOR_DELIVERY -> {
                if (actorRole != Role.DRIVER && actorRole != Role.MANAGER && actorRole != Role.ADMIN) {
                    throw new ForbiddenOperationException("Customers cannot mark shipments OUT_FOR_DELIVERY.");
                }
            }
            case CANCELLED -> {
                if (actorRole == Role.DRIVER) {
                    throw new ForbiddenOperationException("Drivers cannot cancel shipments; use assignment rejection or failure logging.");
                }
                if (actorRole == Role.CUSTOMER &&
                        current != ShipmentStatus.CREATED &&
                        current != ShipmentStatus.PENDING &&
                        current != ShipmentStatus.VERIFIED) {
                    throw new ConflictException("Direct cancellation is unavailable once a driver is assigned; submit a cancellation request instead.");
                }
            }
            case RETURN_REQUESTED -> {
                if (actorRole == Role.DRIVER) {
                    throw new ForbiddenOperationException("Drivers cannot initiate return requests.");
                }
            }
            case RETURNED -> {
                if (actorRole == Role.CUSTOMER) {
                    throw new ForbiddenOperationException("Customers cannot mark shipments as RETURNED.");
                }
            }
            default -> {}
        }
    }

    public boolean isTransitionAllowed(ShipmentStatus current, ShipmentStatus target) {
        return allowedTransitions.getOrDefault(current, Set.of()).contains(target);
    }
}


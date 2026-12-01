package com.logitrack.exception;

import org.springframework.http.HttpStatus;

public class EmailDeliveryException extends ApiException {

    public EmailDeliveryException(String message) {
        super(HttpStatus.BAD_GATEWAY, "EMAIL_DELIVERY_FAILED", message);
    }

    public EmailDeliveryException(HttpStatus status, String errorCode, String message) {
        super(status, errorCode, message);
    }
}

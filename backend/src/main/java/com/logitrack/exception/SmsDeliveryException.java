package com.logitrack.exception;

import org.springframework.http.HttpStatus;

public class SmsDeliveryException extends ApiException {

    public SmsDeliveryException(String message) {
        super(HttpStatus.BAD_GATEWAY, "SMS_DELIVERY_FAILED", message);
    }

    public SmsDeliveryException(HttpStatus status, String errorCode, String message) {
        super(status, errorCode, message);
    }
}

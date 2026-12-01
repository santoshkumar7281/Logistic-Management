package com.logitrack;

import jakarta.annotation.PostConstruct;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

import java.util.TimeZone;

@SpringBootApplication
@EnableAsync
@EnableScheduling
public class LogiTrackApplication {

    public static void main(String[] args) {
        System.setProperty("java.net.preferIPv4Stack", "true");
        System.setProperty("java.net.preferIPv4Addresses", "true");
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        SpringApplication.run(LogiTrackApplication.class, args);
    }

    @PostConstruct
    public void enforceUtcTimeZone() {
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
    }
}


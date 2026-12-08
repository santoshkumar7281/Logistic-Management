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
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        boolean isCloud = configureCloudRuntimeDefaults();
        if (!isCloud) {
            System.setProperty("java.net.preferIPv4Stack", "true");
            System.setProperty("java.net.preferIPv4Addresses", "true");
        }
        SpringApplication.run(LogiTrackApplication.class, args);
    }

    private static boolean configureCloudRuntimeDefaults() {
        boolean isVercel = "1".equals(System.getenv("VERCEL")) || System.getenv("VERCEL_ENV") != null;
        boolean isRender = "true".equalsIgnoreCase(System.getenv("RENDER")) || System.getenv("RENDER_SERVICE_ID") != null;
        if (!isVercel && !isRender) {
            return false;
        }

        // Vercel Container Runtime routes to port 80 by default when PORT is unset
        String portEnv = System.getenv("PORT");
        if (isVercel && (portEnv == null || portEnv.isBlank()) && System.getProperty("server.port") == null) {
            System.setProperty("server.port", "80");
        }

        // Cloud containers have no local MySQL on localhost:3306; fall back cleanly to h2demo
        // whenever no remote DB_HOST is configured.
        String dbHost = System.getenv("DB_HOST");
        boolean noRemoteDb = dbHost == null || dbHost.isBlank()
                || "localhost".equalsIgnoreCase(dbHost.trim())
                || "127.0.0.1".equals(dbHost.trim());
        if (noRemoteDb && System.getProperty("spring.profiles.active") == null) {
            System.setProperty("spring.profiles.active", "h2demo");
        }

        // Ensure uploads land in a writable ephemeral directory on cloud containers
        String uploadDir = System.getenv("FILE_UPLOAD_DIR");
        if ((uploadDir == null || uploadDir.isBlank() || uploadDir.startsWith("./"))
                && System.getProperty("app.upload.dir") == null) {
            System.setProperty("app.upload.dir", "/tmp/uploads");
        }
        return true;
    }

    @PostConstruct
    public void enforceUtcTimeZone() {
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
    }
}


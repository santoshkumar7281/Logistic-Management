package com.logitrack.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private record WindowCounter(long windowStartEpochSec, AtomicInteger count) {}

    private final Map<String, WindowCounter> counters = new ConcurrentHashMap<>();
    private final ObjectMapper objectMapper;
    private final int otpMaxPerMinute;
    private final int loginMaxPerMinute;

    public RateLimitFilter(
            ObjectMapper objectMapper,
            @Value("${app.ratelimit.otp-per-minute:15}") int otpMaxPerMinute,
            @Value("${app.ratelimit.login-per-minute:25}") int loginMaxPerMinute
    ) {
        this.objectMapper = objectMapper;
        this.otpMaxPerMinute = otpMaxPerMinute;
        this.loginMaxPerMinute = loginMaxPerMinute;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String uri = request.getRequestURI();
        int maxRequestsPerMinute = resolveLimitForPath(uri);

        if (maxRequestsPerMinute > 0) {
            String clientIp = extractClientIp(request);
            String bucketKey = clientIp + ":" + resolveBucketCategory(uri);
            long currentWindow = Instant.now().getEpochSecond() / 60;

            WindowCounter counter = counters.compute(bucketKey, (k, existing) -> {
                if (existing == null || existing.windowStartEpochSec() != currentWindow) {
                    return new WindowCounter(currentWindow, new AtomicInteger(1));
                }
                existing.count().incrementAndGet();
                return existing;
            });

            if (counter.count().get() > maxRequestsPerMinute) {
                response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                response.setHeader("Retry-After", "60");
                objectMapper.writeValue(response.getWriter(), Map.of(
                        "timestamp", Instant.now().toString(),
                        "status", 429,
                        "errorCode", "RATE_LIMIT_EXCEEDED",
                        "message", "Too many requests. Please retry after 60 seconds.",
                        "path", uri
                ));
                return;
            }
        }

        filterChain.doFilter(request, response);
    }

    private int resolveLimitForPath(String uri) {
        if (uri.startsWith("/api/auth/forgot-password")
                || uri.startsWith("/api/auth/reset-password")
                || uri.startsWith("/api/auth/email-otp/")
                || uri.startsWith("/api/auth/otp/")) {
            return otpMaxPerMinute;
        }
        if (uri.startsWith("/api/auth/login")) {
            return loginMaxPerMinute;
        }
        if (uri.startsWith("/api/tracking/")) {
            return 90;
        }
        return -1;
    }

    private String resolveBucketCategory(String uri) {
        if (uri.startsWith("/api/auth/forgot-password")
                || uri.startsWith("/api/auth/reset-password")
                || uri.startsWith("/api/auth/email-otp/")
                || uri.startsWith("/api/auth/otp/")) {
            return "OTP_SENSITIVE";
        }
        if (uri.startsWith("/api/auth/login")) {
            return "AUTH_LOGIN";
        }
        return "PUBLIC_TRACKING";
    }

    private String extractClientIp(HttpServletRequest request) {
        String xff = request.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            return xff.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }
}


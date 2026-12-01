package com.logitrack.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Date;
import java.util.HexFormat;

@Component
public class JwtTokenProvider {

    private final SecretKey secretKey;
    private final long accessExpirationMs;
    private final long refreshExpirationMs;
    private final SecureRandom secureRandom = new SecureRandom();

    public JwtTokenProvider(
            @Value("${app.jwt.secret}") String secret,
            @Value("${app.jwt.access-expiration-ms}") long accessExpirationMs,
            @Value("${app.jwt.refresh-expiration-ms}") long refreshExpirationMs
    ) {
        byte[] keyBytes;
        try {
            keyBytes = Decoders.BASE64.decode(secret);
        } catch (IllegalArgumentException ex) {
            keyBytes = secret.getBytes(StandardCharsets.UTF_8);
        }
        if (keyBytes.length < 32) {
            byte[] padded = new byte[32];
            System.arraycopy(keyBytes, 0, padded, 0, keyBytes.length);
            keyBytes = padded;
        }
        this.secretKey = Keys.hmacShaKeyFor(keyBytes);
        this.accessExpirationMs = accessExpirationMs;
        this.refreshExpirationMs = refreshExpirationMs;
    }

    public String generateAccessToken(UserPrincipal principal) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + accessExpirationMs);

        return Jwts.builder()
                .subject(String.valueOf(principal.getUserId()))
                .claim("type", "ACCESS")
                .claim("email", principal.getEmail())
                .claim("name", principal.getFullName())
                .claim("role", principal.getRole().name())
                .issuedAt(now)
                .expiration(expiry)
                .signWith(secretKey)
                .compact();
    }

    public String generatePhoneVerificationProof(String e164Phone) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + 15 * 60 * 1000L); // 15 minutes to complete registration
        return Jwts.builder()
                .subject("PHONE_VERIFY:" + e164Phone)
                .claim("type", "PHONE_VERIFICATION")
                .claim("phone", e164Phone)
                .issuedAt(now)
                .expiration(expiry)
                .signWith(secretKey)
                .compact();
    }

    public boolean validatePhoneVerificationProof(String proofToken, String expectedE164Phone) {
        try {
            Claims claims = parseClaims(proofToken);
            return "PHONE_VERIFICATION".equals(claims.get("type", String.class))
                    && expectedE164Phone.equals(claims.get("phone", String.class));
        } catch (JwtException | IllegalArgumentException ex) {
            return false;
        }
    }

    public String generateEmailVerificationProof(String normalizedEmail) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + 15 * 60 * 1000L);
        return Jwts.builder()
                .subject("EMAIL_VERIFY:" + normalizedEmail)
                .claim("type", "EMAIL_VERIFICATION")
                .claim("email", normalizedEmail)
                .issuedAt(now)
                .expiration(expiry)
                .signWith(secretKey)
                .compact();
    }

    public boolean validateEmailVerificationProof(String proofToken, String expectedEmail) {
        try {
            Claims claims = parseClaims(proofToken);
            return "EMAIL_VERIFICATION".equals(claims.get("type", String.class))
                    && expectedEmail.equalsIgnoreCase(claims.get("email", String.class));
        } catch (JwtException | IllegalArgumentException ex) {
            return false;
        }
    }

    public String generateOpaqueRefreshToken() {
        byte[] bytes = new byte[48];
        secureRandom.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public String sha256Hex(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashed = digest.digest(rawToken.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hashed);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    public Long extractUserId(String token) {
        Claims claims = parseClaims(token);
        return Long.parseLong(claims.getSubject());
    }

    public boolean validateToken(String token) {
        try {
            parseClaims(token);
            return true;
        } catch (JwtException | IllegalArgumentException ex) {
            return false;
        }
    }

    private Claims parseClaims(String token) {
        return Jwts.parser()
                .verifyWith(secretKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    public long getAccessExpirationMs() {
        return accessExpirationMs;
    }

    public long getRefreshExpirationMs() {
        return refreshExpirationMs;
    }
}


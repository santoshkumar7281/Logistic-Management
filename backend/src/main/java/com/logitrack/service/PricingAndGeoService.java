package com.logitrack.service;

import com.logitrack.entity.SystemSetting;
import com.logitrack.entity.enums.PackageCategory;
import com.logitrack.entity.enums.ShipmentPriority;
import com.logitrack.repository.ShipmentRepository;
import com.logitrack.repository.SystemSettingRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.SecureRandom;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class PricingAndGeoService {

    private static final double EARTH_RADIUS_KM = 6371.0;
    private static final double URBAN_ROAD_FACTOR = 1.28;

    private final SystemSettingRepository settingRepository;
    private final ShipmentRepository shipmentRepository;
    private final SecureRandom random = new SecureRandom();

    public record QuoteCalculation(
            BigDecimal distanceKm,
            BigDecimal volumetricWeightKg,
            BigDecimal chargeableWeightKg,
            BigDecimal baseFee,
            BigDecimal distanceCharge,
            BigDecimal weightCharge,
            BigDecimal categorySurcharge,
            BigDecimal priorityMultiplier,
            BigDecimal totalCost,
            String currency
    ) {}

    public PricingAndGeoService(SystemSettingRepository settingRepository, ShipmentRepository shipmentRepository) {
        this.settingRepository = settingRepository;
        this.shipmentRepository = shipmentRepository;
    }

    public BigDecimal calculateRoadDistanceKm(
            BigDecimal lat1, BigDecimal lon1,
            BigDecimal lat2, BigDecimal lon2
    ) {
        double dLat = Math.toRadians(lat2.doubleValue() - lat1.doubleValue());
        double dLon = Math.toRadians(lon2.doubleValue() - lon1.doubleValue());
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1.doubleValue()))
                * Math.cos(Math.toRadians(lat2.doubleValue()))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        double haversineKm = EARTH_RADIUS_KM * c;
        double roadKm = Math.max(1.5, haversineKm * URBAN_ROAD_FACTOR);
        return BigDecimal.valueOf(roadKm).setScale(2, RoundingMode.HALF_UP);
    }

    @Transactional(readOnly = true)
    public QuoteCalculation calculateQuote(
            BigDecimal distanceKm,
            BigDecimal weightKg,
            BigDecimal lengthCm,
            BigDecimal widthCm,
            BigDecimal heightCm,
            PackageCategory category,
            ShipmentPriority priority
    ) {
        Map<String, String> cfg = settingRepository.findAll().stream()
                .collect(Collectors.toMap(SystemSetting::getSettingKey, SystemSetting::getSettingValue, (a, b) -> a));

        BigDecimal baseFee = parseDecimal(cfg.get("BASE_SHIPPING_FEE"), "60.00");
        BigDecimal ratePerKm = parseDecimal(cfg.get("RATE_PER_KM"), "8.50");
        BigDecimal ratePerKg = parseDecimal(cfg.get("RATE_PER_KG"), "18.00");
        BigDecimal divisor = parseDecimal(cfg.get("VOLUMETRIC_DIVISOR"), "5000");
        String currency = cfg.getOrDefault("CURRENCY_CODE", "INR");

        BigDecimal volumetric = lengthCm.multiply(widthCm).multiply(heightCm)
                .divide(divisor, 2, RoundingMode.HALF_UP);
        BigDecimal chargeableWeight = weightKg.max(volumetric).setScale(2, RoundingMode.HALF_UP);

        BigDecimal distanceCharge = distanceKm.multiply(ratePerKm).setScale(2, RoundingMode.HALF_UP);
        BigDecimal weightCharge = chargeableWeight.multiply(ratePerKg).setScale(2, RoundingMode.HALF_UP);
        BigDecimal categorySurcharge = resolveCategorySurcharge(category);
        BigDecimal multiplier = switch (priority) {
            case STANDARD -> parseDecimal(cfg.get("MULTIPLIER_STANDARD"), "1.00");
            case EXPRESS -> parseDecimal(cfg.get("MULTIPLIER_EXPRESS"), "1.40");
            case SAME_DAY -> parseDecimal(cfg.get("MULTIPLIER_SAME_DAY"), "1.85");
        };

        BigDecimal subtotal = baseFee.add(distanceCharge).add(weightCharge).add(categorySurcharge);
        BigDecimal total = subtotal.multiply(multiplier).setScale(2, RoundingMode.HALF_UP);

        return new QuoteCalculation(
                distanceKm,
                volumetric,
                chargeableWeight,
                baseFee,
                distanceCharge,
                weightCharge,
                categorySurcharge,
                multiplier,
                total,
                currency
        );
    }

    @Transactional(readOnly = true)
    public String generateUniqueTrackingNumber() {
        for (int i = 0; i < 20; i++) {
            int num = 100_400 + random.nextInt(899_599);
            String candidate = "LT" + num;
            if (!shipmentRepository.existsByTrackingNumberIgnoreCase(candidate)) {
                return candidate;
            }
        }
        return "LT" + System.currentTimeMillis();
    }

    private BigDecimal resolveCategorySurcharge(PackageCategory category) {
        if (category == null) {
            return new BigDecimal("25.00");
        }
        return switch (category) {
            case DOCUMENTS -> BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            case GENERAL -> new BigDecimal("25.00");
            case ELECTRONICS -> new BigDecimal("75.00");
            case FRAGILE -> new BigDecimal("100.00");
            case PERISHABLE -> new BigDecimal("120.00");
            case HEAVY_FREIGHT -> new BigDecimal("250.00");
        };
    }

    private BigDecimal parseDecimal(String raw, String fallback) {
        try {
            return raw != null ? new BigDecimal(raw.trim()) : new BigDecimal(fallback);
        } catch (NumberFormatException ex) {
            return new BigDecimal(fallback);
        }
    }
}


package com.logitrack.config;

import com.logitrack.entity.*;
import com.logitrack.entity.enums.*;
import com.logitrack.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * Seeds realistic 4-role development sample data when running in zero-config
 * `h2demo` preview mode (production uses MySQL + Flyway `db/migration` only).
 */
@Configuration
@Profile("h2demo")
public class H2DemoDataInitializer {

    private static final Logger log = LoggerFactory.getLogger(H2DemoDataInitializer.class);

    @Bean
    public CommandLineRunner initDemoDataset(
            UserRepository userRepo,
            VehicleRepository vehicleRepo,
            DriverProfileRepository driverProfileRepo,
            ServiceAreaRepository areaRepo,
            AddressRepository addressRepo,
            ShipmentRepository shipmentRepo,
            DriverAssignmentRepository assignRepo,
            ShipmentStatusHistoryRepository histRepo,
            DeliveryPredictionRepository predRepo,
            DispatchRecommendationRepository recRepo,
            DriverLocationRepository locRepo,
            DeliveryProofRepository proofRepo,
            PaymentRepository paymentRepo,
            ComplaintRepository complaintRepo,
            ReviewRepository reviewRepo,
            NotificationRepository notifRepo,
            SystemSettingRepository settingRepo,
            VerificationTokenRepository tokenRepo,
            AuditLogServiceInitializerHelper auditHelper,
            PasswordEncoder encoder,
            TransactionTemplate txTemplate
    ) {
        return args -> {
            if (userRepo.count() > 0) return;
            txTemplate.executeWithoutResult(status -> {

            saveSetting(settingRepo, "BASE_SHIPPING_FEE", "60.00", "PRICING", "Base flat fee in INR");
            saveSetting(settingRepo, "RATE_PER_KM", "8.50", "PRICING", "Per-kilometer rate in INR");
            saveSetting(settingRepo, "RATE_PER_KG", "18.00", "PRICING", "Per-kilogram rate in INR");
            saveSetting(settingRepo, "VOLUMETRIC_DIVISOR", "5000", "PRICING", "Volumetric divisor cm3/kg");
            saveSetting(settingRepo, "MULTIPLIER_STANDARD", "1.00", "PRICING", "Standard tier multiplier");
            saveSetting(settingRepo, "MULTIPLIER_EXPRESS", "1.40", "PRICING", "Express tier multiplier");
            saveSetting(settingRepo, "MULTIPLIER_SAME_DAY", "1.85", "PRICING", "Same-day tier multiplier");
            saveSetting(settingRepo, "CURRENCY_CODE", "INR", "GENERAL", "Currency code");

            // Pre-computed BCrypt(12) hashes (matching V3__seed_sample_data.sql) cut ~8-10s off cloud cold starts
            final String adminHash = "$2a$12$QFk1DIShk3cItAidZMwd7uut8RHt0nFGgzQ0r9nLJ9.isVv0Soe1i";
            final String managerHash = "$2a$12$VYUKB1dcNAB2eQYThxq/9uVChTkvt7nnzB2FMZhrp/yCvLF1b5Noe";
            final String driverHash = "$2a$12$MzA0xPGZC51xo/uNgKNdiemYPuvHWVdqj.q5/f.7I/M3m.OP.reDi";
            final String customerHash = "$2a$12$4Np/8cNTSz2eeg7DkFvUMuxIBWt07AUuU.fUtHt2n2hQfU/Chww5G";

            User admin = createUser(userRepo, "Rajesh Verma", "admin@logitrack.com", "+91-9810010001", adminHash, Role.ADMIN);
            User mgr = createUser(userRepo, "Vikram Malhotra", "manager@logitrack.com", "+91-9810020001", managerHash, Role.MANAGER);
            User drv1 = createUser(userRepo, "David Kumar", "david.driver@logitrack.com", "+91-9810030001", driverHash, Role.DRIVER);
            User drv2 = createUser(userRepo, "Arjun Singh", "arjun.driver@logitrack.com", "+91-9810030002", driverHash, Role.DRIVER);
            User drv3 = createUser(userRepo, "Mohammed Irfan", "irfan.driver@logitrack.com", "+91-9810030003", driverHash, Role.DRIVER);
            User cust1 = createUser(userRepo, "Priya Sharma", "priya.sharma@example.com", "+91-9820040001", customerHash, Role.CUSTOMER);
            User cust2 = createUser(userRepo, "Amitabh Gupta", "amit.gupta@example.com", "+91-9820040002", customerHash, Role.CUSTOMER);
            User cust3 = createUser(userRepo, "Sneha Iyer", "sneha.iyer@example.com", "+91-9820040003", customerHash, Role.CUSTOMER);

            Vehicle v1 = createVehicle(vehicleRepo, "UP16AB4821", VehicleType.VAN, "850.00", "Maruti Suzuki Eeco Cargo", VehicleStatus.IN_USE);
            Vehicle v2 = createVehicle(vehicleRepo, "DL01CA9034", VehicleType.BIKE, "35.00", "Bajaj Pulsar 150 Courier", VehicleStatus.AVAILABLE);
            Vehicle v3 = createVehicle(vehicleRepo, "HR26DK7712", VehicleType.MINI_TRUCK, "1500.00", "Tata Ace Gold", VehicleStatus.IN_USE);

            createDriverProfile(driverProfileRepo, drv1, v1, "DL-UP16-2019004821", true, DriverAvailability.BUSY, "4.85", 42, "28.5965400", "77.3452100");
            createDriverProfile(driverProfileRepo, drv2, v2, "DL-DL01-2020009034", true, DriverAvailability.AVAILABLE, "4.72", 31, "28.5841200", "77.3124500");
            createDriverProfile(driverProfileRepo, drv3, v3, "DL-HR26-2018007712", true, DriverAvailability.BUSY, "4.90", 58, "28.4949760", "77.0895420");

            for (String[] z : List.of(
                    new String[]{"Sector 18 Hub", "Noida", "Uttar Pradesh", "201301"},
                    new String[]{"Sector 62 Logistics Park", "Noida", "Uttar Pradesh", "201309"},
                    new String[]{"Connaught Place", "New Delhi", "Delhi", "110001"},
                    new String[]{"Okhla Hub", "New Delhi", "Delhi", "110019"},
                    new String[]{"DLF Cyber City", "Gurugram", "Haryana", "122002"}
            )) {
                ServiceArea sa = new ServiceArea();
                sa.setAreaName(z[0]);
                sa.setCity(z[1]);
                sa.setState(z[2]);
                sa.setPostalCode(z[3]);
                sa.setIsActive(true);
                areaRepo.save(sa);
            }

            Address hubNoida = createAddress(addressRepo, mgr, "ABC Warehouse Noida", "ABC Warehouse, Sector 62", "Noida", "Uttar Pradesh", "201309", "28.6279810", "77.3648560", AddressType.WAREHOUSE, true);
            Address priyaHome = createAddress(addressRepo, cust1, "Priya Home", "H-28, Pocket A, Sector 18", "Noida", "Uttar Pradesh", "201301", "28.5707840", "77.3260750", AddressType.HOME, true);
            Address amitOffice = createAddress(addressRepo, cust2, "Amit CP Office", "M-44, Connaught Place", "New Delhi", "Delhi", "110001", "28.6314510", "77.2166670", AddressType.WORK, true);
            Address snehaCyber = createAddress(addressRepo, cust3, "Sneha CyberHub", "Building 10B, DLF Cyber City", "Gurugram", "Haryana", "122002", "28.4949760", "77.0895420", AddressType.WORK, true);

            // Seed Delivered, In-Transit (LT100312), Out-for-Delivery (LT100315 with OTP 482910), Verified, and Pending shipments
            Shipment s1 = seedShipment(shipmentRepo, histRepo, paymentRepo, predRepo, "LT100245", cust1, hubNoida, priyaHome, "Priya Sharma", "+91-9820040001", "Dell Latitude 5440 Laptop", PackageCategory.ELECTRONICS, "4.50", "9.80", ShipmentPriority.EXPRESS, "418.50", ShipmentStatus.DELIVERED, mgr, 25);
            Shipment s2 = seedShipment(shipmentRepo, histRepo, paymentRepo, predRepo, "LT100298", cust1, hubNoida, amitOffice, "Amitabh Gupta", "+91-9820040002", "Corporate Annual Filing Binders", PackageCategory.DOCUMENTS, "3.00", "16.50", ShipmentPriority.STANDARD, "254.25", ShipmentStatus.DELIVERED, mgr, 10);
            Shipment s3 = seedShipment(shipmentRepo, histRepo, paymentRepo, predRepo, "LT100312", cust1, hubNoida, priyaHome, "Priya Sharma", "+91-9820040001", "Apple MacBook Pro 16 & Hub", PackageCategory.ELECTRONICS, "5.20", "12.40", ShipmentPriority.SAME_DAY, "618.20", ShipmentStatus.IN_TRANSIT, mgr, 0);
            Shipment s4 = seedShipment(shipmentRepo, histRepo, paymentRepo, predRepo, "LT100315", cust3, hubNoida, snehaCyber, "Sneha Iyer", "+91-9820040003", "Medical Calibration Kit", PackageCategory.FRAGILE, "6.00", "24.30", ShipmentPriority.SAME_DAY, "830.75", ShipmentStatus.OUT_FOR_DELIVERY, mgr, 0);
            Shipment s5 = seedShipment(shipmentRepo, histRepo, paymentRepo, predRepo, "LT100321", cust1, priyaHome, snehaCyber, "Sneha Iyer", "+919820040003", "Prototype PCB Hardware Boards", PackageCategory.ELECTRONICS, "3.40", "25.40", ShipmentPriority.SAME_DAY, "762.40", ShipmentStatus.VERIFIED, mgr, 0);
            seedShipment(shipmentRepo, histRepo, paymentRepo, predRepo, "LT100323", cust2, amitOffice, priyaHome, "Priya Sharma", "+919820040001", "Enterprise Router Appliance", PackageCategory.ELECTRONICS, "7.20", "18.10", ShipmentPriority.EXPRESS, "540.00", ShipmentStatus.PENDING, mgr, 0);
            seedUnpaidOnlineShipment(shipmentRepo, histRepo, paymentRepo, predRepo, "LT100325", cust1, priyaHome, amitOffice, "Amitabh Gupta", "+919820040002", "Smart Sensor Evaluation Kit", PackageCategory.ELECTRONICS, "2.40", "14.20", ShipmentPriority.EXPRESS, "345.00", mgr);

            linkAssignment(assignRepo, s1, drv1, v1, mgr, AssignmentStatus.COMPLETED);
            linkAssignment(assignRepo, s2, drv2, v2, mgr, AssignmentStatus.COMPLETED);
            linkAssignment(assignRepo, s3, drv1, v1, mgr, AssignmentStatus.IN_PROGRESS);
            linkAssignment(assignRepo, s4, drv3, v3, mgr, AssignmentStatus.IN_PROGRESS);

            DriverLocation dl1 = new DriverLocation();
            dl1.setDriver(drv1);
            dl1.setLatitude(new BigDecimal("28.5965400"));
            dl1.setLongitude(new BigDecimal("77.3452100"));
            dl1.setSpeedKmh(new BigDecimal("29.50"));
            dl1.setHeading(new BigDecimal("190.00"));
            dl1.setTelemetrySource(TelemetrySource.SIMULATED_GPS);
            locRepo.save(dl1);

            DriverLocation dl2 = new DriverLocation();
            dl2.setDriver(drv3);
            dl2.setLatitude(new BigDecimal("28.5450000"));
            dl2.setLongitude(new BigDecimal("77.2100000"));
            dl2.setSpeedKmh(new BigDecimal("12.40"));
            dl2.setHeading(new BigDecimal("215.00"));
            dl2.setTelemetrySource(TelemetrySource.SIMULATED_GPS);
            locRepo.save(dl2);

            DispatchRecommendation rec1 = new DispatchRecommendation();
            rec1.setShipment(s5);
            rec1.setActionType(RecommendationActionType.ASSIGN_DRIVER);
            rec1.setRecommendedDriver(drv2);
            rec1.setRecommendedVehicle(v2);
            rec1.setSuitabilityScore(new BigDecimal("92.40"));
            rec1.setEstimatedEtaMinutes(54);
            rec1.setRiskLevel(RiskLevel.HIGH);
            rec1.setRiskScore(new BigDecimal("0.7800"));
            rec1.setReason("Top AI match (92.4/100) for SAME_DAY shipment LT100321: Arjun Singh is AVAILABLE 1.6 km from pickup with 35 kg Courier Bike (0 active tasks, 4.72★).");
            recRepo.save(rec1);

            DispatchRecommendation rec2 = new DispatchRecommendation();
            rec2.setShipment(s4);
            rec2.setActionType(RecommendationActionType.OPTIMIZE_ROUTE);
            rec2.setRecommendedDriver(drv3);
            rec2.setRecommendedVehicle(v3);
            rec2.setSuitabilityScore(new BigDecimal("91.50"));
            rec2.setEstimatedEtaMinutes(38);
            rec2.setRiskLevel(RiskLevel.HIGH);
            rec2.setRiskScore(new BigDecimal("0.7800"));
            rec2.setReason("High delay risk (+19m) on LT100315: Recalculate optimized 2-Opt route for Mohammed Irfan (HR26DK7712) to trim remaining corridor travel time.");
            recRepo.save(rec2);

            DeliveryProof pod1 = new DeliveryProof();
            pod1.setShipment(s1);
            pod1.setDriver(drv1);
            pod1.setRecipientName("Priya Sharma");
            pod1.setOtpVerified(true);
            pod1.setDeliveryNotes("Handed directly to customer at doorstep");
            proofRepo.save(pod1);

            Review rev = new Review();
            rev.setShipment(s1);
            rev.setCustomer(cust1);
            rev.setDriver(drv1);
            rev.setRating(5);
            rev.setComments("Fast and polite delivery with OTP check!");
            reviewRepo.save(rev);

            VerificationToken delivOtp = new VerificationToken();
            delivOtp.setUser(cust3);
            delivOtp.setShipment(s4);
            delivOtp.setTokenHash(encoder.encode("482910"));
            delivOtp.setTokenType(TokenType.DELIVERY_OTP);
            delivOtp.setExpiresAt(Instant.now().plus(24, ChronoUnit.HOURS));
            tokenRepo.save(delivOtp);

            Complaint comp = new Complaint();
            comp.setShipment(s3);
            comp.setCustomer(cust1);
            comp.setComplaintType(ComplaintType.OTHER);
            comp.setDescription("Please call on arrival at Sector 18 gate.");
            comp.setComplaintStatus(ComplaintStatus.OPEN);
            complaintRepo.save(comp);

            Notification n1 = new Notification();
            n1.setUser(cust1);
            n1.setTitle("Shipment LT100312 In Transit");
            n1.setMessage("Driver David Kumar is en route to H-28, Sector 18, Noida.");
            n1.setNotificationType(NotificationType.SHIPMENT);
            n1.setReferenceId("LT100312");
            notifRepo.save(n1);

            });
            auditHelper.seedInitialLog(1L);
            log.info("[H2-DEMO] Seeded 4-role demo dataset (admin@logitrack.com, manager@logitrack.com, david.driver@logitrack.com, priya.sharma@example.com)");
        };
    }

    private void saveSetting(SystemSettingRepository repo, String key, String val, String cat, String desc) {
        SystemSetting s = new SystemSetting();
        s.setSettingKey(key);
        s.setSettingValue(val);
        s.setCategory(cat);
        s.setDescription(desc);
        repo.save(s);
    }

    private User createUser(UserRepository repo, String name, String email, String phone, String hash, Role role) {
        User u = new User();
        u.setFullName(name);
        u.setEmail(email);
        u.setEmailVerified(true);
        u.setPhone(phone);
        u.setPhoneVerified(true);
        u.setPasswordHash(hash);
        u.setRole(role);
        u.setIsActive(true);
        return repo.save(u);
    }

    private Vehicle createVehicle(VehicleRepository repo, String reg, VehicleType type, String cap, String model, VehicleStatus st) {
        Vehicle v = new Vehicle();
        v.setRegistrationNumber(reg);
        v.setVehicleType(type);
        v.setCapacity(new BigDecimal(cap));
        v.setModel(model);
        v.setVehicleStatus(st);
        return repo.save(v);
    }

    private void createDriverProfile(DriverProfileRepository repo, User u, Vehicle v, String lic, boolean online, DriverAvailability avail, String rating, int total, String lat, String lng) {
        DriverProfile dp = new DriverProfile();
        dp.setUser(u);
        dp.setCurrentVehicle(v);
        dp.setLicenseNumber(lic);
        dp.setLicenseExpiry(LocalDate.now().plusYears(5));
        dp.setIsOnline(online);
        dp.setAvailability(avail);
        dp.setVerificationStatus(VerificationStatus.VERIFIED);
        dp.setEmergencyContact("+91-9810099999");
        dp.setRating(new BigDecimal(rating));
        dp.setTotalDeliveries(total);
        dp.setCurrentLatitude(new BigDecimal(lat));
        dp.setCurrentLongitude(new BigDecimal(lng));
        dp.setLocationUpdatedAt(Instant.now());
        repo.save(dp);
    }

    private Address createAddress(AddressRepository repo, User u, String label, String line, String city, String state, String pin, String lat, String lng, AddressType type, boolean def) {
        Address a = new Address();
        a.setUser(u);
        a.setLabel(label);
        a.setAddressLine(line);
        a.setCity(city);
        a.setState(state);
        a.setPostalCode(pin);
        a.setCountry("India");
        a.setLatitude(new BigDecimal(lat));
        a.setLongitude(new BigDecimal(lng));
        a.setAddressType(type);
        a.setIsDefault(def);
        return repo.save(a);
    }

    private Shipment seedShipment(ShipmentRepository repo, ShipmentStatusHistoryRepository histRepo, PaymentRepository payRepo, DeliveryPredictionRepository predRepo, String trk, User cust, Address pick, Address drop, String recName, String recPhone, String desc, PackageCategory cat, String wt, String dist, ShipmentPriority prio, String cost, ShipmentStatus status, User mgr, int daysAgo) {
        Shipment s = new Shipment();
        s.setTrackingNumber(trk);
        s.setCustomer(cust);
        s.setPickupAddress(pick);
        s.setDeliveryAddress(drop);
        s.setRecipientName(recName);
        s.setRecipientPhone(recPhone);
        s.setPackageDescription(desc);
        s.setPackageCategory(cat);
        s.setWeight(new BigDecimal(wt));
        s.setLength(new BigDecimal("40"));
        s.setWidth(new BigDecimal("30"));
        s.setHeight(new BigDecimal("18"));
        s.setDistanceKm(new BigDecimal(dist));
        s.setPriority(prio);
        s.setShippingCost(new BigDecimal(cost));
        s.setPaymentStatus(ShipmentPaymentStatus.PAID);
        s.setShipmentStatus(status);
        s.setExpectedDeliveryDate(LocalDateTime.now().plusHours(4));
        if (daysAgo > 0) {
            s.setCreatedAt(Instant.now().minus(daysAgo, ChronoUnit.DAYS));
        }
        Shipment saved = repo.save(s);

        ShipmentStatusHistory h1 = new ShipmentStatusHistory();
        h1.setShipment(saved);
        h1.setUpdatedBy(cust);
        h1.setNewStatus("CREATED");
        h1.setRemarks("Shipment created by customer");
        histRepo.save(h1);

        ShipmentStatusHistory h2 = new ShipmentStatusHistory();
        h2.setShipment(saved);
        h2.setUpdatedBy(mgr);
        h2.setPreviousStatus("CREATED");
        h2.setNewStatus(status.name());
        h2.setRemarks("Current workflow state: " + status.name());
        histRepo.save(h2);

        Payment p = new Payment();
        p.setShipment(saved);
        p.setCustomer(cust);
        p.setAmount(new BigDecimal(cost));
        p.setPaymentMethod(PaymentMethod.UPI);
        p.setTransactionReference("TXN-" + trk);
        p.setPaymentStatus(TransactionStatus.COMPLETED);
        payRepo.save(p);

        DeliveryPrediction pred = new DeliveryPrediction();
        pred.setShipment(saved);
        pred.setPredictedDuration(46);
        pred.setPredictedArrival(LocalDateTime.now().plusMinutes(46));
        pred.setModelVersion("risk-gra-v1.0.0");
        if (prio == ShipmentPriority.SAME_DAY && new BigDecimal(dist).compareTo(new BigDecimal("20.0")) >= 0) {
            pred.setRiskScore(new BigDecimal("0.7800"));
            pred.setRiskLevel(RiskLevel.HIGH);
            pred.setPredictedDelayMinutes(19);
            pred.setRiskFactors("Strict SAME_DAY SLA priority; Long urban corridor (" + dist + " km); Tight delivery deadline");
            pred.setDelayFlagged(true);
        } else if (prio == ShipmentPriority.SAME_DAY || prio == ShipmentPriority.EXPRESS) {
            pred.setRiskScore(new BigDecimal("0.4400"));
            pred.setRiskLevel(RiskLevel.MEDIUM);
            pred.setPredictedDelayMinutes(6);
            pred.setRiskFactors("Moderate urban dispatch window; Express SLA schedule buffer");
            pred.setDelayFlagged(false);
        } else {
            pred.setRiskScore(new BigDecimal("0.1400"));
            pred.setRiskLevel(RiskLevel.LOW);
            pred.setPredictedDelayMinutes(0);
            pred.setRiskFactors("Adequate schedule buffer and normal dispatch window");
            pred.setDelayFlagged(false);
        }
        if (status == ShipmentStatus.DELIVERED) {
            pred.setActualDuration(48);
        }
        predRepo.save(pred);
        return saved;
    }

    private void seedUnpaidOnlineShipment(
            ShipmentRepository repo,
            ShipmentStatusHistoryRepository histRepo,
            PaymentRepository payRepo,
            DeliveryPredictionRepository predRepo,
            String trk,
            User cust,
            Address pick,
            Address drop,
            String recName,
            String recPhone,
            String desc,
            PackageCategory cat,
            String wt,
            String dist,
            ShipmentPriority prio,
            String cost,
            User mgr
    ) {
        Shipment s = new Shipment();
        s.setTrackingNumber(trk);
        s.setCustomer(cust);
        s.setPickupAddress(pick);
        s.setDeliveryAddress(drop);
        s.setRecipientName(recName);
        s.setRecipientPhone(recPhone);
        s.setPackageDescription(desc);
        s.setPackageCategory(cat);
        s.setWeight(new BigDecimal(wt));
        s.setLength(new BigDecimal("30"));
        s.setWidth(new BigDecimal("22"));
        s.setHeight(new BigDecimal("14"));
        s.setDistanceKm(new BigDecimal(dist));
        s.setPriority(prio);
        s.setShippingCost(new BigDecimal(cost));
        s.setPaymentStatus(ShipmentPaymentStatus.PENDING);
        s.setShipmentStatus(ShipmentStatus.CREATED);
        s.setExpectedDeliveryDate(LocalDateTime.now().plusHours(6));
        Shipment saved = repo.save(s);

        ShipmentStatusHistory h1 = new ShipmentStatusHistory();
        h1.setShipment(saved);
        h1.setUpdatedBy(cust);
        h1.setNewStatus("CREATED");
        h1.setRemarks("Shipment booked — awaiting Razorpay online checkout");
        histRepo.save(h1);

        Payment p = new Payment();
        p.setShipment(saved);
        p.setCustomer(cust);
        p.setAmount(new BigDecimal(cost));
        p.setCurrency("INR");
        p.setPaymentMethod(PaymentMethod.UPI);
        p.setTransactionReference("TXN-" + trk);
        p.setPaymentStatus(TransactionStatus.PENDING);
        payRepo.save(p);

        DeliveryPrediction pred = new DeliveryPrediction();
        pred.setShipment(saved);
        pred.setPredictedDuration(38);
        pred.setPredictedArrival(LocalDateTime.now().plusMinutes(38));
        pred.setModelVersion("risk-log-v1.0.0");
        pred.setRiskScore(new BigDecimal("0.2200"));
        pred.setRiskLevel(RiskLevel.LOW);
        pred.setPredictedDelayMinutes(0);
        pred.setRiskFactors("Adequate schedule buffer; Express urban route");
        pred.setDelayFlagged(false);
        predRepo.save(pred);
    }

    private void linkAssignment(DriverAssignmentRepository repo, Shipment s, User drv, Vehicle v, User mgr, AssignmentStatus st) {
        DriverAssignment da = new DriverAssignment();
        da.setShipment(s);
        da.setDriver(drv);
        da.setVehicle(v);
        da.setAssignedBy(mgr);
        da.setAcceptedAt(Instant.now().minus(1, ChronoUnit.HOURS));
        da.setAssignmentStatus(st);
        repo.save(da);
    }
}


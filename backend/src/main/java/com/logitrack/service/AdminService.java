package com.logitrack.service;

import com.logitrack.dto.AnalyticsAndAiDtos.*;
import com.logitrack.dto.AuthDtos.UserSummaryDto;
import com.logitrack.dto.FleetAndOpsDtos.*;
import com.logitrack.dto.ShipmentDtos.*;
import com.logitrack.dto.SupportAndConfigDtos.*;
import com.logitrack.entity.*;
import com.logitrack.entity.enums.*;
import com.logitrack.exception.BadRequestException;
import com.logitrack.exception.ConflictException;
import com.logitrack.exception.ResourceNotFoundException;
import com.logitrack.mapper.DomainMapper;
import com.logitrack.mapper.UserMapper;
import com.logitrack.repository.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.time.format.TextStyle;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class AdminService {

    private static final Set<AssignmentStatus> ACTIVE_ASSIGNMENT_STATUSES =
            EnumSet.of(AssignmentStatus.PENDING, AssignmentStatus.ACCEPTED, AssignmentStatus.IN_PROGRESS);

    private final UserRepository userRepository;
    private final DriverProfileRepository driverProfileRepository;
    private final VehicleRepository vehicleRepository;
    private final ShipmentRepository shipmentRepository;
    private final DriverAssignmentRepository assignmentRepository;
    private final ShipmentStatusHistoryRepository historyRepository;
    private final ServiceAreaRepository serviceAreaRepository;
    private final SystemSettingRepository settingRepository;
    private final ComplaintRepository complaintRepository;
    private final ReviewRepository reviewRepository;
    private final ShipmentLifecycleService shipmentLifecycleService;
    private final AuditLogService auditLogService;
    private final PasswordEncoder passwordEncoder;
    private final UserMapper userMapper;
    private final DomainMapper mapper;

    public AdminService(
            UserRepository userRepository,
            DriverProfileRepository driverProfileRepository,
            VehicleRepository vehicleRepository,
            ShipmentRepository shipmentRepository,
            DriverAssignmentRepository assignmentRepository,
            ShipmentStatusHistoryRepository historyRepository,
            ServiceAreaRepository serviceAreaRepository,
            SystemSettingRepository settingRepository,
            ComplaintRepository complaintRepository,
            ReviewRepository reviewRepository,
            ShipmentLifecycleService shipmentLifecycleService,
            AuditLogService auditLogService,
            PasswordEncoder passwordEncoder,
            UserMapper userMapper,
            DomainMapper mapper
    ) {
        this.userRepository = userRepository;
        this.driverProfileRepository = driverProfileRepository;
        this.vehicleRepository = vehicleRepository;
        this.shipmentRepository = shipmentRepository;
        this.assignmentRepository = assignmentRepository;
        this.historyRepository = historyRepository;
        this.serviceAreaRepository = serviceAreaRepository;
        this.settingRepository = settingRepository;
        this.complaintRepository = complaintRepository;
        this.reviewRepository = reviewRepository;
        this.shipmentLifecycleService = shipmentLifecycleService;
        this.auditLogService = auditLogService;
        this.passwordEncoder = passwordEncoder;
        this.userMapper = userMapper;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public AdminDashboardDto getDashboard() {
        List<Shipment> allShipments = shipmentRepository.findAll().stream()
                .filter(s -> s.getDeletedAt() == null)
                .toList();

        long totalShipments = allShipments.size();
        long totalCustomers = userRepository.countByRoleAndDeletedAtIsNull(Role.CUSTOMER);
        long totalManagers = userRepository.countByRoleAndDeletedAtIsNull(Role.MANAGER);
        long totalDrivers = userRepository.countByRoleAndDeletedAtIsNull(Role.DRIVER);
        long activeDrivers = driverProfileRepository.countByIsOnlineTrue();

        long pending = allShipments.stream().filter(s -> EnumSet.of(
                ShipmentStatus.CREATED, ShipmentStatus.PENDING, ShipmentStatus.VERIFIED, ShipmentStatus.DRIVER_ASSIGNED
        ).contains(s.getShipmentStatus())).count();
        long inTransit = allShipments.stream().filter(s -> EnumSet.of(
                ShipmentStatus.PICKED_UP, ShipmentStatus.IN_TRANSIT, ShipmentStatus.OUT_FOR_DELIVERY
        ).contains(s.getShipmentStatus())).count();
        long delivered = allShipments.stream().filter(s -> s.getShipmentStatus() == ShipmentStatus.DELIVERED).count();
        long failed = allShipments.stream().filter(s -> s.getShipmentStatus() == ShipmentStatus.DELIVERY_FAILED).count();
        BigDecimal totalRevenue = shipmentRepository.sumPaidRevenue();

        List<MonthlyPointDto> monthly = buildLastSixMonthsSeries(allShipments);
        List<StatusSliceDto> statusSlices = buildStatusSlices(allShipments, totalShipments);

        List<RecentActivityDto> activities = historyRepository.findTop15ByOrderByCreatedAtDesc().stream()
                .map(h -> new RecentActivityDto(
                        h.getHistoryId(),
                        h.getShipment().getTrackingNumber(),
                        h.getNewStatus(),
                        h.getRemarks() != null ? h.getRemarks()
                                : ("Shipment " + h.getShipment().getTrackingNumber() + " -> " + h.getNewStatus()),
                        h.getUpdatedBy() != null ? h.getUpdatedBy().getFullName() : "System",
                        h.getCreatedAt()
                ))
                .toList();

        return new AdminDashboardDto(
                totalShipments,
                totalCustomers,
                totalManagers,
                totalDrivers,
                activeDrivers,
                pending,
                inTransit,
                delivered,
                failed,
                totalRevenue,
                monthly,
                statusSlices,
                activities
        );
    }

    @Transactional(readOnly = true)
    public PageResponse<UserSummaryDto> searchUsers(Role role, Boolean active, String search, Pageable pageable) {
        Page<User> page = userRepository.searchUsers(role, active, search, pageable);
        return mapper.toPageResponse(page, userMapper::toSummaryDto);
    }

    @Transactional(readOnly = true)
    public UserSummaryDto getUserById(Long userId) {
        User u = userRepository.findById(userId)
                .filter(user -> user.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userId));
        return userMapper.toSummaryDto(u);
    }

    @Transactional
    public UserSummaryDto createManager(CreateManagerRequest req, Long adminId, String ip) {
        String email = req.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new ConflictException("Email address is already registered.");
        }
        User manager = new User();
        manager.setFullName(req.fullName().trim());
        manager.setEmail(email);
        manager.setPhone(req.phone().trim());
        manager.setPasswordHash(passwordEncoder.encode(req.password()));
        manager.setRole(Role.MANAGER);
        manager.setIsActive(true);
        User saved = userRepository.save(manager);

        auditLogService.record(adminId, "MANAGER_CREATED", "USER", String.valueOf(saved.getUserId()),
                "Created manager account: " + saved.getEmail(), ip);
        return userMapper.toSummaryDto(saved);
    }

    @Transactional
    public UserSummaryDto updateUser(Long userId, UpdateUserRequest req, Long adminId, String ip) {
        User u = userRepository.findById(userId)
                .filter(user -> user.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userId));
        u.setFullName(req.fullName().trim());
        u.setPhone(req.phone().trim());
        if (req.isActive() != null) {
            u.setIsActive(req.isActive());
        }
        User saved = userRepository.save(u);
        auditLogService.record(adminId, "USER_UPDATED", "USER", String.valueOf(userId),
                "Updated user profile for " + saved.getEmail(), ip);
        return userMapper.toSummaryDto(saved);
    }

    @Transactional
    public UserSummaryDto setUserActiveStatus(Long userId, boolean active, Long adminId, String ip) {
        if (userId.equals(adminId) && !active) {
            throw new BadRequestException("Administrators cannot deactivate their own active session account.");
        }
        User u = userRepository.findById(userId)
                .filter(user -> user.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userId));
        u.setIsActive(active);
        User saved = userRepository.save(u);
        auditLogService.record(adminId, active ? "USER_ACTIVATED" : "USER_DEACTIVATED", "USER",
                String.valueOf(userId), (active ? "Activated " : "Deactivated ") + saved.getEmail(), ip);
        return userMapper.toSummaryDto(saved);
    }

    @Transactional(readOnly = true)
    public List<DriverDetailDto> listDrivers() {
        return driverProfileRepository.findAllWithUserAndVehicle().stream()
                .map(dp -> mapper.toDriverDetailDto(
                        dp,
                        assignmentRepository.countByDriver_UserIdAndAssignmentStatusIn(
                                dp.getDriverId(), ACTIVE_ASSIGNMENT_STATUSES)
                ))
                .toList();
    }

    @Transactional
    public DriverDetailDto createDriver(CreateDriverRequest req, Long adminId, String ip) {
        String email = req.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new ConflictException("Email address is already registered.");
        }
        if (driverProfileRepository.existsByLicenseNumberIgnoreCase(req.licenseNumber().trim())) {
            throw new ConflictException("License number is already registered.");
        }

        User driverUser = new User();
        driverUser.setFullName(req.fullName().trim());
        driverUser.setEmail(email);
        driverUser.setPhone(req.phone().trim());
        driverUser.setPasswordHash(passwordEncoder.encode(req.password()));
        driverUser.setRole(Role.DRIVER);
        driverUser.setIsActive(true);
        User savedUser = userRepository.save(driverUser);

        DriverProfile dp = new DriverProfile();
        dp.setUser(savedUser);
        dp.setLicenseNumber(req.licenseNumber().trim().toUpperCase());
        dp.setLicenseExpiry(req.licenseExpiry());
        dp.setEmergencyContact(req.emergencyContact().trim());
        dp.setVerificationStatus(req.verificationStatus() != null ? req.verificationStatus() : VerificationStatus.VERIFIED);
        dp.setAvailability(DriverAvailability.OFFLINE);
        dp.setIsOnline(false);

        if (req.vehicleId() != null) {
            Vehicle v = vehicleRepository.findById(req.vehicleId())
                    .filter(veh -> veh.getDeletedAt() == null)
                    .orElseThrow(() -> new ResourceNotFoundException("Vehicle not found: " + req.vehicleId()));
            dp.setCurrentVehicle(v);
        }
        DriverProfile savedProfile = driverProfileRepository.save(dp);

        auditLogService.record(adminId, "DRIVER_CREATED", "DRIVER_PROFILE", String.valueOf(savedUser.getUserId()),
                "Onboarded driver " + savedUser.getEmail() + " (" + dp.getLicenseNumber() + ")", ip);
        return mapper.toDriverDetailDto(savedProfile, 0);
    }

    @Transactional
    public DriverDetailDto updateDriver(Long driverId, UpdateDriverRequest req, Long adminId, String ip) {
        DriverProfile dp = driverProfileRepository.findById(driverId)
                .orElseThrow(() -> new ResourceNotFoundException("Driver profile not found: " + driverId));
        User u = dp.getUser();

        u.setFullName(req.fullName().trim());
        u.setPhone(req.phone().trim());
        if (req.isActive() != null) {
            u.setIsActive(req.isActive());
        }
        userRepository.save(u);

        dp.setLicenseNumber(req.licenseNumber().trim().toUpperCase());
        dp.setLicenseExpiry(req.licenseExpiry());
        dp.setEmergencyContact(req.emergencyContact().trim());
        if (req.verificationStatus() != null) {
            dp.setVerificationStatus(req.verificationStatus());
        }
        if (req.availability() != null) {
            dp.setAvailability(req.availability());
            dp.setIsOnline(req.availability() != DriverAvailability.OFFLINE);
        }
        if (req.vehicleId() != null) {
            Vehicle v = vehicleRepository.findById(req.vehicleId())
                    .filter(veh -> veh.getDeletedAt() == null)
                    .orElseThrow(() -> new ResourceNotFoundException("Vehicle not found: " + req.vehicleId()));
            dp.setCurrentVehicle(v);
        }

        DriverProfile saved = driverProfileRepository.save(dp);
        long activeCount = assignmentRepository.countByDriver_UserIdAndAssignmentStatusIn(driverId, ACTIVE_ASSIGNMENT_STATUSES);

        auditLogService.record(adminId, "DRIVER_UPDATED", "DRIVER_PROFILE", String.valueOf(driverId),
                "Updated driver profile & vehicle mapping for " + u.getEmail(), ip);
        return mapper.toDriverDetailDto(saved, activeCount);
    }

    @Transactional(readOnly = true)
    public DriverHistoryDto getDriverHistory(Long driverId) {
        DriverProfile dp = driverProfileRepository.findById(driverId)
                .orElseThrow(() -> new ResourceNotFoundException("Driver not found: " + driverId));
        List<AssignmentDto> assignments = assignmentRepository.findByDriver_UserIdOrderByAssignedAtDesc(driverId)
                .stream()
                .map(mapper::toAssignmentDto)
                .toList();
        long completed = assignments.stream().filter(a -> a.shipmentStatus() == ShipmentStatus.DELIVERED).count();
        long failed = assignments.stream().filter(a -> a.shipmentStatus() == ShipmentStatus.DELIVERY_FAILED).count();
        double rate = (completed + failed) > 0 ? (completed * 100.0) / (completed + failed) : 100.0;
        List<ReviewDto> reviews = reviewRepository.findByDriver_UserIdOrderByCreatedAtDesc(driverId)
                .stream()
                .map(mapper::toReviewDto)
                .toList();
        return new DriverHistoryDto(completed, failed, dp.getRating(), Math.round(rate * 10.0) / 10.0, assignments, reviews);
    }

    @Transactional(readOnly = true)
    public List<VehicleDto> listVehicles() {
        return vehicleRepository.findByDeletedAtIsNullOrderByCreatedAtDesc().stream()
                .map(mapper::toVehicleDto)
                .toList();
    }

    @Transactional
    public VehicleDto createVehicle(VehicleRequest req, Long adminId, String ip) {
        String reg = req.registrationNumber().trim().toUpperCase();
        if (vehicleRepository.existsByRegistrationNumberIgnoreCase(reg)) {
            throw new ConflictException("Vehicle registration number already exists: " + reg);
        }
        Vehicle v = new Vehicle();
        v.setRegistrationNumber(reg);
        v.setVehicleType(req.vehicleType());
        v.setCapacity(req.capacity());
        v.setModel(req.model().trim());
        v.setVehicleStatus(req.vehicleStatus() != null ? req.vehicleStatus() : VehicleStatus.AVAILABLE);
        Vehicle saved = vehicleRepository.save(v);

        auditLogService.record(adminId, "VEHICLE_CREATED", "VEHICLE", saved.getRegistrationNumber(),
                "Added vehicle " + saved.getRegistrationNumber() + " (" + saved.getModel() + ")", ip);
        return mapper.toVehicleDto(saved);
    }

    @Transactional
    public VehicleDto updateVehicle(Long vehicleId, VehicleRequest req, Long adminId, String ip) {
        Vehicle v = vehicleRepository.findById(vehicleId)
                .filter(veh -> veh.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Vehicle not found: " + vehicleId));
        v.setRegistrationNumber(req.registrationNumber().trim().toUpperCase());
        v.setVehicleType(req.vehicleType());
        v.setCapacity(req.capacity());
        v.setModel(req.model().trim());
        if (req.vehicleStatus() != null) {
            v.setVehicleStatus(req.vehicleStatus());
        }
        Vehicle saved = vehicleRepository.save(v);

        auditLogService.record(adminId, "VEHICLE_UPDATED", "VEHICLE", saved.getRegistrationNumber(),
                "Updated vehicle " + saved.getRegistrationNumber(), ip);
        return mapper.toVehicleDto(saved);
    }

    @Transactional(readOnly = true)
    public PageResponse<ShipmentSummaryDto> searchShipments(ShipmentStatus status, String search, Pageable pageable) {
        Page<Shipment> page = shipmentRepository.searchShipments(status, search, pageable);
        return mapper.toPageResponse(page, s ->
                mapper.toShipmentSummaryDto(s, shipmentLifecycleService.resolveAssignedDriverName(s.getShipmentId())));
    }

    @Transactional
    public ShipmentDetailDto decideCancellation(Long shipmentId, CancellationDecisionRequest req, Long actorId, Role role, String ip) {
        Shipment s = shipmentRepository.findById(shipmentId)
                .filter(sh -> sh.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found: " + shipmentId));

        if (Boolean.TRUE.equals(req.approve())) {
            s.setCancellationRequested(false);
            shipmentRepository.save(s);
            return shipmentLifecycleService.transitionShipmentStatus(
                    shipmentId,
                    ShipmentStatus.CANCELLED,
                    req.remarks() != null ? req.remarks() : "Cancellation request approved",
                    actorId,
                    role,
                    ip
            );
        } else {
            s.setCancellationRequested(false);
            shipmentRepository.save(s);
            return shipmentLifecycleService.getShipmentDetailAuthorized(shipmentId, actorId, role);
        }
    }

    @Transactional(readOnly = true)
    public List<ServiceAreaDto> listServiceAreas() {
        return serviceAreaRepository.findAllByOrderByCityAscAreaNameAsc().stream()
                .map(mapper::toServiceAreaDto)
                .toList();
    }

    @Transactional
    public ServiceAreaDto saveServiceArea(Long areaId, ServiceAreaRequest req, Long adminId, String ip) {
        ServiceArea sa;
        if (areaId == null) {
            if (serviceAreaRepository.findByPostalCode(req.postalCode().trim()).isPresent()) {
                throw new ConflictException("Service area already exists for postal code " + req.postalCode());
            }
            sa = new ServiceArea();
        } else {
            sa = serviceAreaRepository.findById(areaId)
                    .orElseThrow(() -> new ResourceNotFoundException("Service area not found: " + areaId));
        }
        sa.setAreaName(req.areaName().trim());
        sa.setCity(req.city().trim());
        sa.setState(req.state().trim());
        sa.setPostalCode(req.postalCode().trim());
        sa.setIsActive(req.isActive() != null ? req.isActive() : true);
        ServiceArea saved = serviceAreaRepository.save(sa);

        auditLogService.record(adminId, areaId == null ? "SERVICE_AREA_CREATED" : "SERVICE_AREA_UPDATED",
                "SERVICE_AREA", saved.getPostalCode(), "Updated service area " + saved.getAreaName(), ip);
        return mapper.toServiceAreaDto(saved);
    }

    @Transactional(readOnly = true)
    public List<SystemSettingDto> listSettings() {
        return settingRepository.findAllByOrderByCategoryAscSettingKeyAsc().stream()
                .map(mapper::toSystemSettingDto)
                .toList();
    }

    @Transactional
    public List<SystemSettingDto> updateSettings(List<SettingUpdateItem> updates, Long adminId, String ip) {
        for (SettingUpdateItem item : updates) {
            SystemSetting setting = settingRepository.findBySettingKey(item.settingKey().trim())
                    .orElseGet(() -> {
                        SystemSetting s = new SystemSetting();
                        s.setSettingKey(item.settingKey().trim());
                        s.setCategory("CUSTOM");
                        return s;
                    });
            setting.setSettingValue(item.settingValue().trim());
            settingRepository.save(setting);
        }
        auditLogService.record(adminId, "SETTINGS_UPDATED", "SYSTEM_SETTINGS", "BATCH",
                "Updated " + updates.size() + " system configuration parameters", ip);
        return listSettings();
    }

    @Transactional(readOnly = true)
    public ReportSummaryDto generateReport(String period) {
        String normalized = period != null ? period.trim().toUpperCase() : "MONTHLY";
        Instant now = Instant.now();
        Instant cutoff = switch (normalized) {
            case "DAILY" -> now.minus(1, ChronoUnit.DAYS);
            case "WEEKLY" -> now.minus(7, ChronoUnit.DAYS);
            case "ALL" -> Instant.EPOCH;
            default -> now.minus(180, ChronoUnit.DAYS);
        };

        List<Shipment> all = shipmentRepository.findAll().stream()
                .filter(s -> s.getDeletedAt() == null && !s.getCreatedAt().isBefore(cutoff))
                .toList();

        long total = all.size();
        long delivered = all.stream().filter(s -> s.getShipmentStatus() == ShipmentStatus.DELIVERED).count();
        long failed = all.stream().filter(s -> s.getShipmentStatus() == ShipmentStatus.DELIVERY_FAILED).count();
        long cancelled = all.stream().filter(s -> s.getShipmentStatus() == ShipmentStatus.CANCELLED).count();
        double successRate = (delivered + failed) > 0 ? (delivered * 100.0) / (delivered + failed) : 100.0;

        BigDecimal revenue = all.stream()
                .filter(s -> s.getPaymentStatus() == ShipmentPaymentStatus.PAID)
                .map(Shipment::getShippingCost)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        List<MonthlyPointDto> series = buildLastSixMonthsSeries(shipmentRepository.findAll().stream()
                .filter(s -> s.getDeletedAt() == null).toList());

        List<DriverPerformanceRowDto> driverRows = driverProfileRepository.findAllWithUserAndVehicle().stream()
                .map(dp -> {
                    List<DriverAssignment> driverTasks = assignmentRepository.findByDriver_UserIdOrderByAssignedAtDesc(dp.getDriverId());
                    long comp = driverTasks.stream().filter(a -> a.getShipment().getShipmentStatus() == ShipmentStatus.DELIVERED).count();
                    long fail = driverTasks.stream().filter(a -> a.getShipment().getShipmentStatus() == ShipmentStatus.DELIVERY_FAILED).count();
                    double rate = (comp + fail) > 0 ? (comp * 100.0) / (comp + fail) : 100.0;
                    return new DriverPerformanceRowDto(
                            dp.getDriverId(),
                            dp.getUser().getFullName(),
                            dp.getCurrentVehicle() != null ? dp.getCurrentVehicle().getRegistrationNumber() : "UNASSIGNED",
                            comp,
                            fail,
                            Math.round(rate * 10.0) / 10.0,
                            dp.getRating()
                    );
                })
                .toList();

        return new ReportSummaryDto(
                normalized,
                now,
                total,
                delivered,
                failed,
                cancelled,
                Math.round(successRate * 10.0) / 10.0,
                revenue,
                series,
                driverRows
        );
    }

    private List<MonthlyPointDto> buildLastSixMonthsSeries(List<Shipment> shipments) {
        YearMonth current = YearMonth.now(ZoneOffset.UTC);
        List<MonthlyPointDto> points = new ArrayList<>();
        for (int i = 5; i >= 0; i--) {
            YearMonth ym = current.minusMonths(i);
            List<Shipment> monthSet = shipments.stream()
                    .filter(s -> YearMonth.from(s.getCreatedAt().atZone(ZoneOffset.UTC)).equals(ym))
                    .toList();
            long count = monthSet.size();
            long deliv = monthSet.stream().filter(s -> s.getShipmentStatus() == ShipmentStatus.DELIVERED).count();
            BigDecimal rev = monthSet.stream()
                    .filter(s -> s.getPaymentStatus() == ShipmentPaymentStatus.PAID)
                    .map(Shipment::getShippingCost)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            String label = ym.getMonth().getDisplayName(TextStyle.SHORT, Locale.ENGLISH) + " " + ym.getYear();
            points.add(new MonthlyPointDto(label, count, deliv, rev));
        }
        return points;
    }

    private List<StatusSliceDto> buildStatusSlices(List<Shipment> shipments, long total) {
        if (total == 0) return List.of();
        Map<String, Long> grouped = new LinkedHashMap<>();
        grouped.put("DELIVERED", shipments.stream().filter(s -> s.getShipmentStatus() == ShipmentStatus.DELIVERED).count());
        grouped.put("IN_TRANSIT", shipments.stream().filter(s -> EnumSet.of(
                ShipmentStatus.PICKED_UP, ShipmentStatus.IN_TRANSIT, ShipmentStatus.OUT_FOR_DELIVERY
        ).contains(s.getShipmentStatus())).count());
        grouped.put("PENDING", shipments.stream().filter(s -> EnumSet.of(
                ShipmentStatus.CREATED, ShipmentStatus.PENDING, ShipmentStatus.VERIFIED, ShipmentStatus.DRIVER_ASSIGNED
        ).contains(s.getShipmentStatus())).count());
        grouped.put("FAILED", shipments.stream().filter(s -> EnumSet.of(
                ShipmentStatus.DELIVERY_FAILED, ShipmentStatus.CANCELLED, ShipmentStatus.RETURN_REQUESTED, ShipmentStatus.RETURNED
        ).contains(s.getShipmentStatus())).count());

        return grouped.entrySet().stream()
                .map(e -> new StatusSliceDto(
                        e.getKey(),
                        e.getValue(),
                        Math.round((e.getValue() * 1000.0) / total) / 10.0
                ))
                .toList();
    }
}


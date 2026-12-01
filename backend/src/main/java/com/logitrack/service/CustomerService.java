package com.logitrack.service;

import com.logitrack.dto.AnalyticsAndAiDtos.CustomerDashboardDto;
import com.logitrack.dto.GeoAndTrackingDtos.AddressValidationRequest;
import com.logitrack.dto.GeoAndTrackingDtos.AddressValidationResponse;
import com.logitrack.dto.ShipmentDtos.*;
import com.logitrack.dto.SupportAndConfigDtos.*;
import com.logitrack.entity.*;
import com.logitrack.entity.enums.*;
import com.logitrack.exception.BadRequestException;
import com.logitrack.exception.ConflictException;
import com.logitrack.exception.ForbiddenOperationException;
import com.logitrack.exception.ResourceNotFoundException;
import com.logitrack.mapper.DomainMapper;
import com.logitrack.repository.*;
import com.logitrack.util.PhoneNumberUtil;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.EnumSet;
import java.util.List;

@Service
public class CustomerService {

    private final UserRepository userRepository;
    private final AddressRepository addressRepository;
    private final ShipmentRepository shipmentRepository;
    private final DriverAssignmentRepository assignmentRepository;
    private final DriverProfileRepository driverProfileRepository;
    private final ComplaintRepository complaintRepository;
    private final ReviewRepository reviewRepository;
    private final ShipmentLifecycleService shipmentLifecycleService;
    private final GeolocationService geolocationService;
    private final NotificationService notificationService;
    private final DomainMapper mapper;

    public CustomerService(
            UserRepository userRepository,
            AddressRepository addressRepository,
            ShipmentRepository shipmentRepository,
            DriverAssignmentRepository assignmentRepository,
            DriverProfileRepository driverProfileRepository,
            ComplaintRepository complaintRepository,
            ReviewRepository reviewRepository,
            ShipmentLifecycleService shipmentLifecycleService,
            GeolocationService geolocationService,
            NotificationService notificationService,
            DomainMapper mapper
    ) {
        this.userRepository = userRepository;
        this.addressRepository = addressRepository;
        this.shipmentRepository = shipmentRepository;
        this.assignmentRepository = assignmentRepository;
        this.driverProfileRepository = driverProfileRepository;
        this.complaintRepository = complaintRepository;
        this.reviewRepository = reviewRepository;
        this.shipmentLifecycleService = shipmentLifecycleService;
        this.geolocationService = geolocationService;
        this.notificationService = notificationService;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public CustomerDashboardDto getDashboard(Long customerId) {
        long total = shipmentRepository.countByCustomer_UserIdAndDeletedAtIsNull(customerId);
        long pending = shipmentRepository.countByCustomer_UserIdAndShipmentStatusInAndDeletedAtIsNull(
                customerId, EnumSet.of(ShipmentStatus.CREATED, ShipmentStatus.PENDING, ShipmentStatus.VERIFIED));
        long active = shipmentRepository.countByCustomer_UserIdAndShipmentStatusInAndDeletedAtIsNull(
                customerId, EnumSet.of(ShipmentStatus.DRIVER_ASSIGNED, ShipmentStatus.PICKED_UP,
                        ShipmentStatus.IN_TRANSIT, ShipmentStatus.OUT_FOR_DELIVERY));
        long delivered = shipmentRepository.countByCustomer_UserIdAndShipmentStatusInAndDeletedAtIsNull(
                customerId, EnumSet.of(ShipmentStatus.DELIVERED));
        long cancelled = shipmentRepository.countByCustomer_UserIdAndShipmentStatusInAndDeletedAtIsNull(
                customerId, EnumSet.of(ShipmentStatus.CANCELLED));

        List<ShipmentSummaryDto> recent = shipmentRepository
                .findTop8ByCustomer_UserIdAndDeletedAtIsNullOrderByCreatedAtDesc(customerId)
                .stream()
                .map(s -> mapper.toShipmentSummaryDto(s, shipmentLifecycleService.resolveAssignedDriverName(s.getShipmentId())))
                .toList();

        return new CustomerDashboardDto(total, pending, active, delivered, cancelled, recent);
    }

    @Transactional(readOnly = true)
    public List<AddressDto> listAddresses(Long customerId) {
        return addressRepository.findByUser_UserIdAndDeletedAtIsNullOrderByIsDefaultDescCreatedAtDesc(customerId)
                .stream()
                .map(mapper::toAddressDto)
                .toList();
    }

    @Transactional
    public AddressDto savePickupAddress(Long customerId, AddressRequest req) {
        String effectiveLabel = (req.label() != null && !req.label().isBlank()) ? req.label().trim() : "Pickup Location";
        AddressRequest normalized = new AddressRequest(
                effectiveLabel,
                req.recipientName(),
                req.recipientPhone(),
                req.countryCode(),
                req.houseNumber(),
                req.streetName(),
                req.locality(),
                req.landmark(),
                req.addressLine(),
                req.city(),
                req.district(),
                req.state(),
                req.postalCode(),
                req.country(),
                req.latitude(),
                req.longitude(),
                req.addressType() != null ? req.addressType() : AddressType.HOME,
                req.isDefault()
        );
        return persistValidatedAddress(customerId, normalized, true, false);
    }

    @Transactional
    public AddressDto saveDestinationAddress(Long customerId, AddressRequest req) {
        if (req.recipientName() == null || req.recipientName().isBlank()) {
            throw new BadRequestException("Recipient name is required for a destination address.");
        }
        if (req.recipientPhone() == null || req.recipientPhone().isBlank()) {
            throw new BadRequestException("Recipient mobile number is required for a destination address.");
        }
        String effectiveLabel = (req.label() != null && !req.label().isBlank())
                ? req.label().trim()
                : "Destination – " + req.recipientName().trim();
        AddressRequest normalized = new AddressRequest(
                effectiveLabel,
                req.recipientName(),
                req.recipientPhone(),
                req.countryCode(),
                req.houseNumber(),
                req.streetName(),
                req.locality(),
                req.landmark(),
                req.addressLine(),
                req.city(),
                req.district(),
                req.state(),
                req.postalCode(),
                req.country(),
                req.latitude(),
                req.longitude(),
                req.addressType() != null ? req.addressType() : AddressType.OTHER,
                false
        );
        return persistValidatedAddress(customerId, normalized, true, true);
    }

    @Transactional
    public AddressDto createAddress(Long customerId, AddressRequest req) {
        boolean requiresGeoResolution = req.latitude() == null
                || req.longitude() == null
                || req.addressLine() == null
                || req.addressLine().isBlank()
                || hasStructuredFields(req);
        return persistValidatedAddress(customerId, req, requiresGeoResolution, false);
    }

    @Transactional
    public AddressDto updateAddress(Long customerId, Long addressId, AddressRequest req) {
        Address a = addressRepository.findByAddressIdAndUser_UserIdAndDeletedAtIsNull(addressId, customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Address not found in your address book."));

        boolean requiresGeoResolution = req.latitude() == null
                || req.longitude() == null
                || req.addressLine() == null
                || req.addressLine().isBlank()
                || hasStructuredFields(req);

        ResolvedAddressFields resolved = resolveFields(req, requiresGeoResolution);

        if (Boolean.TRUE.equals(req.isDefault())) {
            addressRepository.clearDefaultForUser(customerId);
            a.setIsDefault(true);
        }
        applyFieldsToEntity(a, req, resolved);
        return mapper.toAddressDto(addressRepository.save(a));
    }

    private AddressDto persistValidatedAddress(
            Long customerId,
            AddressRequest req,
            boolean runGeoValidation,
            boolean forceSeparateNonDefault
    ) {
        User customer = userRepository.findById(customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found."));

        ResolvedAddressFields resolved = resolveFields(req, runGeoValidation);

        boolean hasExisting = !addressRepository
                .findByUser_UserIdAndDeletedAtIsNullOrderByIsDefaultDescCreatedAtDesc(customerId).isEmpty();
        boolean makeDefault = !forceSeparateNonDefault && (Boolean.TRUE.equals(req.isDefault()) || !hasExisting);
        if (makeDefault) {
            addressRepository.clearDefaultForUser(customerId);
        }

        Address a = new Address();
        a.setUser(customer);
        applyFieldsToEntity(a, req, resolved);
        a.setIsDefault(makeDefault);
        return mapper.toAddressDto(addressRepository.save(a));
    }

    private record ResolvedAddressFields(
            String addressLine,
            String city,
            String district,
            String state,
            String postalCode,
            String country,
            BigDecimal latitude,
            BigDecimal longitude,
            String normalizedRecipientPhone
    ) {}

    private ResolvedAddressFields resolveFields(AddressRequest req, boolean runGeoValidation) {
        String normalizedPhone = null;
        if (req.recipientPhone() != null && !req.recipientPhone().isBlank()) {
            String dial = (req.countryCode() != null && !req.countryCode().isBlank()) ? req.countryCode() : "+91";
            normalizedPhone = PhoneNumberUtil.normalizeToE164(req.recipientPhone(), dial);
        }

        if (runGeoValidation) {
            AddressValidationResponse val = geolocationService.validateAndResolveAddress(
                    new AddressValidationRequest(
                            req.houseNumber(),
                            req.streetName(),
                            req.locality(),
                            req.landmark(),
                            req.addressLine(),
                            req.city(),
                            req.district(),
                            req.state(),
                            req.postalCode(),
                            req.country(),
                            req.latitude(),
                            req.longitude()
                    )
            );
            return new ResolvedAddressFields(
                    val.composedAddressLine(),
                    val.normalizedCity(),
                    val.normalizedDistrict(),
                    val.normalizedState(),
                    val.normalizedPostalCode(),
                    val.normalizedCountry(),
                    val.latitude(),
                    val.longitude(),
                    normalizedPhone
            );
        }

        if (req.addressLine() == null || req.addressLine().isBlank()) {
            throw new BadRequestException("Address line is required.");
        }
        if (req.latitude() == null || req.longitude() == null) {
            throw new BadRequestException("Latitude and longitude are required.");
        }

        String country = (req.country() != null && !req.country().isBlank()) ? req.country().trim() : "India";
        return new ResolvedAddressFields(
                req.addressLine().trim(),
                req.city().trim(),
                trimToNull(req.district()),
                req.state().trim(),
                req.postalCode().trim(),
                country,
                req.latitude(),
                req.longitude(),
                normalizedPhone
        );
    }

    private void applyFieldsToEntity(Address a, AddressRequest req, ResolvedAddressFields resolved) {
        a.setLabel(trimToNull(req.label()));
        a.setRecipientName(trimToNull(req.recipientName()));
        a.setRecipientPhone(resolved.normalizedRecipientPhone());
        a.setHouseNumber(trimToNull(req.houseNumber()));
        a.setStreetName(trimToNull(req.streetName()));
        a.setLocality(trimToNull(req.locality()));
        a.setLandmark(trimToNull(req.landmark()));
        a.setAddressLine(resolved.addressLine());
        a.setCity(resolved.city());
        a.setDistrict(resolved.district());
        a.setState(resolved.state());
        a.setPostalCode(resolved.postalCode());
        a.setCountry(resolved.country());
        a.setLatitude(resolved.latitude());
        a.setLongitude(resolved.longitude());
        a.setAddressType(req.addressType() != null ? req.addressType() : AddressType.HOME);
    }

    private static boolean hasStructuredFields(AddressRequest req) {
        return (req.houseNumber() != null && !req.houseNumber().isBlank())
                || (req.streetName() != null && !req.streetName().isBlank())
                || (req.locality() != null && !req.locality().isBlank())
                || (req.landmark() != null && !req.landmark().isBlank())
                || (req.district() != null && !req.district().isBlank());
    }

    private static String trimToNull(String raw) {
        if (raw == null || raw.isBlank()) return null;
        return raw.trim();
    }

    @Transactional
    public AddressDto setDefaultAddress(Long customerId, Long addressId) {
        Address a = addressRepository.findByAddressIdAndUser_UserIdAndDeletedAtIsNull(addressId, customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Address not found in your address book."));
        addressRepository.clearDefaultForUser(customerId);
        a.setIsDefault(true);
        return mapper.toAddressDto(addressRepository.save(a));
    }

    @Transactional
    public void softDeleteAddress(Long customerId, Long addressId) {
        Address a = addressRepository.findByAddressIdAndUser_UserIdAndDeletedAtIsNull(addressId, customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Address not found in your address book."));
        a.setDeletedAt(Instant.now());
        a.setIsDefault(false);
        addressRepository.save(a);
    }

    @Transactional(readOnly = true)
    public PageResponse<ShipmentSummaryDto> listCustomerShipments(Long customerId, ShipmentStatus status, Pageable pageable) {
        Page<Shipment> page = status != null
                ? shipmentRepository.findByCustomer_UserIdAndShipmentStatusAndDeletedAtIsNullOrderByCreatedAtDesc(customerId, status, pageable)
                : shipmentRepository.findByCustomer_UserIdAndDeletedAtIsNullOrderByCreatedAtDesc(customerId, pageable);
        return mapper.toPageResponse(page, s ->
                mapper.toShipmentSummaryDto(s, shipmentLifecycleService.resolveAssignedDriverName(s.getShipmentId())));
    }

    @Transactional(readOnly = true)
    public List<ComplaintDto> listComplaints(Long customerId) {
        return complaintRepository.findByCustomer_UserIdOrderByCreatedAtDesc(customerId)
                .stream()
                .map(mapper::toComplaintDto)
                .toList();
    }

    @Transactional
    public ComplaintDto submitComplaint(Long customerId, ComplaintRequest req) {
        Shipment s = shipmentRepository.findById(req.shipmentId())
                .filter(sh -> sh.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found."));
        if (!s.getCustomer().getUserId().equals(customerId)) {
            throw new ForbiddenOperationException("You can only file complaints for your own shipments.");
        }

        Complaint c = new Complaint();
        c.setShipment(s);
        c.setCustomer(s.getCustomer());
        c.setComplaintType(req.complaintType());
        c.setDescription(req.description().trim());
        c.setComplaintStatus(ComplaintStatus.OPEN);
        Complaint saved = complaintRepository.save(c);

        notificationService.notifyAllByRole(
                Role.MANAGER,
                "New Customer Complaint (#" + saved.getComplaintId() + ")",
                "Shipment " + s.getTrackingNumber() + " (" + req.complaintType() + "): " + req.description().trim(),
                NotificationType.SUPPORT,
                s.getTrackingNumber()
        );
        return mapper.toComplaintDto(saved);
    }

    @Transactional(readOnly = true)
    public List<ReviewDto> listCustomerReviews(Long customerId) {
        return reviewRepository.findByCustomer_UserIdOrderByCreatedAtDesc(customerId)
                .stream()
                .map(mapper::toReviewDto)
                .toList();
    }

    @Transactional
    public ReviewDto submitReview(Long customerId, ReviewRequest req) {
        Shipment s = shipmentRepository.findById(req.shipmentId())
                .filter(sh -> sh.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found."));
        if (!s.getCustomer().getUserId().equals(customerId)) {
            throw new ForbiddenOperationException("You can only review your own shipments.");
        }
        if (s.getShipmentStatus() != ShipmentStatus.DELIVERED
                && s.getShipmentStatus() != ShipmentStatus.RETURN_REQUESTED) {
            throw new BadRequestException("Reviews can only be submitted after shipment delivery.");
        }
        if (reviewRepository.existsByShipment_ShipmentId(s.getShipmentId())) {
            throw new ConflictException("A review has already been submitted for this shipment.");
        }

        DriverAssignment completedAssignment = assignmentRepository
                .findFirstByShipment_ShipmentIdAndAssignmentStatusInOrderByAssignedAtDesc(
                        s.getShipmentId(), EnumSet.of(AssignmentStatus.COMPLETED, AssignmentStatus.IN_PROGRESS))
                .orElseThrow(() -> new BadRequestException("No assigned driver found to rate on this shipment."));

        User driver = completedAssignment.getDriver();

        Review review = new Review();
        review.setShipment(s);
        review.setCustomer(s.getCustomer());
        review.setDriver(driver);
        review.setRating(req.rating());
        review.setComments(req.comments() != null ? req.comments().trim() : null);
        Review saved = reviewRepository.saveAndFlush(review);

        Double avg = reviewRepository.calculateAverageRatingForDriver(driver.getUserId());
        if (avg != null) {
            driverProfileRepository.findById(driver.getUserId()).ifPresent(dp -> {
                dp.setRating(BigDecimal.valueOf(avg).setScale(2, RoundingMode.HALF_UP));
                driverProfileRepository.save(dp);
            });
        }

        notificationService.notifyUser(
                driver,
                "New " + req.rating() + "★ Customer Rating",
                "Received feedback on shipment " + s.getTrackingNumber(),
                NotificationType.SHIPMENT,
                s.getTrackingNumber()
        );
        return mapper.toReviewDto(saved);
    }
}

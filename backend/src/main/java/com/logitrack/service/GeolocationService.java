package com.logitrack.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.logitrack.dto.GeoAndTrackingDtos.*;
import com.logitrack.entity.ServiceArea;
import com.logitrack.exception.BadRequestException;
import com.logitrack.exception.ResourceNotFoundException;
import com.logitrack.repository.ServiceAreaRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * Server-side Geolocation, Reverse Geocoding, Address Autocomplete, and India 6-Digit PIN Code Lookup Service.
 *
 * Security & Reliability Guarantees:
 * - All external geocoding / PIN calls happen strictly server-side; no secret API keys are ever exposed in React.
 * - Validates Indian 6-digit PIN codes (^[1-9][0-9]{5}$), returns all post-office options when multiple exist,
 *   and verifies PIN-to-State consistency without claiming a PIN code alone identifies an exact house/street.
 */
@Service
public class GeolocationService {

    private static final Logger log = LoggerFactory.getLogger(GeolocationService.class);
    private static final Pattern INDIAN_PIN_PATTERN = Pattern.compile("^[1-9][0-9]{5}$");
    private static final String USER_AGENT = "LogiTrack-Logistics-Platform/1.0 (Academic-Geolocation-Service)";

    private final ServiceAreaRepository serviceAreaRepository;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final Map<String, PincodeLookupResponse> pincodeCache = new ConcurrentHashMap<>();

    private String zippopotamBaseUrl;
    private String indiaPostBaseUrl;
    private String nominatimBaseUrl;
    private String geoApiKey;

    public GeolocationService(
            ServiceAreaRepository serviceAreaRepository,
            ObjectMapper objectMapper,
            @Value("${app.geo.zippopotam-url:https://api.zippopotam.us/IN}") String zippopotamBaseUrl,
            @Value("${app.geo.indiapost-url:https://api.postalpincode.in/pincode}") String indiaPostBaseUrl,
            @Value("${app.geo.nominatim-url:https://nominatim.openstreetmap.org}") String nominatimBaseUrl,
            @Value("${app.geo.api-key:}") String geoApiKey
    ) {
        this.serviceAreaRepository = serviceAreaRepository;
        this.objectMapper = objectMapper;
        this.zippopotamBaseUrl = trimSlash(zippopotamBaseUrl);
        this.indiaPostBaseUrl = trimSlash(indiaPostBaseUrl);
        this.nominatimBaseUrl = trimSlash(nominatimBaseUrl);
        this.geoApiKey = geoApiKey != null ? geoApiKey.trim() : "";

        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .version(HttpClient.Version.HTTP_1_1)
                .build();
    }

    public void configureEndpointsForTest(String zippopotamUrl, String indiaPostUrl, String nominatimUrl) {
        if (zippopotamUrl != null) this.zippopotamBaseUrl = trimSlash(zippopotamUrl);
        if (indiaPostUrl != null) this.indiaPostBaseUrl = trimSlash(indiaPostUrl);
        if (nominatimUrl != null) this.nominatimBaseUrl = trimSlash(nominatimUrl);
        this.pincodeCache.clear();
    }

    /**
     * Looks up all post offices / localities for a valid 6-digit Indian PIN code.
     */
    public PincodeLookupResponse lookupIndianPincode(String rawPincode) {
        String pin = rawPincode != null ? rawPincode.trim() : "";
        if (!INDIAN_PIN_PATTERN.matcher(pin).matches()) {
            throw new BadRequestException("Invalid Indian PIN code '" + pin + "'. Must contain exactly 6 digits starting with 1–9.");
        }

        PincodeLookupResponse cached = pincodeCache.get(pin);
        if (cached != null) {
            return cached;
        }

        // 1. Optional Nominatim postcode metadata for accurate district & city enrichment
        NominatimPostcodeMeta nomMeta = fetchNominatimPostcodeMeta(pin);

        // 2. Primary fast lookup via Zippopotam India (returns all post office names + coordinates)
        List<PostOfficeOptionDto> offices = fetchFromZippopotam(pin, nomMeta);

        // 3. Fallback to India Post API if Zippopotam had no record
        if (offices.isEmpty()) {
            offices = fetchFromIndiaPost(pin, nomMeta);
        }

        // 4. Fallback to Nominatim + configured ServiceArea if upstream postal directories are unreachable
        if (offices.isEmpty() && nomMeta != null && nomMeta.latitude != null) {
            offices = List.of(new PostOfficeOptionDto(
                    nomMeta.locality != null && !nomMeta.locality.isBlank() ? nomMeta.locality : nomMeta.city,
                    "Sub Post Office",
                    nomMeta.locality != null && !nomMeta.locality.isBlank() ? nomMeta.locality : nomMeta.city,
                    nomMeta.city,
                    nomMeta.district,
                    nomMeta.state,
                    "India",
                    nomMeta.latitude,
                    nomMeta.longitude
            ));
        }

        if (offices.isEmpty()) {
            Optional<ServiceArea> saOpt = serviceAreaRepository.findByPostalCode(pin);
            if (saOpt.isPresent()) {
                ServiceArea sa = saOpt.get();
                offices = List.of(new PostOfficeOptionDto(
                        sa.getAreaName(),
                        "Hub Zone",
                        sa.getAreaName(),
                        sa.getCity(),
                        sa.getCity(),
                        sa.getState(),
                        "India",
                        new BigDecimal("28.6139000"),
                        new BigDecimal("77.2090000")
                ));
            }
        }

        if (offices.isEmpty()) {
            throw new ResourceNotFoundException(
                    "No Indian post office or locality found for PIN code " + pin + ". Please check the 6-digit PIN code."
            );
        }

        PostOfficeOptionDto primary = offices.get(0);
        PincodeLookupResponse result = new PincodeLookupResponse(
                pin,
                primary.city(),
                primary.district(),
                primary.state(),
                "India",
                primary.latitude(),
                primary.longitude(),
                offices.size() > 1,
                offices
        );
        pincodeCache.put(pin, result);
        return result;
    }

    /**
     * Converts GPS coordinates (latitude, longitude) into a readable structured address.
     */
    public ReverseGeocodeResponse reverseGeocode(BigDecimal latitude, BigDecimal longitude) {
        validateCoordinates(latitude, longitude);

        String url = String.format(
                Locale.US,
                "%s/reverse?format=jsonv2&lat=%.7f&lon=%.7f&addressdetails=1&accept-language=en",
                nominatimBaseUrl,
                latitude.doubleValue(),
                longitude.doubleValue()
        );
        if (!geoApiKey.isBlank()) {
            url += "&key=" + URLEncoder.encode(geoApiKey, StandardCharsets.UTF_8);
        }

        JsonNode root = executeGetJson(url, Duration.ofSeconds(7));
        if (root == null || root.has("error")) {
            return new ReverseGeocodeResponse(
                    String.format(Locale.US, "Pinned Location (%.5f, %.5f)", latitude.doubleValue(), longitude.doubleValue()),
                    "",
                    "",
                    "",
                    "",
                    "",
                    "",
                    "",
                    "",
                    "India",
                    scaleCoord(latitude),
                    scaleCoord(longitude)
            );
        }

        JsonNode addr = root.path("address");
        String house = firstNonBlank(addr, "house_number", "building", "office");
        String street = firstNonBlank(addr, "road", "pedestrian", "residential", "street");
        String locality = firstNonBlank(addr, "suburb", "neighbourhood", "quarter", "city_district", "village", "hamlet");
        String landmark = firstNonBlank(addr, "amenity", "shop", "tourism", "historic");
        String pincode = cleanPincode(firstNonBlank(addr, "postcode"));
        String city = firstNonBlank(addr, "city", "town", "municipality", "county", "state_district");
        String district = cleanDistrict(firstNonBlank(addr, "state_district", "county", "city"));
        String state = firstNonBlank(addr, "state", "region");
        String country = firstNonBlank(addr, "country");
        if (country.isBlank()) country = "India";

        String formatted = root.path("display_name").asText("");
        if (formatted.isBlank()) {
            formatted = composeAddressLine(house, street, locality, landmark);
        }

        return new ReverseGeocodeResponse(
                formatted,
                house,
                street,
                locality,
                landmark,
                pincode,
                city,
                district,
                state,
                country,
                scaleCoord(latitude),
                scaleCoord(longitude)
        );
    }

    /**
     * Returns autocomplete address suggestions with coordinates for Indian / global queries.
     */
    public List<AddressSuggestionDto> autocompleteAddress(String query, String countryCode) {
        if (query == null || query.trim().length() < 3) {
            return List.of();
        }
        String cleanQuery = query.trim();
        String cc = (countryCode == null || countryCode.isBlank() || "India".equalsIgnoreCase(countryCode) || "IN".equalsIgnoreCase(countryCode))
                ? "in"
                : countryCode.trim().toLowerCase(Locale.ROOT);

        String url = String.format(
                "%s/search?q=%s&countrycodes=%s&format=jsonv2&addressdetails=1&limit=6&accept-language=en",
                nominatimBaseUrl,
                URLEncoder.encode(cleanQuery, StandardCharsets.UTF_8),
                URLEncoder.encode(cc, StandardCharsets.UTF_8)
        );

        JsonNode arr = executeGetJson(url, Duration.ofSeconds(6));
        if (arr == null || !arr.isArray()) {
            return List.of();
        }

        List<AddressSuggestionDto> results = new ArrayList<>();
        for (JsonNode item : arr) {
            BigDecimal lat = parseDecimalSafe(item.path("lat").asText(null));
            BigDecimal lon = parseDecimalSafe(item.path("lon").asText(null));
            if (lat == null || lon == null) continue;

            JsonNode addr = item.path("address");
            String house = firstNonBlank(addr, "house_number", "building");
            String street = firstNonBlank(addr, "road", "residential", "pedestrian");
            String locality = firstNonBlank(addr, "suburb", "neighbourhood", "quarter", "village", "town");
            String pincode = cleanPincode(firstNonBlank(addr, "postcode"));
            String city = firstNonBlank(addr, "city", "town", "municipality", "county", "state_district");
            String district = cleanDistrict(firstNonBlank(addr, "state_district", "county", "city"));
            String state = firstNonBlank(addr, "state");
            String country = firstNonBlank(addr, "country");
            if (country.isBlank()) country = "India";

            results.add(new AddressSuggestionDto(
                    item.path("display_name").asText(""),
                    house,
                    street,
                    locality,
                    pincode,
                    city,
                    district,
                    state,
                    country,
                    scaleCoord(lat),
                    scaleCoord(lon)
            ));
        }
        return results;
    }

    /**
     * Validates structured address fields, checks Indian PIN-code consistency, and resolves coordinates
     * automatically through forward geocoding if latitude/longitude were not supplied.
     */
    public AddressValidationResponse validateAndResolveAddress(AddressValidationRequest req) {
        String country = (req.country() != null && !req.country().isBlank()) ? req.country().trim() : "India";
        String pin = req.postalCode() != null ? req.postalCode().trim() : "";
        String city = req.city() != null ? req.city().trim() : "";
        String district = req.district() != null ? req.district().trim() : "";
        String state = req.state() != null ? req.state().trim() : "";

        String composedLine = (req.addressLine() != null && !req.addressLine().isBlank())
                ? req.addressLine().trim()
                : composeAddressLine(req.houseNumber(), req.streetName(), req.locality(), req.landmark());

        if (composedLine.isBlank()) {
            throw new BadRequestException("Please enter house/building, street, or locality details for the address.");
        }

        PincodeLookupResponse pinMeta = null;
        boolean pinConsistent = true;

        if ("India".equalsIgnoreCase(country) || "IN".equalsIgnoreCase(country)) {
            if (!INDIAN_PIN_PATTERN.matcher(pin).matches()) {
                throw new BadRequestException("Indian PIN code must contain exactly 6 digits starting with 1–9.");
            }
            try {
                pinMeta = lookupIndianPincode(pin);
                if (!statesMatch(state, pinMeta.state())) {
                    throw new BadRequestException(
                            "Selected state '" + state + "' is inconsistent with PIN code " + pin
                                    + " (" + pinMeta.state() + "). Please verify the PIN code or state."
                    );
                }
                if (district.isBlank() && pinMeta.district() != null) {
                    district = pinMeta.district();
                }
                if (city.isBlank() && pinMeta.city() != null) {
                    city = pinMeta.city();
                }
            } catch (BadRequestException bre) {
                throw bre;
            } catch (Exception ex) {
                // Upstream directory temporarily offline: proceed with forward geocoding if coordinates needed
                log.debug("PIN directory lookup skipped during validation for {}: {}", pin, ex.getMessage());
            }
        }

        BigDecimal resolvedLat = req.latitude();
        BigDecimal resolvedLng = req.longitude();

        if (resolvedLat == null || resolvedLng == null) {
            BigDecimal[] geocoded = forwardGeocode(composedLine, city, district, state, pin, country);
            if (geocoded != null) {
                resolvedLat = geocoded[0];
                resolvedLng = geocoded[1];
            } else if (pinMeta != null && pinMeta.defaultLatitude() != null && pinMeta.defaultLongitude() != null) {
                resolvedLat = pinMeta.defaultLatitude();
                resolvedLng = pinMeta.defaultLongitude();
            } else {
                throw new BadRequestException(
                        "Unable to geocode coordinates for this address automatically. Please select a PIN locality or adjust the marker on the map."
                );
            }
        }

        validateCoordinates(resolvedLat, resolvedLng);

        return new AddressValidationResponse(
                true,
                pinConsistent,
                composedLine.length() > 255 ? composedLine.substring(0, 255) : composedLine,
                city,
                district.isBlank() ? null : district,
                state,
                pin,
                country,
                scaleCoord(resolvedLat),
                scaleCoord(resolvedLng),
                "Address validated and coordinates resolved."
        );
    }

    public static String composeAddressLine(String house, String street, String locality, String landmark) {
        List<String> parts = new ArrayList<>();
        if (house != null && !house.isBlank()) parts.add(house.trim());
        if (street != null && !street.isBlank()) parts.add(street.trim());
        if (locality != null && !locality.isBlank()) parts.add(locality.trim());
        if (landmark != null && !landmark.isBlank()) parts.add("Near " + landmark.trim());
        return String.join(", ", parts);
    }

    private BigDecimal[] forwardGeocode(
            String addressLine,
            String city,
            String district,
            String state,
            String pin,
            String country
    ) {
        List<String> queries = List.of(
                String.join(", ", nonBlankList(addressLine, city, state, pin, country)),
                String.join(", ", nonBlankList(city, district, state, pin, country)),
                String.join(", ", nonBlankList(pin, country))
        );

        for (String q : queries) {
            if (q.isBlank()) continue;
            List<AddressSuggestionDto> matches = autocompleteAddress(q, country);
            if (!matches.isEmpty()) {
                return new BigDecimal[]{matches.get(0).latitude(), matches.get(0).longitude()};
            }
        }
        return null;
    }

    private record NominatimPostcodeMeta(
            String locality,
            String city,
            String district,
            String state,
            BigDecimal latitude,
            BigDecimal longitude
    ) {}

    private NominatimPostcodeMeta fetchNominatimPostcodeMeta(String pin) {
        String url = String.format(
                "%s/search?postalcode=%s&country=India&format=jsonv2&addressdetails=1&limit=1&accept-language=en",
                nominatimBaseUrl,
                URLEncoder.encode(pin, StandardCharsets.UTF_8)
        );
        JsonNode arr = executeGetJson(url, Duration.ofSeconds(4));
        if (arr == null || !arr.isArray() || arr.isEmpty()) {
            return null;
        }
        JsonNode first = arr.get(0);
        JsonNode addr = first.path("address");
        String locality = firstNonBlank(addr, "suburb", "neighbourhood", "quarter", "village", "town");
        String city = firstNonBlank(addr, "city", "town", "municipality", "county", "state_district");
        String district = cleanDistrict(firstNonBlank(addr, "state_district", "county", "city"));
        String state = firstNonBlank(addr, "state");
        BigDecimal lat = parseDecimalSafe(first.path("lat").asText(null));
        BigDecimal lon = parseDecimalSafe(first.path("lon").asText(null));
        return new NominatimPostcodeMeta(locality, city, district, state, lat, lon);
    }

    private List<PostOfficeOptionDto> fetchFromZippopotam(String pin, NominatimPostcodeMeta nomMeta) {
        JsonNode root = executeGetJson(zippopotamBaseUrl + "/" + pin, Duration.ofSeconds(4));
        if (root == null || !root.has("places") || !root.get("places").isArray()) {
            return List.of();
        }
        List<PostOfficeOptionDto> list = new ArrayList<>();
        for (JsonNode place : root.get("places")) {
            String poName = place.path("place name").asText("").trim();
            if (poName.isBlank()) continue;
            String rawState = place.path("state").asText("").trim();
            String state = normalizeIndianStateDisplay(rawState, nomMeta != null ? nomMeta.state : "");
            String city = (nomMeta != null && !nomMeta.city.isBlank())
                    ? nomMeta.city
                    : inferCityFromStateOrPlace(poName, rawState);
            String district = (nomMeta != null && !nomMeta.district.isBlank())
                    ? nomMeta.district
                    : city;

            BigDecimal lat = parseDecimalSafe(place.path("latitude").asText(null));
            BigDecimal lon = parseDecimalSafe(place.path("longitude").asText(null));
            if ((lat == null || lon == null) && nomMeta != null) {
                lat = nomMeta.latitude;
                lon = nomMeta.longitude;
            }

            list.add(new PostOfficeOptionDto(
                    poName,
                    "Post Office",
                    poName,
                    city,
                    district,
                    state,
                    "India",
                    lat != null ? scaleCoord(lat) : null,
                    lon != null ? scaleCoord(lon) : null
            ));
        }
        return list;
    }

    private List<PostOfficeOptionDto> fetchFromIndiaPost(String pin, NominatimPostcodeMeta nomMeta) {
        JsonNode arr = executeGetJson(indiaPostBaseUrl + "/" + pin, Duration.ofSeconds(3));
        if (arr == null || !arr.isArray() || arr.isEmpty()) {
            return List.of();
        }
        JsonNode first = arr.get(0);
        if (!"Success".equalsIgnoreCase(first.path("Status").asText(""))
                || !first.has("PostOffice")
                || !first.get("PostOffice").isArray()) {
            return List.of();
        }
        List<PostOfficeOptionDto> list = new ArrayList<>();
        for (JsonNode po : first.get("PostOffice")) {
            String name = po.path("Name").asText("").trim();
            String branchType = po.path("BranchType").asText("Post Office").trim();
            String district = po.path("District").asText("").trim();
            String block = po.path("Block").asText("").trim();
            String state = po.path("State").asText("").trim();
            String city = (!block.isBlank() && !"NA".equalsIgnoreCase(block)) ? block : district;
            if (nomMeta != null && !nomMeta.city.isBlank()) {
                city = nomMeta.city;
            }
            list.add(new PostOfficeOptionDto(
                    name,
                    branchType,
                    name,
                    city,
                    district,
                    state,
                    "India",
                    nomMeta != null && nomMeta.latitude != null ? scaleCoord(nomMeta.latitude) : null,
                    nomMeta != null && nomMeta.longitude != null ? scaleCoord(nomMeta.longitude) : null
            ));
        }
        return list;
    }

    private JsonNode executeGetJson(String url, Duration timeout) {
        try {
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(timeout)
                    .header("User-Agent", USER_AGENT)
                    .header("Accept", "application/json")
                    .GET()
                    .build();
            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (res.statusCode() >= 200 && res.statusCode() < 300 && res.body() != null && !res.body().isBlank()) {
                return objectMapper.readTree(res.body());
            }
        } catch (Exception ex) {
            log.debug("Geolocation HTTP lookup non-200/timeout for {}: {}", url, ex.getMessage());
        }
        return null;
    }

    private static void validateCoordinates(BigDecimal lat, BigDecimal lng) {
        if (lat == null || lng == null) {
            throw new BadRequestException("Latitude and longitude are required.");
        }
        if (lat.compareTo(new BigDecimal("-90")) < 0 || lat.compareTo(new BigDecimal("90")) > 0
                || lng.compareTo(new BigDecimal("-180")) < 0 || lng.compareTo(new BigDecimal("180")) > 0) {
            throw new BadRequestException("Coordinates are out of valid geographic bounds.");
        }
    }

    private static boolean statesMatch(String supplied, String pinState) {
        if (supplied == null || supplied.isBlank() || pinState == null || pinState.isBlank()) {
            return true;
        }
        String a = canonicalState(supplied);
        String b = canonicalState(pinState);
        return a.equals(b) || a.contains(b) || b.contains(a);
    }

    private static String canonicalState(String s) {
        String low = s.trim().toLowerCase(Locale.ROOT).replaceAll("[^a-z]", "");
        return switch (low) {
            case "newdelhi", "nctofdelhi", "delhi" -> "delhi";
            case "orissa", "odisha" -> "odisha";
            case "pondicherry", "puducherry" -> "puducherry";
            case "uttaranchal", "uttarakhand" -> "uttarakhand";
            default -> low;
        };
    }

    private static String normalizeIndianStateDisplay(String zipState, String nomState) {
        if (nomState != null && !nomState.isBlank()) {
            return nomState;
        }
        if ("New Delhi".equalsIgnoreCase(zipState)) {
            return "Delhi";
        }
        return zipState;
    }

    private static String inferCityFromStateOrPlace(String poName, String rawState) {
        if ("New Delhi".equalsIgnoreCase(rawState) || "Delhi".equalsIgnoreCase(rawState)) {
            return "New Delhi";
        }
        return poName;
    }

    private static String cleanPincode(String raw) {
        if (raw == null) return "";
        String digits = raw.replaceAll("\\D", "");
        return digits.length() == 6 ? digits : raw.trim();
    }

    private static String cleanDistrict(String raw) {
        if (raw == null) return "";
        return raw.replaceAll("(?i)\\s+district$", "").trim();
    }

    private static String firstNonBlank(JsonNode node, String... keys) {
        if (node == null || node.isMissingNode()) return "";
        for (String k : keys) {
            JsonNode v = node.path(k);
            if (!v.isMissingNode() && !v.isNull() && !v.asText("").isBlank()) {
                return v.asText().trim();
            }
        }
        return "";
    }

    private static List<String> nonBlankList(String... items) {
        List<String> out = new ArrayList<>();
        for (String it : items) {
            if (it != null && !it.isBlank()) out.add(it.trim());
        }
        return out;
    }

    private static BigDecimal parseDecimalSafe(String raw) {
        if (raw == null || raw.isBlank()) return null;
        try {
            return new BigDecimal(raw.trim());
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private static BigDecimal scaleCoord(BigDecimal val) {
        return val.setScale(7, RoundingMode.HALF_UP);
    }

    private static String trimSlash(String url) {
        return url != null ? url.trim().replaceAll("/+$", "") : "";
    }
}

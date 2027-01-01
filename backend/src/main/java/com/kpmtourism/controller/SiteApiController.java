package com.kpmtourism.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.kpmtourism.model.*;
import com.kpmtourism.repository.*;
import jakarta.mail.internet.MimeMessage;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.*;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import com.lowagie.text.Document;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Duration;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.CompletableFuture;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api")
public class SiteApiController {

    private final SiteSettingsRepository settingsRepo;
    private final RoomOptionRepository roomRepo;
    private final ComplimentaryItemRepository compRepo;
    private final FacilityItemRepository facilityRepo;
    private final TourPackageRepository packageRepo;
    private final CustomTempleRepository templeRepo;
    private final BookingRequestRepository bookingRepo;
    private final MediaAssetRepository mediaRepo;
    private final PageViewRepository pageViewRepo;
    private final AdminMemberRepository memberRepo;
    private final ObjectMapper mapper;
    private final TransactionTemplate txTemplate;
    private final Object siteWriteLock = new Object();
    private volatile Map<String, Object> cachedSiteData = null;
    private volatile String activeResetOtp = null;
    private volatile long activeResetOtpExpiryMs = 0L;
    private volatile String activePinResetOtp = null;
    private volatile long activePinResetOtpExpiryMs = 0L;

    private record CachedMedia(byte[] data, MediaType mediaType) {}
    private final Map<Long, CachedMedia> mediaCache = Collections.synchronizedMap(
            new LinkedHashMap<>(16, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<Long, CachedMedia> eldest) {
                    return size() > 12;
                }
            }
    );

    private void invalidateSiteDataCache() {
        cachedSiteData = null;
    }

    @Value("${app.admin.username}")
    private String adminUsername;

    @Value("${app.admin.password}")
    private String adminPassword;

    @Value("${app.excel.feed-key:kpm-live-2026}")
    private String excelFeedKey;

    @Value("${app.whatsapp.webhook-url:}")
    private String whatsappWebhookUrl;

    @Value("${spring.mail.username:}")
    private String mailFrom;

    @Autowired(required = false)
    private JavaMailSender mailSender;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    public SiteApiController(
            SiteSettingsRepository settingsRepo,
            RoomOptionRepository roomRepo,
            ComplimentaryItemRepository compRepo,
            FacilityItemRepository facilityRepo,
            TourPackageRepository packageRepo,
            CustomTempleRepository templeRepo,
            BookingRequestRepository bookingRepo,
            MediaAssetRepository mediaRepo,
            PageViewRepository pageViewRepo,
            AdminMemberRepository memberRepo,
            ObjectMapper mapper,
            PlatformTransactionManager txManager) {
        this.settingsRepo = settingsRepo;
        this.roomRepo = roomRepo;
        this.compRepo = compRepo;
        this.facilityRepo = facilityRepo;
        this.packageRepo = packageRepo;
        this.templeRepo = templeRepo;
        this.bookingRepo = bookingRepo;
        this.mediaRepo = mediaRepo;
        this.pageViewRepo = pageViewRepo;
        this.memberRepo = memberRepo;
        this.mapper = mapper;
        this.txTemplate = new TransactionTemplate(txManager);
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "ok", "database", "oracle");
    }

    @GetMapping("/site-data")
    public ResponseEntity<Map<String, Object>> getSiteData() throws Exception {
        Map<String, Object> cached = cachedSiteData;
        if (cached != null) {
            return ResponseEntity.ok()
                    .cacheControl(CacheControl.noStore().mustRevalidate())
                    .header(HttpHeaders.PRAGMA, "no-cache")
                    .header(HttpHeaders.EXPIRES, "0")
                    .body(cached);
        }
        SiteSettings s = settingsRepo.findById(1L).orElse(new SiteSettings());

        List<String> villaSpecs = s.getVillaSpecsJson() != null
                ? mapper.readValue(s.getVillaSpecsJson(), new TypeReference<>() {})
                : List.of();
        Map<String, Object> darshan = s.getDarshanJson() != null
                ? mapper.readValue(s.getDarshanJson(), new TypeReference<>() {})
                : Map.of();
        Map<String, Object> contact = s.getContactJson() != null
                ? new LinkedHashMap<>(mapper.readValue(s.getContactJson(), new TypeReference<Map<String, Object>>() {}))
                : new LinkedHashMap<>();
        ensureMapEmbedQuery(contact);

        List<Map<String, Object>> rooms = new ArrayList<>();
        int roomIdx = 1;
        for (RoomOption r : roomRepo.findAllByOrderBySortOrderAsc()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", r.getCode() != null && !r.getCode().isBlank() ? r.getCode() : "room-" + r.getId());
            m.put("name", r.getName() != null && !r.getName().isBlank() ? r.getName() : "Room " + roomIdx);
            roomIdx++;
            m.put("capacity", r.getCapacity());
            m.put("guestsAvailable", !Boolean.FALSE.equals(r.getGuestsAvailable()));
            m.put("guestLimitEnabled", !Boolean.FALSE.equals(r.getGuestLimitEnabled()));
            m.put("acAvailable", !Boolean.FALSE.equals(r.getAcAvailable()));
            m.put("nonAcAvailable", !Boolean.FALSE.equals(r.getNonAcAvailable()));
            m.put("availability", r.getAvailability() != null ? r.getAvailability() : "Available");
            m.put("acPrice", r.getAcPrice());
            m.put("nonAcPrice", r.getNonAcPrice());
            m.put("offer", r.getOffer() != null ? r.getOffer() : "");
            m.put("description", r.getDescription());
            if (r.getPhotosJson() != null) {
                m.put("photos", mapper.readValue(r.getPhotosJson(), new TypeReference<List<String>>() {}));
            }
            rooms.add(m);
        }

        List<Map<String, Object>> comps = compRepo.findAllByOrderBySortOrderAsc().stream().map(c -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", "comp-" + c.getId());
            m.put("label", c.getLabel());
            m.put("included", Boolean.TRUE.equals(c.getIncludedByDefault()));
            return m;
        }).toList();

        List<Map<String, Object>> facilities = facilityRepo.findAllByOrderBySortOrderAsc().stream().map(f -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("name", f.getName());
            m.put("icon", f.getIconPath());
            return m;
        }).toList();

        List<Map<String, Object>> packages = new ArrayList<>();
        for (TourPackage p : packageRepo.findAllByOrderBySortOrderAsc()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", p.getCode() != null && !p.getCode().isBlank() ? p.getCode() : "pkg-" + p.getId());
            m.put("tag", p.getTag());
            m.put("name", p.getName());
            m.put("summary", p.getSummary());
            m.put("duration", p.getDuration());
            m.put("image", p.getImagePath());
            m.put("temples", p.getTemplesJson() != null ? mapper.readValue(p.getTemplesJson(), new TypeReference<List<Object>>() {}) : List.of());
            m.put("inclusions", p.getInclusionsJson() != null ? mapper.readValue(p.getInclusionsJson(), new TypeReference<List<String>>() {}) : List.of());
            m.put("price", p.getPrice());
            m.put("unit", p.getUnit());
            m.put("buttonStyle", p.getButtonStyle());
            m.put("fixedTemples", Boolean.TRUE.equals(p.getFixedTemples()));
            m.put("allowCustomTemples", Boolean.TRUE.equals(p.getAllowCustomTemples()));
            packages.add(m);
        }

        List<Map<String, Object>> temples = templeRepo.findAllByOrderBySortOrderAsc().stream().map(t -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("name", t.getName());
            m.put("defaultSelected", Boolean.TRUE.equals(t.getDefaultSelected()));
            return m;
        }).toList();

        int totalRooms = Math.max(1, rooms.size());
        int bookedRooms = (int) rooms.stream()
                .filter(m -> "Unavailable".equalsIgnoreCase(String.valueOf(m.get("availability"))))
                .count();
        int availableRooms = Math.max(0, totalRooms - bookedRooms);

        Map<String, Object> residency = new LinkedHashMap<>();
        residency.put("eyebrow", s.getResidencyEyebrow());
        residency.put("subtitle", s.getResidencySubtitle());
        residency.put("villaTitle", s.getVillaTitle());
        residency.put("villaSpecs", villaSpecs);
        residency.put("totalRooms", totalRooms);
        residency.put("onlineBookedRooms", bookedRooms);
        residency.put("offlineBookedRooms", s.getOfflineBookedRooms() != null ? s.getOfflineBookedRooms() : 0);
        residency.put("availableRooms", availableRooms);
        residency.put("roomOptions", rooms);
        residency.put("complimentaryItems", comps);
        residency.put("facilities", facilities);
        Map<String, Object> siteTexts = new LinkedHashMap<>();
        Object transportOptions = null;
        Object masterTemples = null;
        Object silkSareeOption = null;
        Object bookingAlerts = null;
        Object paymentSettings = null;
        Map<String, Object> safeSecurity = null;
        Map<String, List<String>> bookedDatesByRoom = new LinkedHashMap<>();
        if (s.getResidencyExtrasJson() != null) {
            Map<String, Object> extras = mapper.readValue(s.getResidencyExtrasJson(), new TypeReference<>() {});
            if (extras.containsKey("masterBenefits")) residency.put("masterBenefits", extras.get("masterBenefits"));
            if (extras.containsKey("masterComplimentary")) residency.put("masterComplimentary", extras.get("masterComplimentary"));
            if (extras.containsKey("roomAddons")) residency.put("roomAddons", extras.get("roomAddons"));
            if (extras.containsKey("roomMedia")) residency.put("roomMedia", extras.get("roomMedia"));
            if (extras.containsKey("roomMediaByRoom")) residency.put("roomMediaByRoom", extras.get("roomMediaByRoom"));
            if (extras.containsKey("scheduledOffersByRoom")) residency.put("scheduledOffersByRoom", extras.get("scheduledOffersByRoom"));
            if (extras.containsKey("fieldLocks")) residency.put("fieldLocks", extras.get("fieldLocks"));
            if (extras.containsKey("fieldLockPin")) residency.put("fieldLockPin", extras.get("fieldLockPin"));
            if (extras.containsKey("transportOptions")) transportOptions = extras.get("transportOptions");
            if (extras.containsKey("masterTemples")) masterTemples = extras.get("masterTemples");
            if (extras.containsKey("silkSareeOption")) silkSareeOption = extras.get("silkSareeOption");
            if (extras.get("bookingAlerts") instanceof Map<?, ?> rawBa) {
                Map<String, Object> safeBa = new LinkedHashMap<>();
                rawBa.forEach((k, v) -> safeBa.put(String.valueOf(k), v));
                Object rawMetaTok = safeBa.remove("metaToken");
                safeBa.put("metaTokenConfigured", rawMetaTok != null && !String.valueOf(rawMetaTok).isBlank());
                bookingAlerts = safeBa;
            } else if (extras.containsKey("bookingAlerts")) {
                bookingAlerts = extras.get("bookingAlerts");
            }
            if (extras.get("paymentSettings") instanceof Map<?, ?> rawPs) {
                Map<String, Object> safePs = new LinkedHashMap<>();
                rawPs.forEach((k, v) -> safePs.put(String.valueOf(k), v));
                Object rawSecret = safePs.remove("razorpayKeySecret");
                safePs.put("razorpaySecretConfigured", rawSecret != null && !String.valueOf(rawSecret).isBlank());
                Object rawPhonepeSecret = safePs.remove("phonepeClientSecret");
                safePs.put("phonepeSecretConfigured", rawPhonepeSecret != null && !String.valueOf(rawPhonepeSecret).isBlank());
                paymentSettings = safePs;
            } else if (extras.containsKey("paymentSettings")) {
                paymentSettings = extras.get("paymentSettings");
            }
            if (extras.get("security") instanceof Map<?, ?> secMap) {
                safeSecurity = new LinkedHashMap<>();
                final Map<String, Object> secOut = safeSecurity;
                secMap.forEach((k, v) -> {
                    String key = String.valueOf(k);
                    if ("adminPassword".equals(key)) {
                        secOut.put("hasCustomPassword", v != null && !String.valueOf(v).isBlank());
                    } else if (!"adminUsername".equals(key) && !"adminEmail".equals(key)) {
                        secOut.put(key, v);
                    }
                });
            }
            if (extras.get("bookedDatesByRoom") instanceof Map<?, ?> bd) {
                bd.forEach((k, v) -> {
                    if (v instanceof List<?> list) {
                        List<String> dates = list.stream().map(String::valueOf).filter(d -> !d.isBlank()).distinct().collect(java.util.stream.Collectors.toCollection(ArrayList::new));
                        bookedDatesByRoom.put(String.valueOf(k), dates);
                    }
                });
            }
            if (extras.get("siteTexts") instanceof Map<?, ?> st) {
                st.forEach((k, v) -> siteTexts.put(String.valueOf(k), v));
            }
        }
        // Merge active online bookings' preferredDate into bookedDatesByRoom automatically
        bookingRepo.findAllByOrderByCreatedAtDesc().stream()
                .filter(b -> "RESIDENCY".equalsIgnoreCase(b.getBookingType()))
                .filter(b -> !"Cancelled".equalsIgnoreCase(b.getStatus()) && !"Completed".equalsIgnoreCase(b.getStatus()))
                .filter(b -> b.getRoomId() != null && !b.getRoomId().isBlank() && b.getPreferredDate() != null && !b.getPreferredDate().isBlank())
                .forEach(b -> {
                    List<String> stayDates = extractStayDates(b.getPreferredDate(), b.getNotes());
                    for (String code : b.getRoomId().split(",")) {
                        String cleanCode = code.trim();
                        if (!cleanCode.isBlank()) {
                            List<String> target = bookedDatesByRoom.computeIfAbsent(cleanCode, k -> new ArrayList<>());
                            target.addAll(stayDates);
                        }
                    }
                });
        bookedDatesByRoom.replaceAll((k, v) -> v.stream().distinct().sorted().toList());
        residency.put("bookedDatesByRoom", bookedDatesByRoom);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("residency", residency);
        result.put("siteTexts", siteTexts);
        result.put("darshan", darshan);
        result.put("packages", packages);
        result.put("customTemples", temples);
        result.put("contact", contact);
        if (transportOptions != null) result.put("transportOptions", transportOptions);
        if (masterTemples != null) result.put("masterTemples", masterTemples);
        if (silkSareeOption != null) result.put("silkSareeOption", silkSareeOption);
        if (bookingAlerts != null) result.put("bookingAlerts", bookingAlerts);
        if (paymentSettings != null) result.put("paymentSettings", paymentSettings);
        if (safeSecurity != null && !safeSecurity.isEmpty()) result.put("security", safeSecurity);
        if (s != null && s.getSyncedDefaultJson() != null && !s.getSyncedDefaultJson().isBlank()) {
            try {
                Map<String, Object> snap = mapper.readValue(s.getSyncedDefaultJson(), new TypeReference<>() {});
                String syncedAt = strVal(snap.get("syncedAt"));
                if (!syncedAt.isBlank()) result.put("syncedDefaultAt", syncedAt);
            } catch (Exception ignored) {
            }
        }
        cachedSiteData = Collections.unmodifiableMap(result);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore().mustRevalidate())
                .header(HttpHeaders.PRAGMA, "no-cache")
                .header(HttpHeaders.EXPIRES, "0")
                .body(result);
    }

    private Map<String, Object> getStoredPaymentSettings() {
        Optional<SiteSettings> opt = settingsRepo.findById(1L);
        if (opt.isEmpty() || opt.get().getResidencyExtrasJson() == null) {
            return Collections.emptyMap();
        }
        try {
            Map<String, Object> extras = mapper.readValue(opt.get().getResidencyExtrasJson(), new TypeReference<>() {});
            if (extras.get("paymentSettings") instanceof Map<?, ?> rawPs) {
                Map<String, Object> ps = new LinkedHashMap<>();
                rawPs.forEach((k, v) -> ps.put(String.valueOf(k), v));
                return ps;
            }
        } catch (Exception ignored) {
        }
        return Collections.emptyMap();
    }

    private String hmacSha256Hex(String data, String secret) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] digest = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder(digest.length * 2);
        for (byte b : digest) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }

    private String verifyRazorpayPaymentOnServer(Map<?, ?> pv, Map<String, Object> ps) {
        String keyId = strVal(ps.get("razorpayKeyId"));
        String keySecret = strVal(ps.get("razorpayKeySecret"));
        if (keyId.isBlank() || keySecret.isBlank()) {
            return "Razorpay API Key ID and Key Secret are not configured on the server.";
        }
        String orderId = strVal(pv.get("razorpay_order_id"));
        String paymentId = strVal(pv.get("razorpay_payment_id"));
        String signature = strVal(pv.get("razorpay_signature"));
        long expectedAmountPaise = 0L;
        try {
            if (pv.get("amountPaise") != null) {
                expectedAmountPaise = Long.parseLong(String.valueOf(pv.get("amountPaise")));
            }
        } catch (Exception ignored) {
        }
        if (orderId.isBlank() || paymentId.isBlank() || signature.isBlank()) {
            return "Incomplete payment verification details.";
        }
        try {
            String expectedSig = hmacSha256Hex(orderId + "|" + paymentId, keySecret);
            boolean sigValid = MessageDigest.isEqual(
                    expectedSig.getBytes(StandardCharsets.UTF_8),
                    signature.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8)
            );
            if (!sigValid) {
                return "Invalid Razorpay payment signature.";
            }

            String basicAuth = Base64.getEncoder()
                    .encodeToString((keyId + ":" + keySecret).getBytes(StandardCharsets.UTF_8));
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.razorpay.com/v1/payments/" + URLEncoder.encode(paymentId, StandardCharsets.UTF_8)))
                    .timeout(Duration.ofSeconds(12))
                    .header("Authorization", "Basic " + basicAuth)
                    .GET()
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                return "Could not verify payment with Razorpay (" + resp.statusCode() + ").";
            }
            Map<String, Object> paymentObj = mapper.readValue(resp.body(), new TypeReference<>() {});
            String rzpStatus = strVal(paymentObj.get("status"));
            String rzpOrderId = strVal(paymentObj.get("order_id"));
            long rzpAmount = paymentObj.get("amount") != null ? Long.parseLong(String.valueOf(paymentObj.get("amount"))) : 0L;

            if (!"captured".equalsIgnoreCase(rzpStatus) && !"authorized".equalsIgnoreCase(rzpStatus)) {
                return "Payment is not completed (status: " + (rzpStatus.isBlank() ? "unknown" : rzpStatus) + ").";
            }
            if (!orderId.equals(rzpOrderId)) {
                return "Payment order ID mismatch.";
            }
            if (expectedAmountPaise > 0 && rzpAmount < expectedAmountPaise) {
                return "Paid amount does not match booking amount.";
            }
            return null;
        } catch (Exception e) {
            return "Payment verification error: " + e.getMessage();
        }
    }

    private String getPhonepeBaseUrl(Map<String, Object> ps) {
        String env = strVal(ps.get("phonepeEnv"));
        return "SANDBOX".equalsIgnoreCase(env)
                ? "https://api-preprod.phonepe.com/apis/pg-sandbox"
                : "https://api.phonepe.com/apis/pg";
    }

    private String getPhonepeAuthUrl(Map<String, Object> ps) {
        String env = strVal(ps.get("phonepeEnv"));
        return "SANDBOX".equalsIgnoreCase(env)
                ? "https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token"
                : "https://api.phonepe.com/apis/identity-manager/v1/oauth/token";
    }

    private String fetchPhonepeAccessToken(Map<String, Object> ps) throws Exception {
        String clientId = strVal(ps.get("phonepeClientId"));
        String clientSecret = strVal(ps.get("phonepeClientSecret"));
        String clientVersion = strVal(ps.get("phonepeClientVersion"));
        if (clientVersion.isBlank()) clientVersion = "1";
        if (clientId.isBlank() || clientSecret.isBlank()) {
            throw new IllegalStateException("PhonePe Client ID and Client Secret are not configured on the server.");
        }
        String formBody = "client_id=" + URLEncoder.encode(clientId, StandardCharsets.UTF_8)
                + "&client_secret=" + URLEncoder.encode(clientSecret, StandardCharsets.UTF_8)
                + "&client_version=" + URLEncoder.encode(clientVersion, StandardCharsets.UTF_8)
                + "&grant_type=client_credentials";
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(getPhonepeAuthUrl(ps)))
                .timeout(Duration.ofSeconds(12))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(formBody))
                .build();
        HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new IllegalStateException("PhonePe authentication failed (" + resp.statusCode() + "). Check Client ID, Secret & Version.");
        }
        Map<String, Object> tokenObj = mapper.readValue(resp.body(), new TypeReference<>() {});
        String token = strVal(tokenObj.get("access_token"));
        if (token.isBlank()) {
            throw new IllegalStateException("PhonePe did not return an access token.");
        }
        return token;
    }

    private String verifyPhonepePaymentOnServer(Map<?, ?> pv, Map<String, Object> ps) {
        String merchantOrderId = strVal(pv.get("merchantOrderId"));
        long expectedAmountPaise = 0L;
        try {
            if (pv.get("amountPaise") != null) {
                expectedAmountPaise = Long.parseLong(String.valueOf(pv.get("amountPaise")));
            }
        } catch (Exception ignored) {
        }
        if (merchantOrderId.isBlank()) {
            return "Incomplete PhonePe payment verification details.";
        }
        try {
            String token = fetchPhonepeAccessToken(ps);
            String statusUrl = getPhonepeBaseUrl(ps) + "/checkout/v2/order/"
                    + URLEncoder.encode(merchantOrderId, StandardCharsets.UTF_8) + "/status?details=true";
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(statusUrl))
                    .timeout(Duration.ofSeconds(12))
                    .header("Content-Type", "application/json")
                    .header("Authorization", "O-Bearer " + token)
                    .GET()
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                return "Could not verify payment with PhonePe (" + resp.statusCode() + ").";
            }
            Map<String, Object> statusObj = mapper.readValue(resp.body(), new TypeReference<>() {});
            String state = strVal(statusObj.get("state"));
            long paidAmount = statusObj.get("amount") != null ? Long.parseLong(String.valueOf(statusObj.get("amount"))) : 0L;

            if (!"COMPLETED".equalsIgnoreCase(state)) {
                return "PhonePe payment is not completed (status: " + (state.isBlank() ? "unknown" : state) + ").";
            }
            if (expectedAmountPaise > 0 && paidAmount < expectedAmountPaise) {
                return "Paid amount does not match booking amount.";
            }
            return null;
        } catch (Exception e) {
            return "PhonePe verification error: " + e.getMessage();
        }
    }

    @PostMapping("/payments/phonepe/create-order")
    public ResponseEntity<?> createPhonepeOrder(@RequestBody Map<String, Object> body) {
        Map<String, Object> ps = getStoredPaymentSettings();
        String clientId = strVal(ps.get("phonepeClientId"));
        String clientSecret = strVal(ps.get("phonepeClientSecret"));
        if (clientId.isBlank() || clientSecret.isBlank()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "PhonePe Client ID and Client Secret must be saved in Admin Payment Settings first."));
        }
        long amountPaise = 0L;
        try {
            if (body.get("amountPaise") != null) {
                amountPaise = Long.parseLong(String.valueOf(body.get("amountPaise")));
            }
        } catch (Exception ignored) {
        }
        if (amountPaise < 100L) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "Invalid payment amount."));
        }
        String redirectBaseUrl = strVal(body.get("redirectBaseUrl"));
        if (redirectBaseUrl.isBlank()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "Redirect URL is missing."));
        }
        String merchantOrderId = "KPM_" + System.currentTimeMillis() + "_" + (1000 + (int) (Math.random() * 9000));
        String sep = redirectBaseUrl.contains("?") ? "&" : "?";
        String finalRedirectUrl = redirectBaseUrl + sep + "phonepeOrderId=" + URLEncoder.encode(merchantOrderId, StandardCharsets.UTF_8);
        String experience = strVal(body.get("experience"));
        if (experience.isBlank()) experience = "Booking Payment";

        try {
            String token = fetchPhonepeAccessToken(ps);
            Map<String, Object> merchantUrls = new LinkedHashMap<>();
            merchantUrls.put("redirectUrl", finalRedirectUrl);

            Map<String, Object> paymentFlow = new LinkedHashMap<>();
            paymentFlow.put("type", "PG_CHECKOUT");
            paymentFlow.put("message", experience);
            paymentFlow.put("merchantUrls", merchantUrls);

            Map<String, Object> payReq = new LinkedHashMap<>();
            payReq.put("merchantOrderId", merchantOrderId);
            payReq.put("amount", amountPaise);
            payReq.put("expireAfter", 1200);
            payReq.put("paymentFlow", paymentFlow);

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(getPhonepeBaseUrl(ps) + "/checkout/v2/pay"))
                    .timeout(Duration.ofSeconds(12))
                    .header("Content-Type", "application/json")
                    .header("Authorization", "O-Bearer " + token)
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(payReq)))
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                        .body(Map.of("error", "PhonePe checkout creation failed (" + resp.statusCode() + "). Check your PhonePe credentials."));
            }
            Map<String, Object> created = mapper.readValue(resp.body(), new TypeReference<>() {});
            String redirectUrl = strVal(created.get("redirectUrl"));
            if (redirectUrl.isBlank()) {
                return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                        .body(Map.of("error", "PhonePe did not return a payment redirect URL."));
            }
            return ResponseEntity.ok(Map.of(
                    "orderId", merchantOrderId,
                    "redirectUrl", redirectUrl,
                    "amount", amountPaise
            ));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("error", "Unable to reach PhonePe: " + e.getMessage()));
        }
    }

    @PostMapping("/payments/razorpay/create-order")
    public ResponseEntity<?> createRazorpayOrder(@RequestBody Map<String, Object> body) {
        Map<String, Object> ps = getStoredPaymentSettings();
        String keyId = strVal(ps.get("razorpayKeyId"));
        String keySecret = strVal(ps.get("razorpayKeySecret"));
        if (keyId.isBlank() || keySecret.isBlank()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "Razorpay Key ID and Key Secret must be saved in Admin Payment Settings first."));
        }
        long amountPaise = 0L;
        try {
            if (body.get("amountPaise") != null) {
                amountPaise = Long.parseLong(String.valueOf(body.get("amountPaise")));
            }
        } catch (Exception ignored) {
        }
        if (amountPaise < 100L) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "Invalid payment amount."));
        }
        String currency = strVal(body.get("currency"));
        if (currency.isBlank()) currency = "INR";
        try {
            Map<String, Object> orderReq = new LinkedHashMap<>();
            orderReq.put("amount", amountPaise);
            orderReq.put("currency", currency);
            orderReq.put("receipt", "kpm_" + System.currentTimeMillis());

            String basicAuth = Base64.getEncoder()
                    .encodeToString((keyId + ":" + keySecret).getBytes(StandardCharsets.UTF_8));
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.razorpay.com/v1/orders"))
                    .timeout(Duration.ofSeconds(12))
                    .header("Authorization", "Basic " + basicAuth)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(orderReq)))
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                        .body(Map.of("error", "Razorpay order creation failed (" + resp.statusCode() + "). Check your Key ID & Secret."));
            }
            Map<String, Object> created = mapper.readValue(resp.body(), new TypeReference<>() {});
            String orderId = strVal(created.get("id"));
            if (orderId.isBlank()) {
                return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                        .body(Map.of("error", "Razorpay did not return an order ID."));
            }
            return ResponseEntity.ok(Map.of(
                    "orderId", orderId,
                    "amount", amountPaise,
                    "currency", currency,
                    "keyId", keyId
            ));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("error", "Unable to reach Razorpay: " + e.getMessage()));
        }
    }

    @PostMapping("/bookings")
    public ResponseEntity<?> createBooking(@RequestBody Map<String, Object> body) {
        String paymentMode = strVal(body.get("paymentMode"));
        Object rawVerification = body.get("paymentVerification");
        Map<String, Object> ps = getStoredPaymentSettings();
        boolean hasRazorpay = !strVal(ps.get("razorpayKeyId")).isBlank() && !strVal(ps.get("razorpayKeySecret")).isBlank();
        boolean hasPhonepe = !strVal(ps.get("phonepeClientId")).isBlank() && !strVal(ps.get("phonepeClientSecret")).isBlank();
        boolean gatewayConfigured = hasRazorpay || hasPhonepe;
        boolean paymentEnabled = ps.get("enabled") == null || Boolean.TRUE.equals(ps.get("enabled"));

        if ("phonepe".equalsIgnoreCase(paymentMode)) {
            if (!(rawVerification instanceof Map<?, ?> pv)) {
                return ResponseEntity.status(HttpStatus.PAYMENT_REQUIRED)
                        .body(Map.of("error", "PhonePe payment verification details are missing. Booking not confirmed."));
            }
            String err = verifyPhonepePaymentOnServer(pv, ps);
            if (err != null) {
                return ResponseEntity.status(HttpStatus.PAYMENT_REQUIRED)
                        .body(Map.of("error", err));
            }
        } else if ("razorpay".equalsIgnoreCase(paymentMode) || rawVerification instanceof Map<?, ?>) {
            if (!(rawVerification instanceof Map<?, ?> pv)) {
                return ResponseEntity.status(HttpStatus.PAYMENT_REQUIRED)
                        .body(Map.of("error", "Payment verification details are missing. Booking not confirmed."));
            }
            String err = verifyRazorpayPaymentOnServer(pv, ps);
            if (err != null) {
                return ResponseEntity.status(HttpStatus.PAYMENT_REQUIRED)
                        .body(Map.of("error", err));
            }
        } else if (paymentEnabled && gatewayConfigured && !"property".equalsIgnoreCase(paymentMode)) {
            return ResponseEntity.status(HttpStatus.PAYMENT_REQUIRED)
                    .body(Map.of("error", "Online payment verification is required before confirming this booking."));
        }

        synchronized (siteWriteLock) {
            return txTemplate.execute(status -> {
                String bookingType = String.valueOf(body.getOrDefault("bookingType", "TOUR"));
                int requestedRooms = intVal(body.get("roomCount"), 1);
                String roomId = body.get("roomId") != null ? String.valueOf(body.get("roomId")).trim() : "";
                String preferredDate = strVal(body.get("date"));

                if ("RESIDENCY".equalsIgnoreCase(bookingType)) {
                    List<RoomOption> allRooms = roomRepo.findAllByOrderBySortOrderAsc();
                    List<String> rawCodes = new ArrayList<>();
                    if (!roomId.isBlank()) {
                        for (String part : roomId.split(",")) {
                            String trimmed = part.trim();
                            if (!trimmed.isBlank()) rawCodes.add(trimmed);
                        }
                    }
                    List<RoomOption> targetRooms = new ArrayList<>();
                    for (String code : rawCodes) {
                        RoomOption found = allRooms.stream()
                                .filter(r -> code.equalsIgnoreCase(r.getCode()))
                                .findFirst()
                                .orElse(null);
                        if (found != null && targetRooms.stream().noneMatch(tr -> tr.getCode().equalsIgnoreCase(found.getCode()))) {
                            targetRooms.add(found);
                        }
                    }
                    if (targetRooms.isEmpty()) {
                        RoomOption fallback = allRooms.stream()
                                .filter(r -> !"Unavailable".equalsIgnoreCase(r.getAvailability()))
                                .findFirst()
                                .orElse(null);
                        if (fallback != null) targetRooms.add(fallback);
                    }
                    if (targetRooms.isEmpty() || targetRooms.stream().anyMatch(r -> "Unavailable".equalsIgnoreCase(r.getAvailability()))) {
                        return ResponseEntity.status(HttpStatus.CONFLICT)
                                .body(Map.of("error", "One or more selected rooms are unavailable or already booked"));
                    }
                    Set<String> requestedDates = new LinkedHashSet<>(extractStayDates(preferredDate, strRaw(body.get("notes"))));
                    List<BookingRequest> activeResBookings = !requestedDates.isEmpty()
                            ? bookingRepo.findAllByOrderByCreatedAtDesc().stream()
                                .filter(b -> "RESIDENCY".equalsIgnoreCase(b.getBookingType()))
                                .filter(b -> !"Cancelled".equalsIgnoreCase(b.getStatus()) && !"Completed".equalsIgnoreCase(b.getStatus()))
                                .filter(b -> b.getRoomId() != null && !b.getRoomId().isBlank())
                                .toList()
                            : List.of();
                    for (RoomOption tr : targetRooms) {
                        final String code = tr.getCode();
                        boolean dateAlreadyBooked = activeResBookings.stream()
                                .filter(b -> Arrays.stream(b.getRoomId().split(",")).map(String::trim).anyMatch(code::equalsIgnoreCase))
                                .anyMatch(b -> extractStayDates(b.getPreferredDate(), b.getNotes()).stream().anyMatch(requestedDates::contains));
                        if (dateAlreadyBooked) {
                            return ResponseEntity.status(HttpStatus.CONFLICT)
                                    .body(Map.of("error", tr.getName() + " is already booked for one or more selected stay dates"));
                        }
                    }
                    roomId = targetRooms.stream().map(RoomOption::getCode).collect(java.util.stream.Collectors.joining(","));
                    requestedRooms = targetRooms.size();
                }

                BookingRequest req = new BookingRequest();
                req.setBookingType(bookingType);
                req.setRoomCount(requestedRooms);
                req.setRoomId(roomId.isBlank() ? null : roomId);
                req.setRoomName(strVal(body.get("roomName")));
                req.setAcMode(strVal(body.get("acMode")));
                req.setAddons(strVal(body.get("addons")));
                req.setEstimatedTotal(strVal(body.get("estimatedTotal")));
                req.setExperience(String.valueOf(body.getOrDefault("experience", "General Booking")));
                req.setCustomerName(String.valueOf(body.getOrDefault("name", "")));
                req.setPhone(String.valueOf(body.getOrDefault("phone", "")));
                req.setPreferredDate(String.valueOf(body.getOrDefault("date", "")));
                req.setGuestCount(intVal(body.get("guests"), 1));
                req.setNotes(String.valueOf(body.getOrDefault("notes", "")));
                req.setAadhaarPhotoUrl(strVal(body.get("aadhaarPhotoUrl")));
                req.setStatus("Confirmed");
                BookingRequest saved = bookingRepo.save(req);
                invalidateSiteDataCache();
                CompletableFuture.runAsync(() -> dispatchBookingAlerts(saved));
                return ResponseEntity.status(HttpStatus.CREATED).body(saved);
            });
        }
    }

    @PostMapping("/bookings/payment-failed-alert")
    public ResponseEntity<Map<String, Object>> paymentFailedAlert(@RequestBody Map<String, Object> body) {
        String name = strVal(body.get("name"));
        String phone = strVal(body.get("phone"));
        String email = strVal(body.get("email"));
        String experience = strVal(body.get("experience"));
        String amount = strVal(body.get("amount"));
        String method = strVal(body.get("paymentMethod"));
        String reason = strVal(body.get("reason"));
        String errorCode = strVal(body.get("errorCode"));
        String paymentId = strVal(body.get("paymentId"));
        String orderId = strVal(body.get("orderId"));

        CompletableFuture.runAsync(() -> dispatchPaymentFailedAlerts(
                name, phone, email, experience, amount, method, reason, errorCode, paymentId, orderId));
        return ResponseEntity.ok(Map.of("notified", true));
    }

    @SuppressWarnings("unchecked")
    private void dispatchPaymentFailedAlerts(
            String name, String phone, String email, String experience,
            String amount, String method, String reason, String errorCode,
            String paymentId, String orderId) {
        try {
            SiteSettings s = settingsRepo.findById(1L).orElse(null);
            Map<String, Object> extras = (s != null && s.getResidencyExtrasJson() != null)
                    ? mapper.readValue(s.getResidencyExtrasJson(), new TypeReference<>() {})
                    : Map.of();
            Object rawAlerts = extras.get("bookingAlerts");
            Map<?, ?> alerts = rawAlerts instanceof Map<?, ?> m ? m : Map.of();
            boolean waEnabled = Boolean.TRUE.equals(alerts.get("whatsappEnabled"));
            boolean emailEnabled = Boolean.TRUE.equals(alerts.get("emailEnabled"));

            String refLine = (!paymentId.isBlank() ? "Payment Ref: " + paymentId : "")
                    + (!orderId.isBlank() ? (!paymentId.isBlank() ? " | " : "") + "Order ID: " + orderId : "");
            String msgText = "Payment Failed Alert"
                    + "\nName: " + (name.isBlank() ? "-" : name)
                    + "\nPhone: " + (phone.isBlank() ? "-" : phone)
                    + "\nBooking: " + (experience.isBlank() ? "Booking" : experience)
                    + (!amount.isBlank() ? "\nAmount: " + amount : "")
                    + (!method.isBlank() ? "\nMethod: " + method : "")
                    + "\nReason: " + (reason.isBlank() ? "Payment failed" : reason)
                    + (!errorCode.isBlank() ? " (" + errorCode + ")" : "")
                    + (!refLine.isBlank() ? "\n" + refLine : "");

            if (waEnabled && alerts.get("whatsappNumbers") instanceof List<?> numbers) {
                for (Object item : numbers) {
                    if (item instanceof Map<?, ?> m && !Boolean.FALSE.equals(m.get("enabled"))) {
                        String num = strVal(m.get("number"));
                        String apiKey = strVal(m.get("apiKey"));
                        if (!num.isEmpty() && !apiKey.isEmpty()) {
                            sendCallMeBotWhatsApp(num, apiKey, msgText);
                        }
                    }
                }
            }

            if (mailSender != null && mailFrom != null && !mailFrom.isBlank()) {
                Set<String> recipients = new LinkedHashSet<>();
                if (!email.isBlank() && email.contains("@")) recipients.add(email);
                if (emailEnabled && alerts.get("emailIds") instanceof List<?> emailIds) {
                    for (Object item : emailIds) {
                        if (item instanceof Map<?, ?> m && !Boolean.FALSE.equals(m.get("enabled"))) {
                            String em = strVal(m.get("email"));
                            if (!em.isBlank() && em.contains("@")) recipients.add(em);
                        }
                    }
                }
                if (!recipients.isEmpty()) {
                    SimpleMailMessage mail = new SimpleMailMessage();
                    mail.setFrom(mailFrom);
                    mail.setTo(recipients.toArray(new String[0]));
                    mail.setSubject("Payment Failed — " + (experience.isBlank() ? "Booking" : experience) + " | Srinivasa Residency");
                    mail.setText("Dear " + (name.isBlank() ? "Guest" : name) + ",\n\n"
                            + "Your recent payment attempt was not completed.\n\n"
                            + msgText
                            + "\n\nIf any amount was debited from your account, it will be automatically refunded within 5–7 business days. "
                            + "Please quote the Payment Reference ID above if you contact our support team.\n\n"
                            + "Regards,\nSrinivasa Residency & Kanchi Tours");
                    mailSender.send(mail);
                }
            }
        } catch (Exception e) {
            System.err.println("[PAYMENT FAILED ALERT][ERROR] " + e.getMessage());
        }
    }

    @PostMapping("/admin/login")
    public ResponseEntity<Map<String, Object>> adminLogin(@RequestBody Map<String, String> creds) {
        String u = creds.getOrDefault("username", "").trim();
        String p = creds.getOrDefault("password", "");
        if (isValidAdminUsername(u) && getEffectiveAdminPassword().equals(p)) {
            return ResponseEntity.ok(Map.of("authenticated", true, "role", "ADMIN"));
        }
        Optional<AdminMember> memberOpt = u.isBlank() ? Optional.empty() : memberRepo.findByMemberIdIgnoreCase(u);
        if (memberOpt.isPresent()) {
            AdminMember m = memberOpt.get();
            if (m.isActive() && p.equals(m.getPassword())) {
                m.setLastLoginAt(java.time.Instant.now());
                memberRepo.save(m);
                return ResponseEntity.ok(Map.of(
                        "authenticated", true,
                        "role", "MEMBER",
                        "memberId", m.getMemberId(),
                        "name", m.getName() != null ? m.getName() : ""
                ));
            }
        }
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("authenticated", false));
    }

    private String generateDefaultMemberPassword() {
        String chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        java.security.SecureRandom rnd = new java.security.SecureRandom();
        StringBuilder sb = new StringBuilder("Kpm@");
        for (int i = 0; i < 4; i++) {
            sb.append(chars.charAt(rnd.nextInt(chars.length())));
        }
        return sb.toString();
    }

    private Map<String, Object> toMemberSummary(AdminMember m) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", m.getId());
        map.put("memberId", m.getMemberId());
        map.put("name", m.getName() != null ? m.getName() : "");
        map.put("active", m.isActive());
        map.put("createdAt", m.getCreatedAt() != null ? m.getCreatedAt().toString() : null);
        map.put("lastLoginAt", m.getLastLoginAt() != null ? m.getLastLoginAt().toString() : null);
        return map;
    }

    @GetMapping("/admin/members")
    public ResponseEntity<?> listAdminMembers(@RequestHeader(value = "Authorization", required = false) String authHeader) {
        if (!isPrimaryAdminAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Only primary Admin can manage members."));
        }
        List<Map<String, Object>> list = memberRepo.findAllByOrderByCreatedAtDesc().stream()
                .map(this::toMemberSummary)
                .toList();
        return ResponseEntity.ok(list);
    }

    @PostMapping("/admin/members")
    public ResponseEntity<?> createAdminMember(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody(required = false) Map<String, String> body) {
        if (!isPrimaryAdminAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Only primary Admin can manage members."));
        }
        String rawId = body != null ? strVal(body.get("memberId")) : "";
        String name = body != null ? strVal(body.get("name")) : "";
        String rawPass = body != null && body.get("password") != null ? body.get("password") : "";

        if (rawId.isBlank()) {
            long count = memberRepo.count() + 1;
            String candidate = String.format("member%02d", count);
            while (memberRepo.findByMemberIdIgnoreCase(candidate).isPresent()) {
                count++;
                candidate = String.format("member%02d", count);
            }
            rawId = candidate;
        }
        if (isValidAdminUsername(rawId)) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("error", "This ID is reserved for primary Admin."));
        }
        if (memberRepo.findByMemberIdIgnoreCase(rawId).isPresent()) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("error", "Member ID already exists. Please use a different ID."));
        }
        String password = rawPass.isBlank() ? generateDefaultMemberPassword() : rawPass;
        if (password.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("error", "Password must be at least 6 characters."));
        }

        AdminMember m = new AdminMember();
        m.setMemberId(rawId);
        m.setName(name);
        m.setPassword(password);
        m.setActive(true);
        m.setCreatedAt(java.time.Instant.now());
        AdminMember saved = memberRepo.save(m);

        Map<String, Object> out = toMemberSummary(saved);
        out.put("password", password);
        return ResponseEntity.status(HttpStatus.CREATED).body(out);
    }

    @PostMapping("/admin/members/{id}/reset-password")
    public ResponseEntity<?> resetAdminMemberPassword(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body) {
        if (!isPrimaryAdminAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Only primary Admin can manage members."));
        }
        Optional<AdminMember> opt = memberRepo.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        String newPass = body != null && body.get("newPassword") != null ? body.get("newPassword") : "";
        if (newPass.isBlank()) {
            newPass = generateDefaultMemberPassword();
        }
        if (newPass.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("error", "New password must be at least 6 characters."));
        }
        AdminMember m = opt.get();
        m.setPassword(newPass);
        memberRepo.save(m);
        return ResponseEntity.ok(Map.of("ok", true, "memberId", m.getMemberId(), "password", newPass));
    }

    @DeleteMapping("/admin/members/{id}")
    public ResponseEntity<?> deleteAdminMember(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id) {
        if (!isPrimaryAdminAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Only primary Admin can manage members."));
        }
        if (!memberRepo.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        memberRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @PostMapping("/admin/security/password")
    public ResponseEntity<?> updateAdminPassword(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, String> body) {
        if (!isAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized"));
        }
        String currentPass = body != null ? body.getOrDefault("currentPassword", "") : "";
        String newPass = body != null ? body.getOrDefault("newPassword", "") : "";
        if (!getEffectiveAdminPassword().equals(currentPass)) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", "Current password is incorrect."));
        }
        if (newPass.length() < 6) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", "New password must be at least 6 characters."));
        }
        synchronized (siteWriteLock) {
            txTemplate.executeWithoutResult(status -> {
                try {
                    SiteSettings s = settingsRepo.findById(1L).orElse(new SiteSettings());
                    s.setId(1L);
                    Map<String, Object> extras = readExtrasMap(s);
                    Map<String, Object> sec = new LinkedHashMap<>();
                    if (extras.get("security") instanceof Map<?, ?> existingSec) {
                        existingSec.forEach((k, v) -> sec.put(String.valueOf(k), v));
                    }
                    sec.put("adminPassword", newPass);
                    extras.put("security", sec);
                    s.setResidencyExtrasJson(mapper.writeValueAsString(extras));
                    settingsRepo.save(s);
                } catch (Exception e) {
                    throw new RuntimeException(e);
                }
            });
        }
        invalidateSiteDataCache();
        return ResponseEntity.ok(Map.of("ok", true));
    }

    private String resolveAdminResetEmail() {
        return "srinivasaresidency.travels@gmail.com";
    }

    private String maskEmail(String email) {
        int at = email.indexOf('@');
        if (at <= 1) return "***" + (at >= 0 ? email.substring(at) : "");
        return email.substring(0, Math.min(2, at)) + "***" + email.substring(at);
    }

    @PostMapping("/admin/security/send-otp")
    public ResponseEntity<?> sendPasswordResetOtp() {
        String targetEmail = (mailFrom != null && mailFrom.contains("@")) ? mailFrom.trim() : resolveAdminResetEmail();
        if (targetEmail.isBlank()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "No Admin email configured for OTP delivery."));
        }
        if (mailSender == null || mailFrom == null || mailFrom.isBlank()) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", "SMTP mail service is not configured on the server."));
        }
        String otp = String.format("%06d", new java.security.SecureRandom().nextInt(1_000_000));
        activeResetOtp = otp;
        activeResetOtpExpiryMs = System.currentTimeMillis() + 10 * 60 * 1000L;
        try {
            SimpleMailMessage mail = new SimpleMailMessage();
            mail.setFrom(mailFrom);
            mail.setTo(targetEmail);
            mail.setSubject("Admin Password Reset OTP — Srinivasa Residency & Kanchi Tours");
            mail.setText("Your Admin Portal password reset OTP is: " + otp
                    + "\n\nThis OTP is valid for 10 minutes. If you did not request this, please ignore this email.");
            mailSender.send(mail);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Failed to send OTP email: " + e.getMessage()));
        }
        return ResponseEntity.ok(Map.of("ok", true, "maskedEmail", maskEmail(targetEmail)));
    }

    @PostMapping("/admin/security/reset-with-otp")
    public ResponseEntity<?> resetPasswordWithOtp(@RequestBody Map<String, String> body) {
        String otp = body != null ? body.getOrDefault("otp", "").trim() : "";
        String newPass = body != null ? body.getOrDefault("newPassword", "") : "";
        if (activeResetOtp == null || System.currentTimeMillis() > activeResetOtpExpiryMs) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "OTP has expired. Please request a new OTP."));
        }
        if (!activeResetOtp.equals(otp)) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "Invalid OTP. Please check your email and try again."));
        }
        if (newPass.length() < 6) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "New password must be at least 6 characters."));
        }
        synchronized (siteWriteLock) {
            txTemplate.executeWithoutResult(status -> {
                try {
                    SiteSettings s = settingsRepo.findById(1L).orElse(new SiteSettings());
                    s.setId(1L);
                    Map<String, Object> extras = readExtrasMap(s);
                    Map<String, Object> sec = new LinkedHashMap<>();
                    if (extras.get("security") instanceof Map<?, ?> existingSec) {
                        existingSec.forEach((k, v) -> sec.put(String.valueOf(k), v));
                    }
                    sec.put("adminPassword", newPass);
                    extras.put("security", sec);
                    s.setResidencyExtrasJson(mapper.writeValueAsString(extras));
                    settingsRepo.save(s);
                } catch (Exception e) {
                    throw new RuntimeException(e);
                }
            });
        }
        activeResetOtp = null;
        activeResetOtpExpiryMs = 0L;
        invalidateSiteDataCache();
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @PostMapping("/admin/security/send-pin-otp")
    public ResponseEntity<?> sendPinResetOtp() {
        String targetEmail = resolveAdminResetEmail();
        if (targetEmail.isBlank()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "No Admin email configured for OTP delivery."));
        }
        if (mailSender == null || mailFrom == null || mailFrom.isBlank()) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", "SMTP mail service is not configured on the server."));
        }
        String otp = String.format("%06d", new java.security.SecureRandom().nextInt(1_000_000));
        activePinResetOtp = otp;
        activePinResetOtpExpiryMs = System.currentTimeMillis() + 10 * 60 * 1000L;
        try {
            SimpleMailMessage mail = new SimpleMailMessage();
            mail.setFrom(mailFrom);
            mail.setTo(targetEmail);
            mail.setSubject("Field Lock PIN Reset OTP — Srinivasa Residency & Kanchi Tours");
            mail.setText("Your Field Lock PIN reset OTP is: " + otp
                    + "\n\nThis OTP is valid for 10 minutes. If you did not request this, please ignore this email.");
            mailSender.send(mail);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Failed to send OTP email: " + e.getMessage()));
        }
        return ResponseEntity.ok(Map.of("ok", true, "maskedEmail", maskEmail(targetEmail)));
    }

    @PostMapping("/admin/security/reset-pin-with-otp")
    public ResponseEntity<?> resetPinWithOtp(@RequestBody Map<String, String> body) {
        String otp = body != null ? body.getOrDefault("otp", "").trim() : "";
        String newPin = body != null ? body.getOrDefault("newPin", "").trim() : "";
        if (activePinResetOtp == null || System.currentTimeMillis() > activePinResetOtpExpiryMs) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "OTP has expired. Please request a new OTP."));
        }
        if (!activePinResetOtp.equals(otp)) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "Invalid OTP. Please check your email and try again."));
        }
        if (newPin.length() < 4) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "New PIN must be at least 4 characters."));
        }
        synchronized (siteWriteLock) {
            txTemplate.executeWithoutResult(status -> {
                try {
                    SiteSettings s = settingsRepo.findById(1L).orElse(new SiteSettings());
                    s.setId(1L);
                    Map<String, Object> extras = readExtrasMap(s);
                    extras.put("fieldLockPin", newPin);
                    s.setResidencyExtrasJson(mapper.writeValueAsString(extras));
                    settingsRepo.save(s);
                } catch (Exception e) {
                    throw new RuntimeException(e);
                }
            });
        }
        activePinResetOtp = null;
        activePinResetOtpExpiryMs = 0L;
        invalidateSiteDataCache();
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @PutMapping("/admin/site-data")
    @SuppressWarnings("unchecked")
    public ResponseEntity<?> updateSiteData(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload) throws Exception {
        if (!isAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized"));
        }
        if (payload == null || payload.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Empty site data payload"));
        }

        try {
            synchronized (siteWriteLock) {
                txTemplate.executeWithoutResult(status -> {
                try {
                    SiteSettings s = settingsRepo.findById(1L).orElse(new SiteSettings());
                    s.setId(1L);
                    Map<String, Object> extras = readExtrasMap(s);

                    Map<String, Object> res = payload.get("residency") instanceof Map<?, ?>
                            ? (Map<String, Object>) payload.get("residency")
                            : null;

                    if (res != null) {
                        if (res.containsKey("eyebrow")) s.setResidencyEyebrow(strRaw(res.get("eyebrow")));
                        if (res.containsKey("subtitle")) s.setResidencySubtitle(strRaw(res.get("subtitle")));
                        if (res.containsKey("villaTitle")) s.setVillaTitle(strRaw(res.get("villaTitle")));
                        if (res.containsKey("villaSpecs") && res.get("villaSpecs") != null) {
                            s.setVillaSpecsJson(mapper.writeValueAsString(res.get("villaSpecs")));
                        }
                        if (res.containsKey("totalRooms")) {
                            s.setTotalRooms(intVal(res.get("totalRooms"), s.getTotalRooms() != null ? s.getTotalRooms() : 3));
                        }
                        if (res.containsKey("offlineBookedRooms")) {
                            s.setOfflineBookedRooms(intVal(res.get("offlineBookedRooms"), s.getOfflineBookedRooms() != null ? s.getOfflineBookedRooms() : 0));
                        }
                        if (res.containsKey("masterBenefits")) extras.put("masterBenefits", res.get("masterBenefits"));
                        if (res.containsKey("masterComplimentary")) extras.put("masterComplimentary", res.get("masterComplimentary"));
                        if (res.containsKey("roomAddons")) extras.put("roomAddons", res.get("roomAddons"));
                        if (res.containsKey("roomMedia")) extras.put("roomMedia", res.get("roomMedia"));
                        if (res.containsKey("roomMediaByRoom")) extras.put("roomMediaByRoom", res.get("roomMediaByRoom"));
                        if (res.containsKey("bookedDatesByRoom")) extras.put("bookedDatesByRoom", res.get("bookedDatesByRoom"));
                        if (res.containsKey("scheduledOffersByRoom")) extras.put("scheduledOffersByRoom", res.get("scheduledOffersByRoom"));
                        if (res.containsKey("fieldLocks")) extras.put("fieldLocks", res.get("fieldLocks"));
                        if (res.containsKey("fieldLockPin")) extras.put("fieldLockPin", res.get("fieldLockPin"));
                    }

                    if (payload.containsKey("darshan") && payload.get("darshan") != null) {
                        s.setDarshanJson(mapper.writeValueAsString(payload.get("darshan")));
                    }
                    if (payload.containsKey("contact") && payload.get("contact") instanceof Map<?, ?> contactRaw) {
                        Map<String, Object> contactPayload = new LinkedHashMap<>((Map<String, Object>) contactRaw);
                        resolveAndStoreMapEmbedQuery(contactPayload);
                        s.setContactJson(mapper.writeValueAsString(contactPayload));
                    }

                    if (payload.containsKey("siteTexts")) extras.put("siteTexts", payload.get("siteTexts"));
                    if (payload.containsKey("transportOptions")) extras.put("transportOptions", payload.get("transportOptions"));
                    if (payload.containsKey("masterTemples")) extras.put("masterTemples", payload.get("masterTemples"));
                    if (payload.containsKey("silkSareeOption")) extras.put("silkSareeOption", payload.get("silkSareeOption"));
                    if (payload.get("bookingAlerts") instanceof Map<?, ?> incomingBa) {
                        Map<String, Object> mergedBa = new LinkedHashMap<>();
                        if (extras.get("bookingAlerts") instanceof Map<?, ?> existingBa) {
                            existingBa.forEach((k, v) -> mergedBa.put(String.valueOf(k), v));
                        }
                        incomingBa.forEach((k, v) -> {
                            String key = String.valueOf(k);
                            if ("metaToken".equals(key)) {
                                if (v != null && !String.valueOf(v).isBlank()) {
                                    mergedBa.put(key, String.valueOf(v).trim());
                                }
                            } else if (!"metaTokenConfigured".equals(key)) {
                                mergedBa.put(key, v);
                            }
                        });
                        extras.put("bookingAlerts", mergedBa);
                    }
                    if (payload.get("paymentSettings") instanceof Map<?, ?> incomingPs) {
                        Map<String, Object> mergedPs = new LinkedHashMap<>();
                        if (extras.get("paymentSettings") instanceof Map<?, ?> existingPs) {
                            existingPs.forEach((k, v) -> mergedPs.put(String.valueOf(k), v));
                        }
                        incomingPs.forEach((k, v) -> {
                            String key = String.valueOf(k);
                            if ("razorpayKeySecret".equals(key) || "phonepeClientSecret".equals(key)) {
                                if (v != null && !String.valueOf(v).isBlank()) {
                                    mergedPs.put(key, String.valueOf(v).trim());
                                }
                            } else if (!"razorpaySecretConfigured".equals(key) && !"phonepeSecretConfigured".equals(key)) {
                                mergedPs.put(key, v);
                            }
                        });
                        extras.put("paymentSettings", mergedPs);
                    }
                    if (payload.get("security") instanceof Map<?, ?> incomingSec) {
                        Map<String, Object> mergedSec = new LinkedHashMap<>();
                        if (extras.get("security") instanceof Map<?, ?> existingSec) {
                            existingSec.forEach((k, v) -> mergedSec.put(String.valueOf(k), v));
                        }
                        incomingSec.forEach((k, v) -> {
                            String key = String.valueOf(k);
                            if (!"adminPassword".equals(key) && !"adminUsername".equals(key) && !"adminEmail".equals(key)) {
                                mergedSec.put(key, v);
                            }
                        });
                        extras.put("security", mergedSec);
                    }
                    s.setResidencyExtrasJson(mapper.writeValueAsString(extras));
                    settingsRepo.save(s);

                    if (res != null) {
                        List<Map<String, Object>> roomList = (List<Map<String, Object>>) res.get("roomOptions");
                        if (roomList != null) {
                            roomRepo.deleteAllInBatch();
                            roomRepo.flush();
                            List<RoomOption> toSave = new ArrayList<>();
                            int idx = 1;
                            for (Map<String, Object> rm : roomList) {
                                RoomOption r = new RoomOption();
                                String code = strVal(rm.get("id"));
                                r.setCode(!code.isBlank() ? code : "room-" + idx);
                                r.setName(strRaw(rm.get("name")));
                                r.setCapacity(strRaw(rm.get("capacity")));
                                r.setGuestsAvailable(!Boolean.FALSE.equals(rm.get("guestsAvailable")));
                                r.setGuestLimitEnabled(!Boolean.FALSE.equals(rm.get("guestLimitEnabled")));
                                r.setAcAvailable(!Boolean.FALSE.equals(rm.get("acAvailable")));
                                r.setNonAcAvailable(!Boolean.FALSE.equals(rm.get("nonAcAvailable")));
                                r.setAvailability(rm.get("availability") != null ? String.valueOf(rm.get("availability")) : "Available");
                                r.setAcPrice(strRaw(rm.get("acPrice")));
                                r.setNonAcPrice(strRaw(rm.get("nonAcPrice")));
                                r.setOffer(strRaw(rm.get("offer")));
                                r.setDescription(strRaw(rm.get("description")));
                                if (rm.containsKey("photos")) {
                                    r.setPhotosJson(mapper.writeValueAsString(rm.get("photos")));
                                }
                                r.setSortOrder(idx++);
                                toSave.add(r);
                            }
                            roomRepo.saveAll(toSave);
                        }

                        List<Map<String, Object>> compList = (List<Map<String, Object>>) res.get("complimentaryItems");
                        if (compList != null) {
                            compRepo.deleteAllInBatch();
                            compRepo.flush();
                            List<ComplimentaryItem> toSave = new ArrayList<>();
                            int idx = 1;
                            for (Map<String, Object> cm : compList) {
                                ComplimentaryItem c = new ComplimentaryItem();
                                c.setLabel(strRaw(cm.get("label")));
                                c.setIncludedByDefault(Boolean.TRUE.equals(cm.get("included")));
                                c.setSortOrder(idx++);
                                toSave.add(c);
                            }
                            compRepo.saveAll(toSave);
                        }

                        List<Map<String, Object>> facList = (List<Map<String, Object>>) res.get("facilities");
                        if (facList != null) {
                            facilityRepo.deleteAllInBatch();
                            facilityRepo.flush();
                            List<FacilityItem> toSave = new ArrayList<>();
                            int idx = 1;
                            for (Map<String, Object> fm : facList) {
                                FacilityItem f = new FacilityItem();
                                f.setName(strRaw(fm.get("name")));
                                f.setIconPath(fm.get("icon") != null ? String.valueOf(fm.get("icon")) : "assets/0b69a.svg");
                                f.setSortOrder(idx++);
                                toSave.add(f);
                            }
                            facilityRepo.saveAll(toSave);
                        }
                    }

                    List<Map<String, Object>> pkgList = (List<Map<String, Object>>) payload.get("packages");
                    if (pkgList != null) {
                        packageRepo.deleteAllInBatch();
                        packageRepo.flush();
                        List<TourPackage> toSave = new ArrayList<>();
                        int idx = 1;
                        for (Map<String, Object> pm : pkgList) {
                            TourPackage p = new TourPackage();
                            String code = strVal(pm.get("id"));
                            p.setCode(!code.isBlank() ? code : "pkg-" + idx);
                            p.setTag(strRaw(pm.get("tag")));
                            p.setName(strRaw(pm.get("name")));
                            p.setSummary(strRaw(pm.get("summary")));
                            p.setDuration(strRaw(pm.get("duration")));
                            p.setImagePath(pm.get("image") != null ? String.valueOf(pm.get("image")) : "assets/acea1.png");
                            p.setTemplesJson(mapper.writeValueAsString(pm.getOrDefault("temples", List.of())));
                            p.setInclusionsJson(mapper.writeValueAsString(pm.getOrDefault("inclusions", List.of())));
                            p.setPrice(strRaw(pm.get("price")));
                            p.setUnit(pm.get("unit") != null ? String.valueOf(pm.get("unit")) : "per person");
                            p.setButtonStyle(pm.get("buttonStyle") != null ? String.valueOf(pm.get("buttonStyle")) : "gold");
                            p.setFixedTemples(Boolean.TRUE.equals(pm.get("fixedTemples")));
                            p.setAllowCustomTemples(Boolean.TRUE.equals(pm.get("allowCustomTemples")));
                            p.setSortOrder(idx++);
                            toSave.add(p);
                        }
                        packageRepo.saveAll(toSave);
                    }

                    List<Map<String, Object>> templeList = (List<Map<String, Object>>) payload.get("customTemples");
                    if (templeList != null) {
                        templeRepo.deleteAllInBatch();
                        templeRepo.flush();
                        List<CustomTemple> toSave = new ArrayList<>();
                        int idx = 1;
                        for (Map<String, Object> tm : templeList) {
                            CustomTemple t = new CustomTemple();
                            t.setName(strRaw(tm.get("name")));
                            t.setDefaultSelected(Boolean.TRUE.equals(tm.get("defaultSelected")));
                            t.setSortOrder(idx++);
                            toSave.add(t);
                        }
                        templeRepo.saveAll(toSave);
                    }
                } catch (Exception e) {
                    throw new RuntimeException(e);
                }
            });
            }
        } catch (Exception e) {
            String msg = e.getCause() != null ? e.getCause().getMessage() : e.getMessage();
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", msg != null ? msg : "Failed to save site data"));
        }

        invalidateSiteDataCache();
        return getSiteData();
    }

    @PostMapping("/admin/site-data/sync-default")
    public ResponseEntity<?> syncDefaultSnapshot(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload) throws Exception {
        ResponseEntity<?> saveResp = updateSiteData(authHeader, payload);
        if (!saveResp.getStatusCode().is2xxSuccessful()) {
            return saveResp;
        }
        Object body = saveResp.getBody();
        if (!(body instanceof Map<?, ?> savedMap)) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Could not capture site data snapshot."));
        }
        String syncedAt = java.time.Instant.now().toString();
        Map<String, Object> snapshotData = new LinkedHashMap<>();
        savedMap.forEach((k, v) -> {
            String key = String.valueOf(k);
            if (!"syncedDefaultAt".equals(key)) {
                snapshotData.put(key, v);
            }
        });
        Map<String, Object> snapshotWrapper = new LinkedHashMap<>();
        snapshotWrapper.put("syncedAt", syncedAt);
        snapshotWrapper.put("data", snapshotData);

        synchronized (siteWriteLock) {
            txTemplate.executeWithoutResult(status -> {
                try {
                    SiteSettings s = settingsRepo.findById(1L).orElse(new SiteSettings());
                    s.setId(1L);
                    s.setSyncedDefaultJson(mapper.writeValueAsString(snapshotWrapper));
                    settingsRepo.save(s);
                } catch (Exception e) {
                    throw new RuntimeException(e);
                }
            });
        }
        invalidateSiteDataCache();
        ResponseEntity<?> freshResp = getSiteData();
        return ResponseEntity.ok(Map.of(
                "ok", true,
                "syncedAt", syncedAt,
                "data", freshResp.getBody() != null ? freshResp.getBody() : snapshotData
        ));
    }

    @PostMapping("/admin/site-data/reset-to-default")
    @SuppressWarnings("unchecked")
    public ResponseEntity<?> resetToSyncedDefault(
            @RequestHeader(value = "Authorization", required = false) String authHeader) throws Exception {
        if (!isAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized"));
        }
        SiteSettings s = settingsRepo.findById(1L).orElse(null);
        if (s == null || s.getSyncedDefaultJson() == null || s.getSyncedDefaultJson().isBlank()) {
            return ResponseEntity.ok(Map.of("ok", true, "restoredFromSync", false));
        }
        Map<String, Object> wrapper = mapper.readValue(s.getSyncedDefaultJson(), new TypeReference<>() {});
        Object rawData = wrapper.get("data");
        if (!(rawData instanceof Map<?, ?>)) {
            return ResponseEntity.ok(Map.of("ok", true, "restoredFromSync", false));
        }
        Map<String, Object> snapshotData = (Map<String, Object>) rawData;
        ResponseEntity<?> restoreResp = updateSiteData(authHeader, snapshotData);
        if (!restoreResp.getStatusCode().is2xxSuccessful()) {
            return restoreResp;
        }
        return ResponseEntity.ok(Map.of(
                "ok", true,
                "restoredFromSync", true,
                "syncedAt", strVal(wrapper.get("syncedAt")),
                "data", restoreResp.getBody() != null ? restoreResp.getBody() : snapshotData
        ));
    }

    @PatchMapping("/admin/rooms/{code}/availability")
    public ResponseEntity<?> updateRoomAvailability(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable String code,
            @RequestBody Map<String, String> body) {
        if (!isAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized"));
        }
        String newAvailability = "Unavailable".equalsIgnoreCase(body.get("availability")) ? "Unavailable" : "Available";
        synchronized (siteWriteLock) {
            return txTemplate.execute(status -> roomRepo.findAllByOrderBySortOrderAsc().stream()
                    .filter(r -> code.equalsIgnoreCase(r.getCode()))
                    .findFirst()
                    .map(r -> {
                        r.setAvailability(newAvailability);
                        roomRepo.save(r);
                        invalidateSiteDataCache();
                        return ResponseEntity.ok(Map.of("code", r.getCode(), "availability", r.getAvailability()));
                    })
                    .orElse(ResponseEntity.notFound().build()));
        }
    }

    @GetMapping("/admin/bookings")
    public ResponseEntity<?> listBookings(@RequestHeader(value = "Authorization", required = false) String authHeader) {
        if (!isAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized"));
        }
        return ResponseEntity.ok(bookingRepo.findAllByOrderByCreatedAtDesc());
    }

    @PatchMapping("/admin/bookings/{id}")
    public ResponseEntity<?> updateBookingStatus(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        if (!isAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized"));
        }
        synchronized (siteWriteLock) {
            return txTemplate.execute(status -> bookingRepo.findById(id).map(b -> {
                String newStatus = body.containsKey("status") ? strVal(body.get("status")) : b.getStatus();
                if (newStatus != null && !newStatus.isBlank()) b.setStatus(newStatus);
                if (body.containsKey("customerName")) b.setCustomerName(strVal(body.get("customerName")));
                if (body.containsKey("phone")) b.setPhone(strVal(body.get("phone")));
                if (body.containsKey("preferredDate")) b.setPreferredDate(strVal(body.get("preferredDate")));
                if (body.containsKey("roomName")) b.setRoomName(strVal(body.get("roomName")));
                if (body.containsKey("roomId")) b.setRoomId(strVal(body.get("roomId")));
                if (body.containsKey("acMode")) b.setAcMode(strVal(body.get("acMode")));
                if (body.containsKey("addons")) b.setAddons(strVal(body.get("addons")));
                if (body.containsKey("estimatedTotal")) b.setEstimatedTotal(strVal(body.get("estimatedTotal")));
                if (body.containsKey("guestCount")) b.setGuestCount(intVal(body.get("guestCount"), b.getGuestCount() != null ? b.getGuestCount() : 1));
                if (body.containsKey("notes")) b.setNotes(strRaw(body.get("notes")));

                BookingRequest saved = bookingRepo.save(b);
                if ("RESIDENCY".equalsIgnoreCase(b.getBookingType())
                        && ("Cancelled".equalsIgnoreCase(saved.getStatus()) || "Completed".equalsIgnoreCase(saved.getStatus()))) {
                    releaseBookedDateIfUnused(b.getRoomId(), b.getPreferredDate(), b.getId());
                }
                invalidateSiteDataCache();
                return ResponseEntity.ok(saved);
            }).orElse(ResponseEntity.notFound().build()));
        }
    }

    private String extractClientIp(HttpServletRequest request) {
        if (request == null) return "";
        String xff = request.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            return xff.split(",")[0].trim();
        }
        String realIp = request.getHeader("X-Real-IP");
        if (realIp != null && !realIp.isBlank()) return realIp.trim();
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "";
    }

    private String parseDeviceSummary(String ua) {
        if (ua == null || ua.isBlank()) return "Unknown Device";
        String low = ua.toLowerCase(Locale.ENGLISH);
        String form = (low.contains("ipad") || low.contains("tablet")) ? "Tablet"
                : (low.contains("mobile") || low.contains("android") || low.contains("iphone")) ? "Mobile"
                : "Desktop";
        String os = low.contains("android") ? "Android"
                : (low.contains("iphone") || low.contains("ipad") || low.contains("ios")) ? "iOS"
                : low.contains("windows") ? "Windows"
                : low.contains("mac os") || low.contains("macintosh") ? "macOS"
                : low.contains("linux") ? "Linux"
                : "Other OS";
        String browser = low.contains("edg/") ? "Edge"
                : low.contains("chrome/") ? "Chrome"
                : low.contains("safari/") && !low.contains("chrome") ? "Safari"
                : low.contains("firefox/") ? "Firefox"
                : "Browser";
        return form + " · " + os + " · " + browser;
    }

    @PostMapping("/analytics/track")
    public ResponseEntity<?> trackPageView(
            @RequestBody(required = false) Map<String, String> body,
            HttpServletRequest request) {
        PageView pv = new PageView();
        String vid = body != null ? strVal(body.get("visitorId")) : "";
        pv.setVisitorId(vid.isBlank() ? UUID.randomUUID().toString() : vid);
        String clientIp = extractClientIp(request);
        pv.setIpAddress(clientIp.isBlank() ? "Unknown" : clientIp);
        pv.setDeviceInfo(parseDeviceSummary(request != null ? request.getHeader("User-Agent") : ""));
        pv.setViewedAt(java.time.Instant.now());
        pageViewRepo.save(pv);
        invalidateSiteDataCache();
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @GetMapping("/admin/analytics")
    public ResponseEntity<?> getAnalytics(@RequestHeader(value = "Authorization", required = false) String authHeader) {
        if (!isAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized"));
        }
        List<PageView> all = pageViewRepo.findAll();
        long totalViews = all.size();
        long uniqueVisitors = all.stream()
                .map(PageView::getVisitorId)
                .filter(v -> v != null && !v.isBlank())
                .distinct()
                .count();
        List<Map<String, Object>> events = all.stream().map(pv -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("visitorId", pv.getVisitorId());
            m.put("ipAddress", pv.getIpAddress() != null ? pv.getIpAddress() : "");
            m.put("deviceInfo", pv.getDeviceInfo() != null ? pv.getDeviceInfo() : "");
            m.put("viewedAt", pv.getViewedAt() != null ? pv.getViewedAt().toString() : "");
            return m;
        }).toList();
        return ResponseEntity.ok(Map.of(
                "totalViews", totalViews,
                "uniqueVisitors", uniqueVisitors,
                "views", events
        ));
    }

    @DeleteMapping("/admin/bookings/{id}")
    public ResponseEntity<?> deleteBooking(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id) {
        if (!isAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized"));
        }
        synchronized (siteWriteLock) {
            txTemplate.executeWithoutResult(status -> bookingRepo.findById(id).ifPresent(b -> {
                bookingRepo.deleteById(id);
                if ("RESIDENCY".equalsIgnoreCase(b.getBookingType())) {
                    releaseBookedDateIfUnused(b.getRoomId(), b.getPreferredDate(), id);
                }
            }));
        }
        invalidateSiteDataCache();
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/bookings/aadhaar-photo")
    public ResponseEntity<?> uploadBookingAadhaarPhoto(@RequestParam("file") MultipartFile file) throws Exception {
        if (file == null || file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Please select an image file."));
        }
        String ct = file.getContentType() != null ? file.getContentType().toLowerCase(Locale.ROOT) : "";
        String fn = file.getOriginalFilename() != null ? file.getOriginalFilename().toLowerCase(Locale.ROOT) : "";
        boolean validExt = fn.endsWith(".jpg") || fn.endsWith(".jpeg") || fn.endsWith(".png") || fn.endsWith(".webp");
        if (!ct.startsWith("image/") && !(validExt && (ct.isEmpty() || ct.equals("application/octet-stream")))) {
            return ResponseEntity.badRequest().body(Map.of("error", "Only image files (JPG, PNG, WEBP) are allowed."));
        }
        String resolvedCt = ct.startsWith("image/") ? ct : (fn.endsWith(".png") ? "image/png" : "image/jpeg");
        if (file.getSize() > 10L * 1024 * 1024) {
            return ResponseEntity.badRequest().body(Map.of("error", "Aadhaar photo must be under 10 MB."));
        }
        MediaAsset asset = new MediaAsset();
        asset.setFileName(file.getOriginalFilename() != null ? file.getOriginalFilename() : "aadhaar.jpg");
        asset.setContentType(resolvedCt);
        asset.setData(file.getBytes());
        MediaAsset saved = mediaRepo.save(asset);
        return ResponseEntity.ok(Map.of(
                "id", saved.getId(),
                "url", "/api/media/" + saved.getId(),
                "contentType", saved.getContentType()
        ));
    }

    @PostMapping("/admin/media")
    public ResponseEntity<?> uploadMedia(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam("file") MultipartFile file) throws Exception {
        if (!isAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized"));
        }
        MediaAsset asset = new MediaAsset();
        asset.setFileName(file.getOriginalFilename());
        asset.setContentType(file.getContentType() != null ? file.getContentType() : "image/jpeg");
        asset.setData(file.getBytes());
        MediaAsset saved = mediaRepo.save(asset);
        return ResponseEntity.ok(Map.of(
                "id", saved.getId(),
                "url", "/api/media/" + saved.getId(),
                "contentType", saved.getContentType()
        ));
    }

    @GetMapping("/media/{id}")
    public ResponseEntity<byte[]> getMedia(
            @PathVariable Long id,
            @RequestHeader HttpHeaders headers) {
        CachedMedia cached = mediaCache.get(id);
        if (cached == null) {
            Optional<MediaAsset> opt = mediaRepo.findById(id);
            if (opt.isEmpty()) {
                return ResponseEntity.notFound().build();
            }
            MediaAsset asset = opt.get();
            MediaType mt = MediaType.parseMediaType(
                    asset.getContentType() != null ? asset.getContentType() : "application/octet-stream");
            cached = new CachedMedia(asset.getData(), mt);
            if (cached.data() != null && cached.data().length <= 35 * 1024 * 1024) {
                mediaCache.put(id, cached);
            }
        }
        byte[] bytes = cached.data();
        MediaType mediaType = cached.mediaType();
        String cacheControl = "public, max-age=86400";
        String etag = "\"media-" + id + "\"";
        List<HttpRange> ranges = headers.getRange();

        if (ranges.isEmpty()) {
            return ResponseEntity.ok()
                    .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                    .header(HttpHeaders.CACHE_CONTROL, cacheControl)
                    .eTag(etag)
                    .contentLength(bytes.length)
                    .contentType(mediaType)
                    .body(bytes);
        }

        HttpRange range = ranges.get(0);
        long contentLength = bytes.length;
        long start = range.getRangeStart(contentLength);
        long end = Math.min(range.getRangeEnd(contentLength), contentLength - 1);
        // Cap single chunk to 2MB for smooth streaming with fewer round trips
        if (end - start + 1 > 2L * 1024L * 1024L) {
            end = start + 2L * 1024L * 1024L - 1;
        }
        byte[] slice = Arrays.copyOfRange(bytes, (int) start, (int) end + 1);

        return ResponseEntity.status(HttpStatus.PARTIAL_CONTENT)
                .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                .header(HttpHeaders.CACHE_CONTROL, cacheControl)
                .eTag(etag)
                .header(HttpHeaders.CONTENT_RANGE, "bytes " + start + "-" + end + "/" + contentLength)
                .contentLength(slice.length)
                .contentType(mediaType)
                .body(slice);
    }

    private void ensureMapEmbedQuery(Map<String, Object> contact) {
        if (contact == null) return;
        String existing = strVal(contact.get("mapEmbedQuery"));
        if (!existing.isBlank()) return;
        resolveAndStoreMapEmbedQuery(contact);
    }

    private void resolveAndStoreMapEmbedQuery(Map<String, Object> contact) {
        if (contact == null) return;
        String mapLink = strVal(contact.get("mapLink"));
        String mapLocation = strVal(contact.get("mapLocation"));
        String resolved = resolveGoogleMapQuery(mapLink, mapLocation);
        if (!resolved.isBlank()) {
            contact.put("mapEmbedQuery", resolved);
        } else {
            contact.remove("mapEmbedQuery");
        }
    }

    private String resolveGoogleMapQuery(String mapLink, String mapLocation) {
        if (mapLink != null && !mapLink.isBlank()) {
            String targetUrl = mapLink.trim();
            if (targetUrl.contains("maps.app.goo.gl") || targetUrl.contains("goo.gl/maps")) {
                targetUrl = followRedirects(targetUrl);
            }
            String extracted = extractQueryFromGoogleMapsUrl(targetUrl);
            if (!extracted.isBlank()) {
                return extracted;
            }
        }
        return mapLocation != null ? mapLocation.trim() : "";
    }

    private String followRedirects(String url) {
        try {
            HttpClient client = HttpClient.newBuilder()
                    .followRedirects(HttpClient.Redirect.ALWAYS)
                    .connectTimeout(Duration.ofSeconds(5))
                    .build();
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(6))
                    .header("User-Agent", "Mozilla/5.0")
                    .GET()
                    .build();
            HttpResponse<Void> resp = client.send(req, HttpResponse.BodyHandlers.discarding());
            return resp.uri() != null ? resp.uri().toString() : url;
        } catch (Exception ignored) {
            return url;
        }
    }

    private String extractQueryFromGoogleMapsUrl(String url) {
        if (url == null || url.isBlank()) return "";
        // Prefer exact pin coordinates (!3d<lat>!4d<lng>)
        Matcher pinMatcher = Pattern.compile("!3d(-?\\d+(?:\\.\\d+)?)!4d(-?\\d+(?:\\.\\d+)?)").matcher(url);
        if (pinMatcher.find()) {
            return pinMatcher.group(1) + "," + pinMatcher.group(2);
        }
        // Fallback to @lat,lng viewport center
        Matcher atMatcher = Pattern.compile("@(-?\\d+(?:\\.\\d+)?),(-?\\d+(?:\\.\\d+)?)").matcher(url);
        if (atMatcher.find()) {
            return atMatcher.group(1) + "," + atMatcher.group(2);
        }
        // Fallback to ?q=... or ?query=... or ?ll=...
        Matcher qMatcher = Pattern.compile("[?&](?:q|query|ll)=([^&]+)").matcher(url);
        if (qMatcher.find()) {
            return URLDecoder.decode(qMatcher.group(1), StandardCharsets.UTF_8).replace('+', ' ').trim();
        }
        // Fallback to /place/<name>/
        Matcher placeMatcher = Pattern.compile("/place/([^/@?]+)").matcher(url);
        if (placeMatcher.find()) {
            return URLDecoder.decode(placeMatcher.group(1), StandardCharsets.UTF_8).replace('+', ' ').trim();
        }
        return "";
    }

    private Map<String, Object> readExtrasMap(SiteSettings s) {
        Map<String, Object> extras = new LinkedHashMap<>();
        if (s != null && s.getResidencyExtrasJson() != null && !s.getResidencyExtrasJson().isBlank()) {
            try {
                Map<String, Object> parsed = mapper.readValue(s.getResidencyExtrasJson(), new TypeReference<>() {});
                if (parsed != null) extras.putAll(parsed);
            } catch (Exception ignored) {}
        }
        return extras;
    }

    private void releaseBookedDateIfUnused(String roomId, String preferredDate, Long excludeBookingId) {
        if (roomId == null || roomId.isBlank() || preferredDate == null || preferredDate.isBlank()) return;
        String cleanDate = preferredDate.trim();
        boolean stillActive = bookingRepo.findAllByOrderByCreatedAtDesc().stream()
                .filter(other -> excludeBookingId == null || !excludeBookingId.equals(other.getId()))
                .filter(other -> "RESIDENCY".equalsIgnoreCase(other.getBookingType()))
                .filter(other -> !"Cancelled".equalsIgnoreCase(other.getStatus()) && !"Completed".equalsIgnoreCase(other.getStatus()))
                .anyMatch(other -> roomId.equalsIgnoreCase(other.getRoomId()) && cleanDate.equals(strVal(other.getPreferredDate())));
        if (stillActive) return;

        settingsRepo.findById(1L).ifPresent(s -> {
            Map<String, Object> extras = readExtrasMap(s);
            if (extras.get("bookedDatesByRoom") instanceof Map<?, ?> bdRaw) {
                Map<String, Object> updatedBd = new LinkedHashMap<>();
                final boolean[] changed = {false};
                bdRaw.forEach((k, v) -> {
                    String key = String.valueOf(k);
                    if (v instanceof List<?> list) {
                        List<String> dates = list.stream()
                                .map(String::valueOf)
                                .filter(d -> !d.isBlank())
                                .collect(java.util.stream.Collectors.toCollection(ArrayList::new));
                        if (roomId.equalsIgnoreCase(key) && dates.removeIf(d -> cleanDate.equals(d.trim()))) {
                            changed[0] = true;
                        }
                        updatedBd.put(key, dates);
                    }
                });
                if (changed[0]) {
                    try {
                        extras.put("bookedDatesByRoom", updatedBd);
                        s.setResidencyExtrasJson(mapper.writeValueAsString(extras));
                        settingsRepo.save(s);
                    } catch (Exception ignored) {}
                }
            }
        });
    }

    private String getEffectiveAdminPassword() {
        SiteSettings s = settingsRepo.findById(1L).orElse(null);
        if (s != null) {
            Map<String, Object> extras = readExtrasMap(s);
            if (extras.get("security") instanceof Map<?, ?> sec) {
                Object pw = sec.get("adminPassword");
                if (pw != null && !String.valueOf(pw).isBlank()) {
                    return String.valueOf(pw);
                }
            }
        }
        return adminPassword;
    }

    private int intVal(Object v, int defaultVal) {
        if (v == null) return defaultVal;
        try {
            return Integer.parseInt(String.valueOf(v).trim());
        } catch (NumberFormatException ignored) {
            return defaultVal;
        }
    }

    private List<String> extractStayDates(String preferredDate, String notes) {
        if (preferredDate == null || preferredDate.isBlank()) return List.of();
        String start = preferredDate.trim();
        try {
            java.time.LocalDate inDate = java.time.LocalDate.parse(start);
            java.time.LocalDate outDate = inDate.plusDays(1);
            if (notes != null && !notes.isBlank()) {
                Matcher outM = Pattern.compile("(?:^|\\|\\s*)Check-out:\\s*(\\d{4}-\\d{2}-\\d{2})", Pattern.CASE_INSENSITIVE).matcher(notes);
                if (outM.find()) {
                    java.time.LocalDate parsedOut = java.time.LocalDate.parse(outM.group(1));
                    if (parsedOut.isAfter(inDate)) {
                        outDate = parsedOut;
                    }
                }
            }
            List<String> dates = new ArrayList<>();
            long nights = Math.min(30, java.time.temporal.ChronoUnit.DAYS.between(inDate, outDate));
            for (long i = 0; i < Math.max(1, nights); i++) {
                dates.add(inDate.plusDays(i).toString());
            }
            return dates;
        } catch (Exception ignored) {
            return List.of(start);
        }
    }

    private String strRaw(Object v) {
        return v == null ? "" : String.valueOf(v);
    }

    private String strVal(Object v) {
        return v == null ? "" : String.valueOf(v).trim();
    }

    @GetMapping(value = "/bookings/live-feed.csv", produces = "text/csv; charset=UTF-8")
    public ResponseEntity<byte[]> liveBookingsFeedCsv(
            @RequestParam(value = "key", required = false) String key,
            HttpServletRequest request) {
        if (excelFeedKey == null || !excelFeedKey.equals(key)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return buildBookingsCsvResponse(request);
    }

    @GetMapping(value = "/admin/bookings/export.pdf", produces = "application/pdf")
    public ResponseEntity<byte[]> exportBookingsPdf(
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        if (!isAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        try {
            List<BookingRequest> list = new ArrayList<>(bookingRepo.findAll());
            list.sort((a, b) -> {
                if (a.getCreatedAt() == null && b.getCreatedAt() == null) return 0;
                if (a.getCreatedAt() == null) return 1;
                if (b.getCreatedAt() == null) return -1;
                return b.getCreatedAt().compareTo(a.getCreatedAt());
            });

            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            Document doc = new Document(PageSize.A4.rotate(), 18, 18, 22, 22);
            PdfWriter.getInstance(doc, baos);
            doc.open();

            Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 13, new Color(92, 26, 26));
            Paragraph title = new Paragraph("Srinivasa Residency & Kanchi Tours - Customer Bookings", titleFont);
            title.setSpacingAfter(10f);
            doc.add(title);

            String[] headers = {"S.No", "ID", "Primary Guest", "Phone", "Email", "Address", "Date", "Room / Exp", "Guest #", "Guest Name", "Age", "Aadhaar", "Role", "Total", "Status"};
            PdfPTable table = new PdfPTable(headers.length);
            table.setWidthPercentage(100);
            table.setWidths(new float[]{3.2f, 3.5f, 7f, 6.5f, 8f, 9f, 6f, 10f, 5f, 7f, 3f, 8f, 4.5f, 5.5f, 5.5f});

            Font headFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 7, Color.WHITE);
            Font cellFont = FontFactory.getFont(FontFactory.HELVETICA, 6.8f, Color.BLACK);
            for (String h : headers) {
                PdfPCell c = new PdfPCell(new Phrase(h, headFont));
                c.setBackgroundColor(new Color(92, 26, 26));
                c.setPadding(4f);
                c.setHorizontalAlignment(Element.ALIGN_LEFT);
                table.addCell(c);
            }

            Pattern emailPat = Pattern.compile("(?:^|\\|\\s*)Email:\\s*([^|]+)", Pattern.CASE_INSENSITIVE);
            Pattern addrPat = Pattern.compile("(?:^|\\|\\s*)Address:\\s*([^|]+)", Pattern.CASE_INSENSITIVE);
            Pattern guestsPat = Pattern.compile("(?:^|\\|\\s*)Guests:\\s*(.+)$", Pattern.CASE_INSENSITIVE);
            Pattern singleGuestPat = Pattern.compile("^\\d+\\)\\s*(.+?)\\s*\\(Age\\s*([^,]+),\\s*(Aadhaar|Driving License|Voter ID|Passport)\\s+([^,)]+)(?:,\\s*(Primary))?\\)\\s*$", Pattern.CASE_INSENSITIVE);

            int sNo = list.size();
            for (BookingRequest b : list) {
                int currentSno = sNo--;
                String rawNotes = b.getNotes() != null ? b.getNotes().trim() : "";
                Matcher em = emailPat.matcher(rawNotes);
                String email = em.find() ? em.group(1).trim() : "";
                Matcher am = addrPat.matcher(rawNotes);
                String address = am.find() ? am.group(1).trim() : "";
                Matcher gm = guestsPat.matcher(rawNotes);
                List<String[]> guestRows = new ArrayList<>();
                if (gm.find()) {
                    for (String part : gm.group(1).split("\\s*;\\s*")) {
                        Matcher sg = singleGuestPat.matcher(part.trim());
                        if (sg.matches()) {
                            boolean isPrim = sg.group(4) != null && !sg.group(4).isBlank();
                            guestRows.add(new String[]{sg.group(1).trim(), sg.group(2).trim(), sg.group(3).trim(), isPrim ? "Primary" : "Guest"});
                        }
                    }
                }
                if (guestRows.isEmpty()) {
                    guestRows.add(new String[]{b.getCustomerName() != null ? b.getCustomerName() : "", "", "", "Primary"});
                }
                for (int idx = 0; idx < guestRows.size(); idx++) {
                    String[] g = guestRows.get(idx);
                    boolean first = (idx == 0);
                    boolean isPrim = "Primary".equals(g[3]);
                    String[] vals = {
                        first ? String.valueOf(currentSno) : "",
                        "#" + b.getId(),
                        first && b.getCustomerName() != null ? b.getCustomerName() : "",
                        isPrim && b.getPhone() != null ? b.getPhone() : "",
                        isPrim ? email : "",
                        isPrim ? address : "",
                        first && b.getPreferredDate() != null ? b.getPreferredDate() : "",
                        first && b.getExperience() != null ? b.getExperience() : "",
                        "Guest " + (idx + 1),
                        g[0], g[1], g[2], g[3],
                        first && b.getEstimatedTotal() != null ? b.getEstimatedTotal() : "",
                        first && b.getStatus() != null ? b.getStatus() : ""
                    };
                    for (String v : vals) {
                        PdfPCell c = new PdfPCell(new Phrase(v, cellFont));
                        c.setPadding(3.5f);
                        table.addCell(c);
                    }
                }
            }
            doc.add(table);
            doc.close();
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"kpmtourism-bookings.pdf\"")
                    .body(baos.toByteArray());
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }

    @GetMapping(value = "/admin/bookings/export.csv", produces = "text/csv; charset=UTF-8")
    public ResponseEntity<byte[]> exportBookingsCsv(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        if (!isAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return buildBookingsCsvResponse(request);
    }

    private ResponseEntity<byte[]> buildBookingsCsvResponse(HttpServletRequest request) {
        String baseOrigin = "";
        if (request != null) {
            String proto = request.getHeader("X-Forwarded-Proto");
            String scheme = (proto != null && !proto.isBlank()) ? proto.split(",")[0].trim() : request.getScheme();
            String host = request.getHeader("X-Forwarded-Host");
            if (host == null || host.isBlank()) host = request.getHeader("Host");
            if (host != null && !host.isBlank()) {
                baseOrigin = scheme + "://" + host.split(",")[0].trim();
            }
        }
        List<BookingRequest> list = new ArrayList<>(bookingRepo.findAll());
        list.sort((a, b) -> {
            if (a.getCreatedAt() == null && b.getCreatedAt() == null) return 0;
            if (a.getCreatedAt() == null) return 1;
            if (b.getCreatedAt() == null) return -1;
            return b.getCreatedAt().compareTo(a.getCreatedAt());
        });
        StringBuilder sb = new StringBuilder("\uFEFF");
        sb.append("Serial Number,Booking ID,Created At,Guest Name,Phone Number,Mail ID,Aadhaar Card Number,Check-in Date,Check-out Date,Number of Guests,Age,Amount,Aadhaar Photo,Status,Type,Experience / Room,Room Count,Preference,Add-ons,Address,Guest #,Guest Role,Additional Guest Details,Gender\n");
        int sNo = list.size();
        DateTimeFormatter istFmt = DateTimeFormatter.ofPattern("dd-MM-yyyy HH:mm").withZone(ZoneId.of("Asia/Kolkata"));
        Pattern emailPat = Pattern.compile("(?:^|\\|\\s*)Email:\\s*([^|]+)", Pattern.CASE_INSENSITIVE);
        Pattern addrPat = Pattern.compile("(?:^|\\|\\s*)Address:\\s*([^|]+)", Pattern.CASE_INSENSITIVE);
        Pattern checkOutPat = Pattern.compile("(?:^|\\|\\s*)(?:Check-out|To):\\s*([^|]+)", Pattern.CASE_INSENSITIVE);
        Pattern guestsPat = Pattern.compile("(?:^|\\|\\s*)Guests:\\s*(.+)$", Pattern.CASE_INSENSITIVE);
        Pattern singleGuestPat = Pattern.compile("^\\d+\\)\\s*(.+?)\\s*\\(Age\\s*([^,]+),\\s*(Aadhaar|Driving License|Voter ID|Passport)\\s+([^,)]+)(?:,\\s*(Primary))?\\)\\s*$", Pattern.CASE_INSENSITIVE);
        Pattern tourGuestPat = Pattern.compile("^\\d+\\)\\s*(.+?)\\s*\\(Age\\s*([^,]+),\\s*([^,]+),\\s*Ph\\s*([^,)]+)(?:,\\s*(Primary))?\\)\\s*$", Pattern.CASE_INSENSITIVE);

        for (BookingRequest b : list) {
            int currentSno = sNo--;
            String rawNotes = b.getNotes() != null ? b.getNotes().trim() : "";
            Matcher em = emailPat.matcher(rawNotes);
            String email = em.find() ? em.group(1).trim() : "";
            Matcher am = addrPat.matcher(rawNotes);
            String address = am.find() ? am.group(1).trim() : "";
            Matcher com = checkOutPat.matcher(rawNotes);
            String checkOutDate = com.find() ? com.group(1).trim() : (b.getPreferredDate() != null ? b.getPreferredDate() : "");
            String roomOrExp = (b.getRoomName() != null && !b.getRoomName().isBlank())
                    ? b.getRoomName()
                    : (b.getExperience() != null ? b.getExperience() : "");
            String bookingTypeLabel = "RESIDENCY".equalsIgnoreCase(b.getBookingType())
                    ? "Room Booking"
                    : "Tour Package Booking";
            String bookedOn = b.getCreatedAt() != null ? istFmt.format(b.getCreatedAt()) : "";
            Matcher gm = guestsPat.matcher(rawNotes);
            // Each entry: [name, age, aadhaar, role, gender, phone]
            List<String[]> guestRows = new ArrayList<>();
            if (gm.find()) {
                for (String part : gm.group(1).split("\\s*;\\s*")) {
                    String trimmed = part.trim();
                    Matcher sg = singleGuestPat.matcher(trimmed);
                    if (sg.matches()) {
                        boolean isPrim = sg.group(5) != null && !sg.group(5).isBlank();
                        String idTypeLabel = sg.group(3).trim();
                        String idVal = sg.group(4).trim();
                        String formattedId = "Aadhaar".equalsIgnoreCase(idTypeLabel) ? idVal : (idTypeLabel + ": " + idVal);
                        guestRows.add(new String[] { sg.group(1).trim(), sg.group(2).trim(), formattedId, isPrim ? "Primary" : "Guest", "", isPrim && b.getPhone() != null ? b.getPhone() : "" });
                        continue;
                    }
                    Matcher tg = tourGuestPat.matcher(trimmed);
                    if (tg.matches()) {
                        boolean isPrim = tg.group(5) != null && !tg.group(5).isBlank();
                        guestRows.add(new String[] { tg.group(1).trim(), tg.group(2).trim(), "", isPrim ? "Primary" : "Guest", tg.group(3).trim(), tg.group(4).trim() });
                    }
                }
            }
            if (guestRows.isEmpty()) {
                guestRows.add(new String[] { b.getCustomerName() != null ? b.getCustomerName() : "", "", "", "Primary", "", b.getPhone() != null ? b.getPhone() : "" });
            }

            String primaryName = b.getCustomerName() != null ? b.getCustomerName() : "";
            String primaryPhone = b.getPhone() != null ? b.getPhone() : "";
            for (String[] gr : guestRows) {
                if ("Primary".equals(gr[3])) {
                    if (primaryName.isBlank() && !gr[0].isBlank()) primaryName = gr[0];
                    if (primaryPhone.isBlank() && !gr[5].isBlank()) primaryPhone = gr[5];
                    break;
                }
            }

            for (int idx = 0; idx < guestRows.size(); idx++) {
                String[] g = guestRows.get(idx);
                boolean first = (idx == 0);
                boolean isPrim = "Primary".equals(g[3]);
                String rawPhoto = b.getAadhaarPhotoUrl() != null ? b.getAadhaarPhotoUrl().trim() : "";
                String fullPhotoUrl = rawPhoto.isEmpty() ? ""
                        : (rawPhoto.startsWith("http") || baseOrigin.isEmpty() ? rawPhoto : baseOrigin + rawPhoto);
                String aadhaarDigits = g[2].replaceAll("\\D", "");
                String formattedAadhaar = !g[2].contains(":") && aadhaarDigits.length() == 12
                        ? aadhaarDigits.substring(0, 4) + "-" + aadhaarDigits.substring(4, 8) + "-" + aadhaarDigits.substring(8, 12)
                        : g[2];
                String additionalGuestInfo = !isPrim
                        ? (g[5] != null && !g[5].isBlank() ? g[0] + " (" + g[5] + ")" : g[0])
                        : "";
                sb.append(csvCell(first ? currentSno : "")).append(',')
                  .append(csvCell(b.getId())).append(',')
                  .append(csvCell(first ? bookedOn : "")).append(',')
                  .append(csvCell(first ? primaryName : "")).append(',')
                  .append(csvCell(first ? primaryPhone : "")).append(',')
                  .append(csvCell(isPrim ? email : "")).append(',')
                  .append(csvCell(formattedAadhaar)).append(',')
                  .append(csvCell(first ? b.getPreferredDate() : "")).append(',')
                  .append(csvCell(first ? checkOutDate : "")).append(',')
                  .append(csvCell(first ? b.getGuestCount() : "")).append(',')
                  .append(csvCell(g[1])).append(',')
                  .append(csvCell(first ? b.getEstimatedTotal() : "")).append(',')
                  .append(csvCell(isPrim ? fullPhotoUrl : "")).append(',')
                  .append(csvCell(first ? b.getStatus() : "")).append(',')
                  .append(csvCell(first ? bookingTypeLabel : "")).append(',')
                  .append(csvCell(first ? roomOrExp : "")).append(',')
                  .append(csvCell(first ? b.getRoomCount() : "")).append(',')
                  .append(csvCell(first ? b.getAcMode() : "")).append(',')
                  .append(csvCell(first ? b.getAddons() : "")).append(',')
                  .append(csvCell(isPrim ? address : "")).append(',')
                  .append(csvCell("Guest " + (idx + 1))).append(',')
                  .append(csvCell(g[3])).append(',')
                  .append(csvCell(additionalGuestInfo)).append(',')
                  .append(csvCell(g[4])).append('\n');
            }
        }
        byte[] csvBytes = sb.toString().getBytes(StandardCharsets.UTF_8);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .contentLength(csvBytes.length)
                .cacheControl(CacheControl.noStore().mustRevalidate())
                .header(HttpHeaders.PRAGMA, "no-cache")
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"kpmtourism-bookings.csv\"")
                .body(csvBytes);
    }

    private String csvCell(Object val) {
        String s = val == null ? "" : String.valueOf(val);
        return "\"" + s.replace("\"", "\"\"") + "\"";
    }

    @SuppressWarnings("unchecked")
    private void dispatchBookingAlerts(BookingRequest saved) {
        try {
            SiteSettings s = settingsRepo.findById(1L).orElse(null);
            if (s == null || s.getResidencyExtrasJson() == null) return;
            Map<String, Object> extras = mapper.readValue(s.getResidencyExtrasJson(), new TypeReference<>() {});
            Object rawAlerts = extras.get("bookingAlerts");
            if (!(rawAlerts instanceof Map<?, ?> alerts)) return;

            boolean waEnabled = Boolean.TRUE.equals(alerts.get("whatsappEnabled"));
            boolean emailEnabled = Boolean.TRUE.equals(alerts.get("emailEnabled"));
            String metaPhoneId = strVal(alerts.get("metaPhoneId"));
            String metaToken = strVal(alerts.get("metaToken"));
            String metaTemplate = strVal(alerts.get("metaTemplate"));
            if (metaTemplate.isBlank()) metaTemplate = "hello_world";
            String metaLang = strVal(alerts.get("metaLang"));
            if (metaLang.isBlank()) metaLang = "en_US";
            boolean metaWaReady = !metaPhoneId.isBlank() && !metaToken.isBlank();

            String rawNotesWa = saved.getNotes() != null ? saved.getNotes().trim() : "";
            String checkOutWa = extractNoteField(rawNotesWa, "Check-out");
            String dateLine = saved.getPreferredDate()
                    + (!checkOutWa.isBlank() && !checkOutWa.equals(saved.getPreferredDate()) ? " to " + checkOutWa : "");
            String totalStr = saved.getEstimatedTotal() != null && !saved.getEstimatedTotal().isBlank()
                    ? saved.getEstimatedTotal() : "-";
            String bookedDateStr = DateTimeFormatter.ofPattern("dd-MM-yyyy hh:mm a", Locale.ENGLISH)
                    .withZone(ZoneId.of("Asia/Kolkata"))
                    .format(saved.getCreatedAt() != null ? saved.getCreatedAt() : java.time.Instant.now());
            String bookingTypeLabel = "RESIDENCY".equalsIgnoreCase(saved.getBookingType())
                    ? "Room Booking"
                    : "Tour Package Booking";
            String roomOrPkgStr = (saved.getRoomName() != null && !saved.getRoomName().isBlank())
                    ? saved.getRoomName().trim()
                    : (saved.getExperience() != null && !saved.getExperience().isBlank() ? saved.getExperience().trim() : "Booking");
            if (saved.getAcMode() != null && !saved.getAcMode().isBlank() && !roomOrPkgStr.contains(saved.getAcMode())) {
                roomOrPkgStr = roomOrPkgStr + " (" + saved.getAcMode().trim() + ")";
            }
            String totalRoomsStr = "RESIDENCY".equalsIgnoreCase(saved.getBookingType())
                    ? String.valueOf(saved.getRoomCount() != null && saved.getRoomCount() > 0 ? saved.getRoomCount() : 1)
                    : "N/A";
            String guestDetailsStr = buildMetaGuestSummary(saved, rawNotesWa);
            String mapLocationUrl = resolveResidencyMapUrl(s);
            String invoicePdfUrl = buildSignedInvoicePdfUrl(saved.getId());

            List<String> metaParams = List.of(
                    bookedDateStr,
                    dateLine,
                    bookingTypeLabel,
                    roomOrPkgStr,
                    totalRoomsStr,
                    totalStr,
                    guestDetailsStr,
                    mapLocationUrl
            );

            byte[] invoicePdfBytes = buildBookingInvoicePdf(saved, s);
            String metaMediaId = metaWaReady ? uploadMetaMediaPdf(metaPhoneId, metaToken, invoicePdfBytes, "Booking-Invoice.pdf") : null;

            if (waEnabled && alerts.get("whatsappNumbers") instanceof List<?> numbers) {
                for (Object item : numbers) {
                    if (item instanceof Map<?, ?> m && !Boolean.FALSE.equals(m.get("enabled"))) {
                        String num = strVal(m.get("number"));
                        String apiKey = strVal(m.get("apiKey"));
                        if (!num.isEmpty()) {
                            String msgText = "New Booking #" + saved.getId()
                                    + "\nName: " + saved.getCustomerName()
                                    + "\nPhone: " + saved.getPhone()
                                    + "\nDate: " + dateLine
                                    + "\nRoom/Pkg: " + saved.getExperience()
                                    + (saved.getAcMode() != null && !saved.getAcMode().isBlank() ? " (" + saved.getAcMode() + ")" : "")
                                    + "\nGuests: " + saved.getGuestCount()
                                    + (saved.getAddons() != null && !saved.getAddons().isBlank() ? "\nAdd-ons: " + saved.getAddons() : "")
                                    + (saved.getEstimatedTotal() != null && !saved.getEstimatedTotal().isBlank() ? "\nTotal: " + saved.getEstimatedTotal() : "");
                            System.out.println("[BOOKING ALERT][WHATSAPP] To=" + num + " | " + msgText.replace("\n", " | "));
                            if (metaWaReady) {
                                String waErr = sendMetaWhatsAppMessage(metaPhoneId, metaToken, num, metaTemplate, metaLang, metaParams, metaMediaId != null ? metaMediaId : invoicePdfUrl, "Booking-Invoice.pdf", metaMediaId != null);
                                if (waErr == null) {
                                    System.out.println("[BOOKING ALERT][WHATSAPP][META] Sent to " + num + " for Booking#" + saved.getId());
                                } else {
                                    System.err.println("[BOOKING ALERT][WHATSAPP][META][ERROR] To=" + num + " | " + waErr);
                                }
                            } else if (!apiKey.isEmpty()) {
                                String waErr = sendCallMeBotWhatsApp(num, apiKey, msgText);
                                if (waErr == null) {
                                    System.out.println("[BOOKING ALERT][WHATSAPP][CALLMEBOT] Sent to " + num + " for Booking#" + saved.getId());
                                } else {
                                    System.err.println("[BOOKING ALERT][WHATSAPP][CALLMEBOT][ERROR] To=" + num + " | " + waErr);
                                }
                            } else if (whatsappWebhookUrl != null && !whatsappWebhookUrl.isBlank()) {
                                try {
                                    HttpClient.newHttpClient().send(
                                            HttpRequest.newBuilder()
                                                    .uri(URI.create(whatsappWebhookUrl))
                                                    .header("Content-Type", "application/json")
                                                    .POST(HttpRequest.BodyPublishers.ofString(
                                                            mapper.writeValueAsString(Map.of("to", num, "message", msgText, "bookingId", saved.getId()))))
                                                    .build(),
                                            HttpResponse.BodyHandlers.discarding());
                                } catch (Exception ignored) {}
                            }
                        }
                    }
                }
            }

            if (waEnabled && saved.getPhone() != null && !saved.getPhone().isBlank()) {
                String guestDigits = saved.getPhone().replaceAll("\\D", "");
                if (guestDigits.length() == 10) guestDigits = "91" + guestDigits;
                if (guestDigits.length() >= 10) {
                    if (metaWaReady) {
                        String waErr = sendMetaWhatsAppMessage(metaPhoneId, metaToken, guestDigits, metaTemplate, metaLang, metaParams, metaMediaId != null ? metaMediaId : invoicePdfUrl, "Booking-Invoice.pdf", metaMediaId != null);
                        if (waErr == null) {
                            System.out.println("[BOOKING ALERT][WHATSAPP][META][GUEST] Sent to " + guestDigits + " for Booking#" + saved.getId());
                        } else {
                            System.err.println("[BOOKING ALERT][WHATSAPP][META][GUEST][ERROR] To=" + guestDigits + " | " + waErr);
                        }
                    } else if (whatsappWebhookUrl != null && !whatsappWebhookUrl.isBlank()) {
                        String guestMsg = "Booking Confirmed #" + saved.getId() + " - Srinivasa Residency & Kanchi Tours\n"
                                + "Name: " + saved.getCustomerName() + "\n"
                                + "Date: " + dateLine + "\n"
                                + "Room/Pkg: " + saved.getExperience()
                                + (saved.getEstimatedTotal() != null && !saved.getEstimatedTotal().isBlank() ? "\nTotal: " + saved.getEstimatedTotal() : "");
                        try {
                            httpClient.send(
                                    HttpRequest.newBuilder()
                                            .uri(URI.create(whatsappWebhookUrl))
                                            .timeout(Duration.ofSeconds(10))
                                            .header("Content-Type", "application/json")
                                            .POST(HttpRequest.BodyPublishers.ofString(
                                                    mapper.writeValueAsString(Map.of("to", guestDigits, "message", guestMsg, "bookingId", saved.getId(), "recipientType", "GUEST"))))
                                            .build(),
                                    HttpResponse.BodyHandlers.discarding());
                        } catch (Exception ignored) {}
                    }
                }
            }

            Set<String> recipientEmails = new LinkedHashSet<>();
            String rawNotes = saved.getNotes() != null ? saved.getNotes().trim() : "";
            Matcher guestEmailMatcher = Pattern.compile("(?:^|\\|\\s*)Email:\\s*([^|]+)", Pattern.CASE_INSENSITIVE).matcher(rawNotes);
            String primaryGuestEmail = guestEmailMatcher.find() ? guestEmailMatcher.group(1).trim() : "";
            if (primaryGuestEmail.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")) {
                recipientEmails.add(primaryGuestEmail);
            }

            if (emailEnabled && alerts.get("emailIds") instanceof List<?> emails) {
                for (Object item : emails) {
                    if (item instanceof Map<?, ?> m && !Boolean.FALSE.equals(m.get("enabled"))) {
                        String email = strVal(m.get("email"));
                        if (email.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")) {
                            recipientEmails.add(email);
                        }
                    }
                }
            }

            if (!recipientEmails.isEmpty()) {
                byte[] invoicePdf = buildBookingInvoicePdf(saved, s);
                String htmlBody = buildBookingEmailHtml(saved, s);
                String pdfName = "Booking-Invoice-#" + saved.getId() + ".pdf";
                String subject = "Booking Confirmed #" + saved.getId() + " - " + saved.getCustomerName() + " | Srinivasa Residency";

                for (String email : recipientEmails) {
                    System.out.println("[BOOKING ALERT][EMAIL] To=" + email
                            + " | Booking#" + saved.getId()
                            + " | Name=" + saved.getCustomerName()
                            + " | Phone=" + saved.getPhone()
                            + " | Date=" + saved.getPreferredDate()
                            + " | Details=" + saved.getExperience());
                    if (mailSender != null && mailFrom != null && !mailFrom.isBlank()) {
                        try {
                            MimeMessage msg = mailSender.createMimeMessage();
                            MimeMessageHelper helper = new MimeMessageHelper(msg, true, "UTF-8");
                            helper.setFrom(mailFrom);
                            helper.setTo(email);
                            helper.setSubject(subject);
                            helper.setText(htmlBody, true);
                            if (invoicePdf != null && invoicePdf.length > 0) {
                                helper.addAttachment(pdfName, new ByteArrayResource(invoicePdf), "application/pdf");
                            }
                            mailSender.send(msg);
                            System.out.println("[BOOKING ALERT][EMAIL] Sent HTML + PDF to " + email + " for Booking#" + saved.getId());
                        } catch (Exception ex) {
                            System.err.println("[BOOKING ALERT][EMAIL][ERROR] To=" + email + " | " + ex.getMessage());
                        }
                    } else {
                        System.err.println("[BOOKING ALERT][EMAIL][SKIPPED] mailSender or mailFrom not configured.");
                    }
                }
            }
        } catch (Exception ex) {
            System.err.println("[BOOKING ALERT][DISPATCH ERROR] " + ex.getMessage());
        }
    }

    private String escHtml(Object val) {
        String s = val == null ? "" : String.valueOf(val);
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }

    private String extractNoteField(String rawNotes, String fieldName) {
        if (rawNotes == null || rawNotes.isBlank()) return "";
        Matcher m = Pattern.compile("(?:^|\\|\\s*)" + Pattern.quote(fieldName) + ":\\s*([^|]+)", Pattern.CASE_INSENSITIVE)
                .matcher(rawNotes);
        return m.find() ? m.group(1).trim() : "";
    }

    private List<String[]> parseGuestsFromNotes(BookingRequest b) {
        List<String[]> guestRows = new ArrayList<>();
        String rawNotes = b.getNotes() != null ? b.getNotes().trim() : "";
        Matcher gm = Pattern.compile("(?:^|\\|\\s*)Guests:\\s*(.+)$", Pattern.CASE_INSENSITIVE).matcher(rawNotes);
        Pattern singleGuestPat = Pattern.compile("^\\d+\\)\\s*(.+?)\\s*\\(Age\\s*([^,]+),\\s*(Aadhaar|Driving License|Voter ID|Passport)\\s+([^,)]+)(?:,\\s*(Primary))?\\)\\s*$", Pattern.CASE_INSENSITIVE);
        Pattern tourGuestPat = Pattern.compile("^\\d+\\)\\s*(.+?)\\s*\\(Age\\s*([^,]+),\\s*([^,]+),\\s*Ph\\s+([^,)]+)(?:,\\s*(Primary))?\\)\\s*$", Pattern.CASE_INSENSITIVE);
        if (gm.find()) {
            for (String part : gm.group(1).split("\\s*;\\s*")) {
                String trimmed = part.trim();
                Matcher sg = singleGuestPat.matcher(trimmed);
                if (sg.matches()) {
                    boolean isPrim = sg.group(5) != null && !sg.group(5).isBlank();
                    String idType = sg.group(3).trim();
                    String idNum = sg.group(4).trim();
                    String idDisplay = idType.equalsIgnoreCase("Aadhaar") ? idNum : (idType + ": " + idNum);
                    guestRows.add(new String[] { sg.group(1).trim(), sg.group(2).trim(), idDisplay, isPrim ? "Primary" : "Guest" });
                    continue;
                }
                Matcher tg = tourGuestPat.matcher(trimmed);
                if (tg.matches()) {
                    boolean isPrim = tg.group(5) != null && !tg.group(5).isBlank();
                    guestRows.add(new String[] { tg.group(1).trim(), tg.group(2).trim(), "Ph: " + tg.group(4).trim(), isPrim ? "Primary" : "Guest" });
                }
            }
        }
        if (guestRows.isEmpty()) {
            guestRows.add(new String[] { b.getCustomerName() != null ? b.getCustomerName() : "", "—", "—", "Primary" });
        }
        return guestRows;
    }

    @SuppressWarnings("unchecked")
    private Map<String, String> getCompanyContactInfo(SiteSettings settings) {
        Map<String, String> info = new LinkedHashMap<>();
        info.put("name", "Srinivasa Residency & Kanchi Tours");
        info.put("phone", "+91 82482 55624");
        info.put("email", mailFrom != null && !mailFrom.isBlank() ? mailFrom : "");
        info.put("address", "Kanchipuram, Tamil Nadu");
        if (settings != null && settings.getContactJson() != null) {
            try {
                Map<String, Object> c = mapper.readValue(settings.getContactJson(), new TypeReference<>() {});
                String p = strVal(c.get("phone"));
                String e = strVal(c.get("email"));
                String a1 = strVal(c.get("addressLine1"));
                String a2 = strVal(c.get("addressLine2"));
                String loc = strVal(c.get("mapLocation"));
                if (!p.isBlank()) info.put("phone", p);
                if (!e.isBlank() && !e.startsWith("[")) info.put("email", e);
                String addr = String.join(", ", Arrays.asList(a1, a2, loc).stream().filter(x -> !x.isBlank()).toList());
                if (!addr.isBlank()) info.put("address", addr);
            } catch (Exception ignored) {}
        }
        return info;
    }

    private String buildBookingEmailHtml(BookingRequest saved, SiteSettings settings) {
        String rawNotes = saved.getNotes() != null ? saved.getNotes().trim() : "";
        String guestEmail = extractNoteField(rawNotes, "Email");
        String guestAddress = extractNoteField(rawNotes, "Address");
        String checkOutDate = extractNoteField(rawNotes, "Check-out");
        if (checkOutDate.isBlank()) checkOutDate = saved.getPreferredDate() != null ? saved.getPreferredDate() : "";
        String bookedOn = saved.getCreatedAt() != null
                ? DateTimeFormatter.ofPattern("dd-MM-yyyy hh:mm a").withZone(ZoneId.of("Asia/Kolkata")).format(saved.getCreatedAt()) + " IST"
                : "";
        String roomOrPkg = (saved.getRoomName() != null && !saved.getRoomName().isBlank())
                ? saved.getRoomName()
                : (saved.getExperience() != null ? saved.getExperience() : "Booking");
        if (saved.getAcMode() != null && !saved.getAcMode().isBlank()) {
            roomOrPkg += " (" + saved.getAcMode() + ")";
        }
        String dateRange = (saved.getPreferredDate() != null ? saved.getPreferredDate() : "")
                + (!checkOutDate.isBlank() && !checkOutDate.equals(saved.getPreferredDate()) ? " to " + checkOutDate : "");
        Map<String, String> company = getCompanyContactInfo(settings);

        String[][] rows = new String[][] {
                { "Booking ID", "#" + saved.getId() },
                { "Name", saved.getCustomerName() != null ? saved.getCustomerName() : "—" },
                { "Contact Number", saved.getPhone() != null ? saved.getPhone() : "—" },
                { "Mail ID", !guestEmail.isBlank() ? guestEmail : "Not provided" },
                { "Room / Package", roomOrPkg },
                { "Date of Booking", bookedOn + (dateRange.isBlank() ? "" : " (Stay/Tour: " + dateRange + ")") },
                { "Number of Guests", String.valueOf(saved.getGuestCount() != null ? saved.getGuestCount() : 1) },
                { "Amount", (saved.getEstimatedTotal() != null && !saved.getEstimatedTotal().isBlank() ? saved.getEstimatedTotal() : "Confirmed") + " — Payment Completed" },
                { "Address", !guestAddress.isBlank() ? guestAddress : "—" }
        };

        StringBuilder trs = new StringBuilder();
        for (int i = 0; i < rows.length; i++) {
            String valBg = (i % 2 == 0) ? "#fffdf9" : "#fdf7ee";
            trs.append("<tr>")
               .append("<td style=\"padding:10px 14px; background-color:#f3e5d0; color:#651414; font-weight:700; font-size:13px; border:1px solid #e2cbb0; width:36%;\">")
               .append(escHtml(rows[i][0])).append("</td>")
               .append("<td style=\"padding:10px 14px; background-color:").append(valBg).append("; color:#2c1810; font-size:13px; border:1px solid #e2cbb0;\">")
               .append(escHtml(rows[i][1])).append("</td>")
               .append("</tr>");
        }

        return "<div style=\"font-family:Arial,Helvetica,sans-serif; background-color:#faf5ec; padding:24px;\">"
                + "<div style=\"max-width:640px; margin:0 auto; background-color:#ffffff; border:1px solid #d9c3a3; border-radius:10px; overflow:hidden;\">"
                + "<div style=\"background-color:#651414; color:#fffcf5; padding:20px 24px;\">"
                + "<div style=\"font-size:11px; letter-spacing:1.4px; text-transform:uppercase; color:#f3d6a4;\">BOOKING CONFIRMED &bull; PAYMENT COMPLETED</div>"
                + "<h2 style=\"margin:6px 0 2px; font-size:22px; color:#ffffff;\">" + escHtml(company.get("name")) + "</h2>"
                + "<div style=\"font-size:12px; color:#f5e6d3;\">" + escHtml(company.get("address")) + " &bull; " + escHtml(company.get("phone")) + "</div>"
                + "</div>"
                + "<div style=\"padding:20px 24px;\">"
                + "<p style=\"margin:0 0 14px; font-size:14px; color:#2c1810; line-height:1.5;\">"
                + "Dear <strong>" + escHtml(saved.getCustomerName()) + "</strong>, your booking has been confirmed and payment is completed. "
                + "Please find your full billing invoice PDF attached with this email.</p>"
                + "<table style=\"width:100%; border-collapse:collapse; margin-top:8px;\">"
                + trs
                + "</table>"
                + "<p style=\"margin:16px 0 0; font-size:12px; color:#6b4f3a;\">"
                + "For any assistance, contact us at <strong>" + escHtml(company.get("phone")) + "</strong>"
                + (!company.get("email").isBlank() ? " or <strong>" + escHtml(company.get("email")) + "</strong>" : "")
                + ".</p>"
                + "</div></div></div>";
    }

    private byte[] buildBookingInvoicePdf(BookingRequest saved, SiteSettings settings) {
        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            Document doc = new Document(PageSize.A4, 32, 32, 28, 28);
            PdfWriter.getInstance(doc, baos);
            doc.open();

            Color maroon = new Color(101, 20, 20);
            Color gold = new Color(166, 124, 62);
            Color creamHeader = new Color(243, 229, 208);
            Color creamAlt = new Color(253, 249, 242);
            Color greenBg = new Color(220, 252, 231);
            Color greenText = new Color(22, 101, 52);

            Font companyFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 16, maroon);
            Font subFont = FontFactory.getFont(FontFactory.HELVETICA, 9.5f, new Color(75, 55, 42));
            Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 14, maroon);
            Font badgeFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9.5f, greenText);
            Font sectionFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 11, maroon);
            Font labelFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9.5f, maroon);
            Font valFont = FontFactory.getFont(FontFactory.HELVETICA, 9.5f, new Color(35, 24, 18));
            Font thFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9, Color.WHITE);

            Map<String, String> company = getCompanyContactInfo(settings);

            // Header Table with Logo + Company Info + Payment Completed Badge
            PdfPTable headTbl = new PdfPTable(new float[]{1.3f, 3.7f, 2.2f});
            headTbl.setWidthPercentage(100);
            headTbl.setSpacingAfter(14);

            PdfPCell logoCell = new PdfPCell();
            logoCell.setBorderColor(gold);
            logoCell.setPadding(6);
            logoCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
            logoCell.setHorizontalAlignment(Element.ALIGN_CENTER);
            try {
                byte[] logoBytes = null;
                for (String p : List.of("assets/logo-transparent.png", "../assets/logo-transparent.png", "/opt/kpmtourism/app/assets/logo-transparent.png", "assets/a34bb.png", "../assets/a34bb.png")) {
                    Path path = Path.of(p);
                    if (Files.exists(path)) {
                        logoBytes = Files.readAllBytes(path);
                        break;
                    }
                }
                if (logoBytes != null) {
                    com.lowagie.text.Image logoImg = com.lowagie.text.Image.getInstance(logoBytes);
                    logoImg.scaleToFit(72, 54);
                    logoCell.addElement(logoImg);
                } else {
                    logoCell.addElement(new Phrase("SR", companyFont));
                }
            } catch (Exception ignored) {
                logoCell.addElement(new Phrase("SR", companyFont));
            }
            headTbl.addCell(logoCell);

            PdfPCell compCell = new PdfPCell();
            compCell.setBorderColor(gold);
            compCell.setPadding(8);
            compCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
            compCell.addElement(new Paragraph(company.get("name"), companyFont));
            compCell.addElement(new Paragraph(company.get("address"), subFont));
            compCell.addElement(new Paragraph("Phone: " + company.get("phone")
                    + (!company.get("email").isBlank() ? "  |  Email: " + company.get("email") : ""), subFont));
            headTbl.addCell(compCell);

            PdfPCell invCell = new PdfPCell();
            invCell.setBorderColor(gold);
            invCell.setPadding(8);
            invCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
            invCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
            Paragraph invTitle = new Paragraph("BILLING RECEIPT", titleFont);
            invTitle.setAlignment(Element.ALIGN_RIGHT);
            invCell.addElement(invTitle);
            String bookedOn = saved.getCreatedAt() != null
                    ? DateTimeFormatter.ofPattern("dd-MM-yyyy HH:mm").withZone(ZoneId.of("Asia/Kolkata")).format(saved.getCreatedAt()) + " IST"
                    : "";
            Paragraph invMeta = new Paragraph("Invoice: KPM-" + saved.getId() + "\nDate: " + bookedOn, subFont);
            invMeta.setAlignment(Element.ALIGN_RIGHT);
            invCell.addElement(invMeta);
            PdfPTable badgeTbl = new PdfPTable(1);
            badgeTbl.setWidthPercentage(100);
            badgeTbl.setSpacingBefore(4);
            PdfPCell badgeCell = new PdfPCell(new Phrase("PAYMENT COMPLETED", badgeFont));
            badgeCell.setBackgroundColor(greenBg);
            badgeCell.setBorderColor(greenText);
            badgeCell.setHorizontalAlignment(Element.ALIGN_CENTER);
            badgeCell.setPadding(4);
            badgeTbl.addCell(badgeCell);
            invCell.addElement(badgeTbl);
            headTbl.addCell(invCell);

            doc.add(headTbl);

            // Booking & Billing Summary Table
            Paragraph sec1 = new Paragraph("Booking & Payment Details", sectionFont);
            sec1.setSpacingAfter(6);
            doc.add(sec1);

            String rawNotes = saved.getNotes() != null ? saved.getNotes().trim() : "";
            String guestEmail = extractNoteField(rawNotes, "Email");
            String guestAddress = extractNoteField(rawNotes, "Address");
            String checkOutDate = extractNoteField(rawNotes, "Check-out");
            if (checkOutDate.isBlank()) checkOutDate = saved.getPreferredDate() != null ? saved.getPreferredDate() : "";
            String roomOrPkg = (saved.getRoomName() != null && !saved.getRoomName().isBlank())
                    ? saved.getRoomName()
                    : (saved.getExperience() != null ? saved.getExperience() : "");

            List<String[]> guests = parseGuestsFromNotes(saved);
            String[] primaryGuestRow = guests.stream()
                    .filter(g -> g.length >= 4 && "Primary".equalsIgnoreCase(g[3]))
                    .findFirst()
                    .orElse(guests.get(0));
            String primaryAge = (primaryGuestRow.length >= 2 && !primaryGuestRow[1].isBlank()) ? primaryGuestRow[1] : "—";
            String primaryId = (primaryGuestRow.length >= 3 && !primaryGuestRow[2].isBlank()) ? primaryGuestRow[2] : "—";

            String[][] summaryRows = new String[][] {
                    { "Booking ID", "#" + saved.getId(), "Booking Type", saved.getBookingType() != null ? saved.getBookingType() : "" },
                    { "Primary Guest", saved.getCustomerName() != null ? saved.getCustomerName() : "", "Contact Number", saved.getPhone() != null ? saved.getPhone() : "" },
                    { "Primary Guest Age", primaryAge, "Aadhaar / ID No.", primaryId },
                    { "Email ID", !guestEmail.isBlank() ? guestEmail : "Not provided", "Address", !guestAddress.isBlank() ? guestAddress : "—" },
                    { "Room / Package", roomOrPkg, "Preference", saved.getAcMode() != null && !saved.getAcMode().isBlank() ? saved.getAcMode() : "—" },
                    { "Check-in Date", saved.getPreferredDate() != null ? saved.getPreferredDate() : "", "Check-out Date", checkOutDate },
                    { "Number of Guests", String.valueOf(saved.getGuestCount() != null ? saved.getGuestCount() : 1), "Room Count", String.valueOf(saved.getRoomCount() != null ? saved.getRoomCount() : 1) },
                    { "Add-ons", saved.getAddons() != null && !saved.getAddons().isBlank() ? saved.getAddons() : "None", "Payment Status", "Completed (" + (saved.getStatus() != null ? saved.getStatus() : "Confirmed") + ")" },
                    { "Booked On", bookedOn, "Total Amount", saved.getEstimatedTotal() != null && !saved.getEstimatedTotal().isBlank() ? saved.getEstimatedTotal() : "Confirmed" }
            };

            PdfPTable sumTbl = new PdfPTable(new float[]{1.4f, 2.2f, 1.4f, 2.2f});
            sumTbl.setWidthPercentage(100);
            sumTbl.setSpacingAfter(14);
            for (int r = 0; r < summaryRows.length; r++) {
                Color vBg = (r % 2 == 0) ? Color.WHITE : creamAlt;
                for (int c = 0; c < 4; c++) {
                    boolean isLbl = (c % 2 == 0);
                    PdfPCell cell = new PdfPCell(new Phrase(summaryRows[r][c], isLbl ? labelFont : valFont));
                    cell.setBackgroundColor(isLbl ? creamHeader : vBg);
                    cell.setBorderColor(new Color(226, 203, 176));
                    cell.setPadding(6);
                    sumTbl.addCell(cell);
                }
            }
            doc.add(sumTbl);

            // All Guests Table
            Paragraph sec2 = new Paragraph("Guest Details", sectionFont);
            sec2.setSpacingAfter(6);
            doc.add(sec2);

            PdfPTable gTbl = new PdfPTable(new float[]{0.9f, 2.5f, 0.8f, 2.0f, 1.1f});
            gTbl.setWidthPercentage(100);
            gTbl.setSpacingAfter(16);
            for (String h : List.of("Guest #", "Guest Name", "Age", "Aadhaar Number", "Role")) {
                PdfPCell hc = new PdfPCell(new Phrase(h, thFont));
                hc.setBackgroundColor(maroon);
                hc.setBorderColor(maroon);
                hc.setPadding(6);
                gTbl.addCell(hc);
            }
            for (int i = 0; i < guests.size(); i++) {
                String[] g = guests.get(i);
                Color rBg = (i % 2 == 0) ? Color.WHITE : creamAlt;
                for (String val : List.of("Guest " + (i + 1), g[0], g[1], g[2], g[3])) {
                    PdfPCell gc = new PdfPCell(new Phrase(val, valFont));
                    gc.setBackgroundColor(rBg);
                    gc.setBorderColor(new Color(226, 203, 176));
                    gc.setPadding(5);
                    gTbl.addCell(gc);
                }
            }
            doc.add(gTbl);

            Paragraph footer = new Paragraph(
                    "Thank you for booking with " + company.get("name") + ". This is a computer-generated billing receipt confirming your booking and payment.",
                    subFont);
            footer.setAlignment(Element.ALIGN_CENTER);
            doc.add(footer);

            doc.close();
            return baos.toByteArray();
        } catch (Exception ex) {
            System.err.println("[BOOKING PDF][ERROR] " + ex.getMessage());
            return null;
        }
    }

    private String sendCallMeBotWhatsApp(String rawPhone, String apiKey, String message) {
        try {
            String digits = rawPhone == null ? "" : rawPhone.replaceAll("\\D", "");
            if (digits.length() == 10) digits = "91" + digits;
            if (digits.isEmpty() || apiKey == null || apiKey.isBlank()) {
                return "Missing phone number or CallMeBot API key.";
            }
            String url = "https://api.callmebot.com/whatsapp.php?phone="
                    + URLEncoder.encode(digits, StandardCharsets.UTF_8)
                    + "&text=" + URLEncoder.encode(message, StandardCharsets.UTF_8)
                    + "&apikey=" + URLEncoder.encode(apiKey.trim(), StandardCharsets.UTF_8);
            HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
            HttpResponse<String> resp = client.send(
                    HttpRequest.newBuilder().uri(URI.create(url)).timeout(Duration.ofSeconds(12)).GET().build(),
                    HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                return null;
            }
            return "CallMeBot HTTP " + resp.statusCode() + ": " + resp.body();
        } catch (Exception ex) {
            return ex.getMessage() != null ? ex.getMessage() : "CallMeBot request failed";
        }
    }

    private String sanitizeMetaParam(String raw) {
        if (raw == null) return "-";
        String cleaned = raw.replaceAll("[\\r\\n\\t]+", " ").replaceAll("\\s{2,}", " ").trim();
        return cleaned.isEmpty() ? "-" : (cleaned.length() > 900 ? cleaned.substring(0, 897) + "..." : cleaned);
    }

    private String buildMetaGuestSummary(BookingRequest saved, String rawNotes) {
        List<String> parts = new ArrayList<>();
        String name = saved.getCustomerName() != null ? saved.getCustomerName().trim() : "";
        String phone = saved.getPhone() != null ? saved.getPhone().trim() : "";
        String email = extractNoteField(rawNotes, "Email");
        String address = extractNoteField(rawNotes, "Address");
        StringBuilder primary = new StringBuilder();
        if (!name.isEmpty()) primary.append(name);
        if (!phone.isEmpty()) primary.append(primary.length() > 0 ? " (" + phone + ")" : phone);
        if (!email.isEmpty()) primary.append(", ").append(email);
        if (!address.isEmpty()) primary.append(", ").append(address);
        if (primary.length() > 0) parts.add("Primary: " + primary);

        Matcher gm = Pattern.compile("(?:^|\\|\\s*)Guests:\\s*(.+)$", Pattern.CASE_INSENSITIVE).matcher(rawNotes != null ? rawNotes : "");
        if (gm.find()) {
            String guestsText = gm.group(1).trim();
            if (!guestsText.isEmpty()) parts.add("Guests: " + guestsText);
        }
        return sanitizeMetaParam(String.join(" | ", parts));
    }

    private String resolveResidencyMapUrl(SiteSettings s) {
        try {
            if (s != null && s.getContactJson() != null) {
                Map<String, Object> c = mapper.readValue(s.getContactJson(), new TypeReference<>() {});
                String mapUrl = strVal(c.get("mapUrl"));
                if (!mapUrl.isBlank() && mapUrl.startsWith("http")) return mapUrl.trim();
                String addr = strVal(c.get("address"));
                if (!addr.isBlank()) {
                    return "https://maps.google.com/?q=" + URLEncoder.encode(addr.trim(), StandardCharsets.UTF_8);
                }
            }
        } catch (Exception ignored) {}
        return "https://maps.google.com/?q=Srinivasa+Residency+Kanchipuram";
    }

    private String buildSignedInvoicePdfUrl(Long bookingId) {
        long id = bookingId != null ? bookingId : 0L;
        try {
            String sig = hmacSha256Hex("invoice:" + id, excelFeedKey);
            return "https://srinivasaresidencyandtravels.in/api/bookings/" + id + "/invoice.pdf?token=" + sig;
        } catch (Exception e) {
            return "";
        }
    }

    @GetMapping(value = "/bookings/{id}/invoice.pdf", produces = "application/pdf")
    public ResponseEntity<byte[]> downloadSignedBookingInvoicePdf(
            @PathVariable Long id,
            @RequestParam("token") String token) throws Exception {
        String expected = hmacSha256Hex("invoice:" + id, excelFeedKey);
        if (token == null || !MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), token.trim().getBytes(StandardCharsets.UTF_8))) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        SiteSettings settings = settingsRepo.findById(1L).orElse(null);
        BookingRequest booking;
        if (id == 0L) {
            booking = new BookingRequest();
            booking.setId(0L);
            booking.setBookingType("RESIDENCY");
            booking.setCustomerName("Sample Guest");
            booking.setPhone("+91 98765 43210");
            booking.setPreferredDate("29-12-2026");
            booking.setRoomName("Room 1");
            booking.setExperience("Room 1");
            booking.setAcMode("AC");
            booking.setRoomCount(1);
            booking.setGuestCount(2);
            booking.setEstimatedTotal("Rs. 2,500");
            booking.setStatus("Confirmed");
            booking.setCreatedAt(java.time.Instant.now());
        } else {
            booking = bookingRepo.findById(id).orElse(null);
            if (booking == null) return ResponseEntity.notFound().build();
        }
        byte[] pdf = buildBookingInvoicePdf(booking, settings);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"Booking-Invoice.pdf\"")
                .body(pdf);
    }

    private String uploadMetaMediaPdf(String phoneNumberId, String accessToken, byte[] pdfBytes, String filename) {
        if (phoneNumberId == null || phoneNumberId.isBlank() || accessToken == null || accessToken.isBlank()
                || pdfBytes == null || pdfBytes.length == 0) {
            return null;
        }
        try {
            String boundary = "----KpmMetaBoundary" + System.currentTimeMillis();
            String safeName = (filename != null && !filename.isBlank()) ? filename : "Booking-Invoice.pdf";
            String part1 = "--" + boundary + "\r\n"
                    + "Content-Disposition: form-data; name=\"messaging_product\"\r\n\r\n"
                    + "whatsapp\r\n"
                    + "--" + boundary + "\r\n"
                    + "Content-Disposition: form-data; name=\"type\"\r\n\r\n"
                    + "application/pdf\r\n"
                    + "--" + boundary + "\r\n"
                    + "Content-Disposition: form-data; name=\"file\"; filename=\"" + safeName + "\"\r\n"
                    + "Content-Type: application/pdf\r\n\r\n";
            String part2 = "\r\n--" + boundary + "--\r\n";
            byte[] p1 = part1.getBytes(StandardCharsets.UTF_8);
            byte[] p2 = part2.getBytes(StandardCharsets.UTF_8);
            byte[] bodyBytes = new byte[p1.length + pdfBytes.length + p2.length];
            System.arraycopy(p1, 0, bodyBytes, 0, p1.length);
            System.arraycopy(pdfBytes, 0, bodyBytes, p1.length, pdfBytes.length);
            System.arraycopy(p2, 0, bodyBytes, p1.length + pdfBytes.length, p2.length);

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create("https://graph.facebook.com/v22.0/" + URLEncoder.encode(phoneNumberId.trim(), StandardCharsets.UTF_8) + "/media"))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Bearer " + accessToken.trim())
                    .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                    .POST(HttpRequest.BodyPublishers.ofByteArray(bodyBytes))
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                Map<String, Object> obj = mapper.readValue(resp.body(), new TypeReference<>() {});
                String id = strVal(obj.get("id"));
                return id.isBlank() ? null : id;
            }
            System.err.println("[META MEDIA UPLOAD ERROR] HTTP " + resp.statusCode() + ": " + resp.body());
        } catch (Exception ex) {
            System.err.println("[META MEDIA UPLOAD ERROR] " + ex.getMessage());
        }
        return null;
    }

    private String sendMetaWhatsAppMessage(
            String phoneNumberId,
            String accessToken,
            String toNumber,
            String templateName,
            String langCode,
            List<String> bodyParams,
            String documentRef,
            String documentFilename,
            boolean isMediaId) {
        if (phoneNumberId == null || phoneNumberId.isBlank() || accessToken == null || accessToken.isBlank()) {
            return "Meta Phone Number ID and Access Token are required.";
        }
        String digits = toNumber == null ? "" : toNumber.replaceAll("\\D", "");
        if (digits.length() == 10) digits = "91" + digits;
        if (digits.length() < 10) {
            return "Invalid WhatsApp number: " + toNumber;
        }
        String tpl = (templateName == null || templateName.isBlank()) ? "hello_world" : templateName.trim();
        String lang = (langCode == null || langCode.isBlank()) ? "en_US" : langCode.trim();
        try {
            Map<String, Object> templateObj = new LinkedHashMap<>();
            templateObj.put("name", tpl);
            templateObj.put("language", Map.of("code", lang));
            if (!"hello_world".equalsIgnoreCase(tpl)) {
                List<Map<String, Object>> components = new ArrayList<>();
                if (documentRef != null && !documentRef.isBlank()) {
                    Map<String, Object> docObj = new LinkedHashMap<>();
                    docObj.put(isMediaId ? "id" : "link", documentRef);
                    docObj.put("filename", (documentFilename != null && !documentFilename.isBlank()) ? documentFilename : "Booking-Invoice.pdf");
                    components.add(Map.of(
                            "type", "header",
                            "parameters", List.of(Map.of("type", "document", "document", docObj))
                    ));
                }
                if (bodyParams != null && !bodyParams.isEmpty()) {
                    List<Map<String, String>> params = new ArrayList<>();
                    for (String p : bodyParams) {
                        params.add(Map.of("type", "text", "text", sanitizeMetaParam(p)));
                    }
                    components.add(Map.of("type", "body", "parameters", params));
                }
                if (!components.isEmpty()) {
                    templateObj.put("components", components);
                }
            }
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("messaging_product", "whatsapp");
            payload.put("to", digits);
            payload.put("type", "template");
            payload.put("template", templateObj);

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create("https://graph.facebook.com/v22.0/" + URLEncoder.encode(phoneNumberId.trim(), StandardCharsets.UTF_8) + "/messages"))
                    .timeout(Duration.ofSeconds(12))
                    .header("Authorization", "Bearer " + accessToken.trim())
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(payload)))
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                return null;
            }
            return "Meta API HTTP " + resp.statusCode() + ": " + resp.body();
        } catch (Exception ex) {
            return ex.getMessage() != null ? ex.getMessage() : "Meta WhatsApp request failed";
        }
    }

    @PostMapping("/admin/booking-alerts/test-whatsapp")
    @SuppressWarnings("unchecked")
    public ResponseEntity<Map<String, Object>> sendTestAlertWhatsApp(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody(required = false) Map<String, Object> body) {
        if (!isAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized"));
        }
        String metaPhoneId = body != null ? strVal(body.get("metaPhoneId")) : "";
        String metaToken = body != null ? strVal(body.get("metaToken")) : "";
        String metaTemplate = body != null ? strVal(body.get("metaTemplate")) : "";
        String metaLang = body != null ? strVal(body.get("metaLang")) : "";

        List<Map<String, String>> targets = new ArrayList<>();
        if (body != null && body.get("recipients") instanceof List<?> reqList) {
            for (Object item : reqList) {
                if (item instanceof Map<?, ?> m) {
                    String num = strVal(m.get("number"));
                    String key = strVal(m.get("apiKey"));
                    if (!num.isEmpty()) targets.add(Map.of("number", num, "apiKey", key));
                }
            }
        }
        try {
            SiteSettings s = settingsRepo.findById(1L).orElse(null);
            if (s != null && s.getResidencyExtrasJson() != null) {
                Map<String, Object> extras = mapper.readValue(s.getResidencyExtrasJson(), new TypeReference<>() {});
                if (extras.get("bookingAlerts") instanceof Map<?, ?> alerts) {
                    if (metaPhoneId.isBlank()) metaPhoneId = strVal(alerts.get("metaPhoneId"));
                    if (metaToken.isBlank()) metaToken = strVal(alerts.get("metaToken"));
                    if (metaTemplate.isBlank()) metaTemplate = strVal(alerts.get("metaTemplate"));
                    if (metaLang.isBlank()) metaLang = strVal(alerts.get("metaLang"));
                    if (targets.isEmpty() && alerts.get("whatsappNumbers") instanceof List<?> savedNums) {
                        for (Object item : savedNums) {
                            if (item instanceof Map<?, ?> m && !Boolean.FALSE.equals(m.get("enabled"))) {
                                String num = strVal(m.get("number"));
                                String key = strVal(m.get("apiKey"));
                                if (!num.isEmpty()) targets.add(Map.of("number", num, "apiKey", key));
                            }
                        }
                    }
                }
            }
        } catch (Exception ignored) {}

        if (targets.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Add at least one WhatsApp number first."));
        }
        boolean useMeta = !metaPhoneId.isBlank() && !metaToken.isBlank();
        List<String> sentTo = new ArrayList<>();
        List<String> errors = new ArrayList<>();
        String testMsg = "Test WhatsApp Alert from Srinivasa Residency & Kanchi Tours Admin.\nBooking WhatsApp alerts are connected!";
        SiteSettings testSettings = settingsRepo.findById(1L).orElse(null);
        List<String> testParams = List.of(
                DateTimeFormatter.ofPattern("dd-MM-yyyy hh:mm a", Locale.ENGLISH).withZone(ZoneId.of("Asia/Kolkata")).format(java.time.Instant.now()),
                "29-12-2026 to 30-12-2026",
                "Room Booking",
                "Room 1 & Room 3 (AC)",
                "2",
                "Rs. 5,000",
                "Primary: Test Guest (+91 98765 43210)",
                resolveResidencyMapUrl(testSettings)
        );
        String testPdfUrl = buildSignedInvoicePdfUrl(0L);
        String testMediaId = null;
        if (useMeta) {
            BookingRequest sampleBooking = new BookingRequest();
            sampleBooking.setId(0L);
            sampleBooking.setBookingType("RESIDENCY");
            sampleBooking.setCustomerName("Sample Guest");
            sampleBooking.setPhone("+91 98765 43210");
            sampleBooking.setPreferredDate("29-12-2026");
            sampleBooking.setRoomName("Room 1");
            sampleBooking.setExperience("Room 1");
            sampleBooking.setAcMode("AC");
            sampleBooking.setRoomCount(1);
            sampleBooking.setGuestCount(2);
            sampleBooking.setEstimatedTotal("Rs. 2,500");
            sampleBooking.setStatus("Confirmed");
            sampleBooking.setCreatedAt(java.time.Instant.now());
            byte[] samplePdf = buildBookingInvoicePdf(sampleBooking, testSettings);
            testMediaId = uploadMetaMediaPdf(metaPhoneId, metaToken, samplePdf, "Booking-Invoice.pdf");
        }
        for (Map<String, String> t : targets) {
            String err = useMeta
                    ? sendMetaWhatsAppMessage(metaPhoneId, metaToken, t.get("number"), metaTemplate, metaLang, testParams, testMediaId != null ? testMediaId : testPdfUrl, "Booking-Invoice.pdf", testMediaId != null)
                    : sendCallMeBotWhatsApp(t.get("number"), t.get("apiKey"), testMsg);
            if (err == null) sentTo.add(t.get("number"));
            else errors.add(t.get("number") + ": " + err);
        }
        if (sentTo.isEmpty()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", String.join("; ", errors)));
        }
        return ResponseEntity.ok(Map.of("ok", true, "sentTo", sentTo, "errors", errors));
    }

    @PostMapping("/admin/booking-alerts/test-email")
    @SuppressWarnings("unchecked")
    public ResponseEntity<Map<String, Object>> sendTestAlertEmail(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody(required = false) Map<String, Object> body) {
        if (!isAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized"));
        }
        if (mailSender == null || mailFrom == null || mailFrom.isBlank()) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Mail sender is not configured on the server."));
        }
        List<String> targets = new ArrayList<>();
        if (body != null && body.get("emails") instanceof List<?> reqEmails) {
            for (Object item : reqEmails) {
                String e = strVal(item);
                if (!e.isEmpty() && e.contains("@") && !targets.contains(e)) targets.add(e);
            }
        }
        if (targets.isEmpty()) {
            try {
                SiteSettings s = settingsRepo.findById(1L).orElse(null);
                if (s != null && s.getResidencyExtrasJson() != null) {
                    Map<String, Object> extras = mapper.readValue(s.getResidencyExtrasJson(), new TypeReference<>() {});
                    if (extras.get("bookingAlerts") instanceof Map<?, ?> alerts
                            && alerts.get("emailIds") instanceof List<?> savedEmails) {
                        for (Object item : savedEmails) {
                            if (item instanceof Map<?, ?> m && !Boolean.FALSE.equals(m.get("enabled"))) {
                                String e = strVal(m.get("email"));
                                if (!e.isEmpty() && e.contains("@") && !targets.contains(e)) targets.add(e);
                            }
                        }
                    }
                }
            } catch (Exception ignored) {}
        }
        if (targets.isEmpty()) {
            targets.add(mailFrom);
        }
        try {
            for (String to : targets) {
                SimpleMailMessage mail = new SimpleMailMessage();
                mail.setFrom(mailFrom);
                mail.setTo(to);
                mail.setSubject("KpmTourism Test Booking Alert");
                mail.setText("This is a test email from Srinivasa Residency & Kanchi Tours Admin.\n\n"
                        + "Automatic booking email alerts are connected and working!");
                mailSender.send(mail);
                System.out.println("[BOOKING ALERT][TEST EMAIL] Sent to " + to);
            }
            return ResponseEntity.ok(Map.of("ok", true, "sentTo", targets));
        } catch (Exception ex) {
            System.err.println("[BOOKING ALERT][TEST EMAIL][ERROR] " + ex.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Failed to send test email: " + ex.getMessage()));
        }
    }

    private boolean isValidAdminUsername(String u) {
        if (u == null || u.isBlank()) return false;
        return "srinivasaresidency.travels@gmail.com".equalsIgnoreCase(u.trim());
    }

    private boolean isPrimaryAdminAuthorized(String authHeader) {
        if (authHeader == null || !authHeader.startsWith("Basic ")) return false;
        try {
            String base64 = authHeader.substring(6).trim();
            String decoded = new String(Base64.getDecoder().decode(base64), StandardCharsets.UTF_8);
            String[] parts = decoded.split(":", 2);
            return parts.length == 2 && isValidAdminUsername(parts[0]) && getEffectiveAdminPassword().equals(parts[1]);
        } catch (IllegalArgumentException ignored) {
            return false;
        }
    }

    private boolean isAuthorized(String authHeader) {
        if (authHeader == null || !authHeader.startsWith("Basic ")) return false;
        try {
            String base64 = authHeader.substring(6).trim();
            String decoded = new String(Base64.getDecoder().decode(base64), StandardCharsets.UTF_8);
            String[] parts = decoded.split(":", 2);
            if (parts.length != 2) return false;
            if (isValidAdminUsername(parts[0]) && getEffectiveAdminPassword().equals(parts[1])) {
                return true;
            }
            return memberRepo.findByMemberIdIgnoreCase(parts[0].trim())
                    .map(m -> m.isActive() && parts[1].equals(m.getPassword()))
                    .orElse(false);
        } catch (IllegalArgumentException ignored) {
            return false;
        }
    }
}

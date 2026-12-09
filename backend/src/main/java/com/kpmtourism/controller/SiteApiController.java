package com.kpmtourism.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.kpmtourism.model.*;
import com.kpmtourism.repository.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.net.URI;
import java.net.URLDecoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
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
    private final ObjectMapper mapper;

    @Value("${app.admin.username}")
    private String adminUsername;

    @Value("${app.admin.password}")
    private String adminPassword;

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
            ObjectMapper mapper) {
        this.settingsRepo = settingsRepo;
        this.roomRepo = roomRepo;
        this.compRepo = compRepo;
        this.facilityRepo = facilityRepo;
        this.packageRepo = packageRepo;
        this.templeRepo = templeRepo;
        this.bookingRepo = bookingRepo;
        this.mediaRepo = mediaRepo;
        this.pageViewRepo = pageViewRepo;
        this.mapper = mapper;
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "ok", "database", "oracle");
    }

    @GetMapping("/site-data")
    public ResponseEntity<Map<String, Object>> getSiteData() throws Exception {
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
            m.put("id", r.getCode() != null ? r.getCode() : "room-" + r.getId());
            m.put("name", "Room " + roomIdx);
            roomIdx++;
            m.put("capacity", r.getCapacity());
            m.put("guestsAvailable", !Boolean.FALSE.equals(r.getGuestsAvailable()));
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
            m.put("id", "pkg-" + p.getId());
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
        residency.put("offlineBookedRooms", 0);
        residency.put("availableRooms", availableRooms);
        residency.put("roomOptions", rooms);
        residency.put("complimentaryItems", comps);
        residency.put("facilities", facilities);
        Map<String, Object> siteTexts = new LinkedHashMap<>();
        Object transportOptions = null;
        Object masterTemples = null;
        Object security = null;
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
            if (extras.containsKey("security")) security = extras.get("security");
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
                .forEach(b -> bookedDatesByRoom
                        .computeIfAbsent(b.getRoomId(), k -> new ArrayList<>())
                        .add(b.getPreferredDate().trim()));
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
        if (security != null) result.put("security", security);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore().mustRevalidate())
                .header(HttpHeaders.PRAGMA, "no-cache")
                .header(HttpHeaders.EXPIRES, "0")
                .body(result);
    }

    @PostMapping("/bookings")
    @Transactional
    public ResponseEntity<?> createBooking(@RequestBody Map<String, Object> body) {
        String bookingType = String.valueOf(body.getOrDefault("bookingType", "TOUR"));
        int requestedRooms = body.get("roomCount") != null ? Integer.parseInt(String.valueOf(body.get("roomCount"))) : 1;
        String roomId = body.get("roomId") != null ? String.valueOf(body.get("roomId")).trim() : "";
        String preferredDate = strVal(body.get("date"));

        if ("RESIDENCY".equalsIgnoreCase(bookingType)) {
            final String requestedRoomId = roomId;
            List<RoomOption> allRooms = roomRepo.findAllByOrderBySortOrderAsc();
            RoomOption targetRoom = null;
            if (!requestedRoomId.isBlank()) {
                targetRoom = allRooms.stream()
                        .filter(r -> requestedRoomId.equalsIgnoreCase(r.getCode()))
                        .findFirst()
                        .orElse(null);
            }
            if (targetRoom == null) {
                targetRoom = allRooms.stream()
                        .filter(r -> !"Unavailable".equalsIgnoreCase(r.getAvailability()))
                        .findFirst()
                        .orElse(null);
            }
            if (targetRoom == null || "Unavailable".equalsIgnoreCase(targetRoom.getAvailability())) {
                return ResponseEntity.status(HttpStatus.CONFLICT)
                        .body(Map.of("error", "Selected room is already booked"));
            }
            final String finalRoomCode = targetRoom.getCode();
            boolean dateAlreadyBooked = !preferredDate.isBlank() && bookingRepo.findAllByOrderByCreatedAtDesc().stream()
                    .filter(b -> "RESIDENCY".equalsIgnoreCase(b.getBookingType()))
                    .filter(b -> !"Cancelled".equalsIgnoreCase(b.getStatus()) && !"Completed".equalsIgnoreCase(b.getStatus()))
                    .anyMatch(b -> finalRoomCode.equalsIgnoreCase(b.getRoomId()) && preferredDate.equals(b.getPreferredDate()));
            if (dateAlreadyBooked) {
                return ResponseEntity.status(HttpStatus.CONFLICT)
                        .body(Map.of("error", "Selected room is already booked on " + preferredDate));
            }
            roomId = finalRoomCode;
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
        Object guestsObj = body.get("guests");
        req.setGuestCount(guestsObj != null ? Integer.parseInt(String.valueOf(guestsObj)) : 1);
        req.setNotes(String.valueOf(body.getOrDefault("notes", "")));
        req.setStatus("Confirmed");
        return ResponseEntity.status(HttpStatus.CREATED).body(bookingRepo.save(req));
    }

    @PostMapping("/admin/login")
    public ResponseEntity<Map<String, Object>> adminLogin(@RequestBody Map<String, String> creds) {
        String u = creds.getOrDefault("username", "");
        String p = creds.getOrDefault("password", "");
        if (adminUsername.equals(u) && adminPassword.equals(p)) {
            return ResponseEntity.ok(Map.of("authenticated", true));
        }
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("authenticated", false));
    }

    @PutMapping("/admin/site-data")
    @Transactional
    @SuppressWarnings("unchecked")
    public ResponseEntity<?> updateSiteData(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload) throws Exception {
        if (!isAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized"));
        }

        Map<String, Object> res = (Map<String, Object>) payload.get("residency");
        if (res != null) {
            SiteSettings s = settingsRepo.findById(1L).orElse(new SiteSettings());
            s.setId(1L);
            s.setResidencyEyebrow(String.valueOf(res.getOrDefault("eyebrow", "")));
            s.setResidencySubtitle(String.valueOf(res.getOrDefault("subtitle", "")));
            s.setVillaTitle(String.valueOf(res.getOrDefault("villaTitle", "")));
            s.setVillaSpecsJson(mapper.writeValueAsString(res.getOrDefault("villaSpecs", List.of())));
            s.setDarshanJson(mapper.writeValueAsString(payload.getOrDefault("darshan", Map.of())));
            Map<String, Object> contactPayload = payload.get("contact") instanceof Map<?, ?>
                    ? new LinkedHashMap<>((Map<String, Object>) payload.get("contact"))
                    : new LinkedHashMap<>();
            resolveAndStoreMapEmbedQuery(contactPayload);
            s.setContactJson(mapper.writeValueAsString(contactPayload));
            if (res.containsKey("totalRooms")) {
                s.setTotalRooms(Integer.parseInt(String.valueOf(res.get("totalRooms"))));
            }
            if (res.containsKey("offlineBookedRooms")) {
                s.setOfflineBookedRooms(Integer.parseInt(String.valueOf(res.get("offlineBookedRooms"))));
            }
            Map<String, Object> extras = new LinkedHashMap<>();
            if (res.containsKey("masterBenefits")) extras.put("masterBenefits", res.get("masterBenefits"));
            if (res.containsKey("masterComplimentary")) extras.put("masterComplimentary", res.get("masterComplimentary"));
            if (res.containsKey("roomAddons")) extras.put("roomAddons", res.get("roomAddons"));
            if (res.containsKey("roomMedia")) extras.put("roomMedia", res.get("roomMedia"));
            if (res.containsKey("roomMediaByRoom")) extras.put("roomMediaByRoom", res.get("roomMediaByRoom"));
            if (res.containsKey("bookedDatesByRoom")) extras.put("bookedDatesByRoom", res.get("bookedDatesByRoom"));
            if (res.containsKey("scheduledOffersByRoom")) extras.put("scheduledOffersByRoom", res.get("scheduledOffersByRoom"));
            if (res.containsKey("fieldLocks")) extras.put("fieldLocks", res.get("fieldLocks"));
            if (res.containsKey("fieldLockPin")) extras.put("fieldLockPin", res.get("fieldLockPin"));
            if (payload.containsKey("siteTexts")) extras.put("siteTexts", payload.get("siteTexts"));
            if (payload.containsKey("transportOptions")) extras.put("transportOptions", payload.get("transportOptions"));
            if (payload.containsKey("masterTemples")) extras.put("masterTemples", payload.get("masterTemples"));
            if (payload.containsKey("security")) extras.put("security", payload.get("security"));
            s.setResidencyExtrasJson(mapper.writeValueAsString(extras));
            settingsRepo.save(s);

            List<Map<String, Object>> roomList = (List<Map<String, Object>>) res.get("roomOptions");
            if (roomList != null) {
                roomRepo.deleteAll();
                int idx = 1;
                for (Map<String, Object> rm : roomList) {
                    RoomOption r = new RoomOption();
                    r.setCode(String.valueOf(rm.getOrDefault("id", "room-" + idx)));
                    r.setName(String.valueOf(rm.getOrDefault("name", "")));
                    r.setCapacity(String.valueOf(rm.getOrDefault("capacity", "")));
                    r.setGuestsAvailable(!Boolean.FALSE.equals(rm.get("guestsAvailable")));
                    r.setAcAvailable(!Boolean.FALSE.equals(rm.get("acAvailable")));
                    r.setNonAcAvailable(!Boolean.FALSE.equals(rm.get("nonAcAvailable")));
                    r.setAvailability(String.valueOf(rm.getOrDefault("availability", "Available")));
                    r.setAcPrice(String.valueOf(rm.getOrDefault("acPrice", "")));
                    r.setNonAcPrice(String.valueOf(rm.getOrDefault("nonAcPrice", "")));
                    r.setOffer(String.valueOf(rm.getOrDefault("offer", "")));
                    r.setDescription(String.valueOf(rm.getOrDefault("description", "")));
                    if (rm.containsKey("photos")) {
                        r.setPhotosJson(mapper.writeValueAsString(rm.get("photos")));
                    }
                    r.setSortOrder(idx++);
                    roomRepo.save(r);
                }
            }

            List<Map<String, Object>> compList = (List<Map<String, Object>>) res.get("complimentaryItems");
            if (compList != null) {
                compRepo.deleteAll();
                int idx = 1;
                for (Map<String, Object> cm : compList) {
                    ComplimentaryItem c = new ComplimentaryItem();
                    c.setLabel(String.valueOf(cm.getOrDefault("label", "")));
                    c.setIncludedByDefault(Boolean.TRUE.equals(cm.get("included")));
                    c.setSortOrder(idx++);
                    compRepo.save(c);
                }
            }

            List<Map<String, Object>> facList = (List<Map<String, Object>>) res.get("facilities");
            if (facList != null) {
                facilityRepo.deleteAll();
                int idx = 1;
                for (Map<String, Object> fm : facList) {
                    FacilityItem f = new FacilityItem();
                    f.setName(String.valueOf(fm.getOrDefault("name", "")));
                    f.setIconPath(String.valueOf(fm.getOrDefault("icon", "assets/0b69a.svg")));
                    f.setSortOrder(idx++);
                    facilityRepo.save(f);
                }
            }
        }

        List<Map<String, Object>> pkgList = (List<Map<String, Object>>) payload.get("packages");
        if (pkgList != null) {
            packageRepo.deleteAll();
            int idx = 1;
            for (Map<String, Object> pm : pkgList) {
                TourPackage p = new TourPackage();
                p.setTag(String.valueOf(pm.getOrDefault("tag", "")));
                p.setName(String.valueOf(pm.getOrDefault("name", "")));
                p.setSummary(String.valueOf(pm.getOrDefault("summary", "")));
                p.setDuration(String.valueOf(pm.getOrDefault("duration", "")));
                p.setImagePath(String.valueOf(pm.getOrDefault("image", "assets/acea1.png")));
                p.setTemplesJson(mapper.writeValueAsString(pm.getOrDefault("temples", List.of())));
                p.setInclusionsJson(mapper.writeValueAsString(pm.getOrDefault("inclusions", List.of())));
                p.setPrice(String.valueOf(pm.getOrDefault("price", "")));
                p.setUnit(String.valueOf(pm.getOrDefault("unit", "per person")));
                p.setButtonStyle(String.valueOf(pm.getOrDefault("buttonStyle", "gold")));
                p.setSortOrder(idx++);
                packageRepo.save(p);
            }
        }

        List<Map<String, Object>> templeList = (List<Map<String, Object>>) payload.get("customTemples");
        if (templeList != null) {
            templeRepo.deleteAll();
            int idx = 1;
            for (Map<String, Object> tm : templeList) {
                CustomTemple t = new CustomTemple();
                t.setName(String.valueOf(tm.getOrDefault("name", "")));
                t.setDefaultSelected(Boolean.TRUE.equals(tm.get("defaultSelected")));
                t.setSortOrder(idx++);
                templeRepo.save(t);
            }
        }

        return getSiteData();
    }

    @PatchMapping("/admin/rooms/{code}/availability")
    @Transactional
    public ResponseEntity<?> updateRoomAvailability(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable String code,
            @RequestBody Map<String, String> body) {
        if (!isAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized"));
        }
        String newAvailability = "Unavailable".equalsIgnoreCase(body.get("availability")) ? "Unavailable" : "Available";
        return roomRepo.findAllByOrderBySortOrderAsc().stream()
                .filter(r -> code.equalsIgnoreCase(r.getCode()))
                .findFirst()
                .map(r -> {
                    r.setAvailability(newAvailability);
                    roomRepo.save(r);
                    return ResponseEntity.ok(Map.of("code", r.getCode(), "availability", r.getAvailability()));
                })
                .orElse(ResponseEntity.notFound().build());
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
            @RequestBody Map<String, String> body) {
        if (!isAuthorized(authHeader)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized"));
        }
        return bookingRepo.findById(id).map(b -> {
            String newStatus = body.getOrDefault("status", b.getStatus());
            b.setStatus(newStatus);
            BookingRequest saved = bookingRepo.save(b);
            if ("RESIDENCY".equalsIgnoreCase(b.getBookingType()) && b.getRoomId() != null
                    && ("Cancelled".equalsIgnoreCase(newStatus) || "Completed".equalsIgnoreCase(newStatus))) {
                roomRepo.findAllByOrderBySortOrderAsc().stream()
                        .filter(r -> b.getRoomId().equalsIgnoreCase(r.getCode()))
                        .findFirst()
                        .ifPresent(r -> {
                            r.setAvailability("Available");
                            roomRepo.save(r);
                        });
            }
            return ResponseEntity.ok(saved);
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/analytics/track")
    public ResponseEntity<?> trackPageView(@RequestBody(required = false) Map<String, String> body) {
        PageView pv = new PageView();
        String vid = body != null ? strVal(body.get("visitorId")) : "";
        pv.setVisitorId(vid.isBlank() ? UUID.randomUUID().toString() : vid);
        pv.setViewedAt(java.time.Instant.now());
        pageViewRepo.save(pv);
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
        bookingRepo.deleteById(id);
        return ResponseEntity.noContent().build();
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
        return mediaRepo.findById(id).map(asset -> {
            byte[] bytes = asset.getData();
            MediaType mediaType = MediaType.parseMediaType(
                    asset.getContentType() != null ? asset.getContentType() : "application/octet-stream");
            List<HttpRange> ranges = headers.getRange();

            if (ranges.isEmpty()) {
                return ResponseEntity.ok()
                        .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                        .contentLength(bytes.length)
                        .contentType(mediaType)
                        .body(bytes);
            }

            HttpRange range = ranges.get(0);
            long contentLength = bytes.length;
            long start = range.getRangeStart(contentLength);
            long end = Math.min(range.getRangeEnd(contentLength), contentLength - 1);
            // Cap single chunk to 1MB for smooth streaming
            if (end - start + 1 > 1024L * 1024L) {
                end = start + 1024L * 1024L - 1;
            }
            byte[] slice = Arrays.copyOfRange(bytes, (int) start, (int) end + 1);

            return ResponseEntity.status(HttpStatus.PARTIAL_CONTENT)
                    .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                    .header(HttpHeaders.CONTENT_RANGE, "bytes " + start + "-" + end + "/" + contentLength)
                    .contentLength(slice.length)
                    .contentType(mediaType)
                    .body(slice);
        }).orElse(ResponseEntity.notFound().build());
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

    private String strVal(Object v) {
        return v == null ? "" : String.valueOf(v).trim();
    }

    private boolean isAuthorized(String authHeader) {
        if (authHeader == null || !authHeader.startsWith("Basic ")) return false;
        String base64 = authHeader.substring(6);
        String decoded = new String(Base64.getDecoder().decode(base64), StandardCharsets.UTF_8);
        String[] parts = decoded.split(":", 2);
        return parts.length == 2 && adminUsername.equals(parts[0]) && adminPassword.equals(parts[1]);
    }
}

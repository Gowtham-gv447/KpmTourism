package com.kpmtourism.config;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.kpmtourism.model.*;
import com.kpmtourism.repository.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Component
public class DataSeeder implements CommandLineRunner {

    private final SiteSettingsRepository settingsRepo;
    private final RoomOptionRepository roomRepo;
    private final ComplimentaryItemRepository compRepo;
    private final FacilityItemRepository facilityRepo;
    private final TourPackageRepository packageRepo;
    private final CustomTempleRepository templeRepo;
    private final BookingRequestRepository bookingRepo;
    private final ObjectMapper mapper;

    @Value("${app.admin.username:srinivasaresidency.travels@gmail.com}")
    private String defaultAdminUsername;

    @Value("${app.admin.password:srinivasa2026}")
    private String defaultAdminPassword;

    @Value("${spring.mail.username:}")
    private String defaultAdminEmail;

    public DataSeeder(
            SiteSettingsRepository settingsRepo,
            RoomOptionRepository roomRepo,
            ComplimentaryItemRepository compRepo,
            FacilityItemRepository facilityRepo,
            TourPackageRepository packageRepo,
            CustomTempleRepository templeRepo,
            BookingRequestRepository bookingRepo,
            ObjectMapper mapper) {
        this.settingsRepo = settingsRepo;
        this.roomRepo = roomRepo;
        this.compRepo = compRepo;
        this.facilityRepo = facilityRepo;
        this.packageRepo = packageRepo;
        this.templeRepo = templeRepo;
        this.bookingRepo = bookingRepo;
        this.mapper = mapper;
    }

    private void ensureSecuritySnapshotInDb() {
        try {
            SiteSettings existing = settingsRepo.findById(1L).orElse(null);
            if (existing == null) return;
            Map<String, Object> extras = new LinkedHashMap<>();
            if (existing.getResidencyExtrasJson() != null && !existing.getResidencyExtrasJson().isBlank()) {
                extras = mapper.readValue(existing.getResidencyExtrasJson(), new TypeReference<>() {});
            }
            Map<String, Object> sec = new LinkedHashMap<>();
            if (extras.get("security") instanceof Map<?, ?> existingSec) {
                existingSec.forEach((k, v) -> sec.put(String.valueOf(k), v));
            }
            boolean changed = false;
            String existingUname = sec.containsKey("adminUsername") ? String.valueOf(sec.get("adminUsername")).trim() : "";
            if (existingUname.isBlank()
                    || "admin".equalsIgnoreCase(existingUname)
                    || "gowthamvenkatgvplays447@gmail.com".equalsIgnoreCase(existingUname)) {
                sec.put("adminUsername", "srinivasaresidency.travels@gmail.com");
                changed = true;
            }
            String existingEmail = sec.containsKey("adminEmail") ? String.valueOf(sec.get("adminEmail")).trim() : "";
            if (existingEmail.isBlank() || "gowthamvenkatgvplays447@gmail.com".equalsIgnoreCase(existingEmail)) {
                sec.put("adminEmail", "srinivasaresidency.travels@gmail.com");
                changed = true;
            }
            if (!sec.containsKey("adminPassword") || String.valueOf(sec.get("adminPassword")).isBlank()) {
                sec.put("adminPassword", defaultAdminPassword);
                changed = true;
            }
            if (changed) {
                extras.put("security", sec);
            }
            if (!Boolean.TRUE.equals(extras.get("publicLaunchBookingsCleared"))) {
                bookingRepo.deleteAll();
                extras.put("bookedDatesByRoom", new LinkedHashMap<>());
                extras.put("publicLaunchBookingsCleared", true);
                changed = true;
            }
            if (changed) {
                existing.setResidencyExtrasJson(mapper.writeValueAsString(extras));
                settingsRepo.save(existing);
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    public void run(String... args) throws Exception {
        // Seed initial data ONLY on a brand-new empty database.
        // Once SiteSettings exists, never re-seed or overwrite Admin-managed tables on restart/deploy.
        if (settingsRepo.count() > 0) {
            ensureSecuritySnapshotInDb();
            return;
        }

        SiteSettings s = new SiteSettings();
        s.setId(1L);
        s.setResidencyEyebrow("SRINIVASA RESIDENCY  /  COMFORTABLE STAY");
        s.setResidencySubtitle("Thoughtfully appointed villa and private rooms steps away from Kanchipuram’s sacred temples.");
        s.setVillaTitle("Entire Villa Stay");
        s.setVillaSpecsJson(mapper.writeValueAsString(List.of(
                "1 Spacious Hall",
                "1 Fully Equipped Kitchen",
                "1 Bedroom with Attached Bathroom",
                "1 Additional Bathroom"
        )));
        s.setDarshanJson(mapper.writeValueAsString(Map.of(
                "eyebrow", "A MOMENT OF DIVINE CONNECTION",
                "headingLine1", "A special darshan.",
                "headingLine2", "A sacred memory.",
                "templeName", "Kamakshi Amman Temple",
                "description", "Begin your spiritual journey at the heart of Kanchipuram. Let us help arrange your Special Darshan, with personal assistance and a peaceful stay close to the sacred city.",
                "inclusions", List.of("Darshan assistance", "Local coordination"),
                "price", "₹ [Price] / person",
                "noteLine1", "Darshan is subject to temple timings and availability.",
                "noteLine2", "Please confirm the current price before booking."
        )));
        s.setContactJson(mapper.writeValueAsString(Map.of(
                "phone", "+91 [Phone number]",
                "whatsapp", "+91 [WhatsApp number]",
                "email", "[Your email address]",
                "addressLine1", "[Street address]",
                "addressLine2", "Kanchipuram, Tamil Nadu [PIN]"
        )));
        settingsRepo.save(s);
        ensureSecuritySnapshotInDb();

        if (roomRepo.count() == 0) {
            roomRepo.saveAll(List.of(
                    createRoom("room-1", "Room 1", "2 Guests", "₹ 1,800", "₹ 1,300", "Cozy private room ideal for couples or solo pilgrims.", 1),
                    createRoom("room-2", "Room 2", "4 Guests", "₹ 2,800", "₹ 2,100", "Spacious room with extra bedding for families visiting temples.", 2),
                    createRoom("room-3", "Room 3", "6–8 Guests", "₹ 4,500", "₹ 3,600", "1 Hall, 1 Kitchen, 1 Bedroom with Attached Bathroom & 1 Bathroom.", 3)
            ));
        }

        if (compRepo.count() == 0) {
            compRepo.saveAll(List.of(
                    createComp("Welcome Drinks", true, 1),
                    createComp("Complimentary Snacks", true, 2),
                    createComp("Homestyle Food / Breakfast", true, 3)
            ));
        }

        if (facilityRepo.count() == 0) {
            facilityRepo.saveAll(List.of(
                    createFacility("Comfortable Rooms", "assets/0b69a.svg", 1),
                    createFacility("Complimentary Snacks", "assets/b5c7b.svg", 2),
                    createFacility("Drinks", "assets/cf67b.svg", 3),
                    createFacility("Transportation", "assets/6c8f4.svg", 4),
                    createFacility("Travel Assistance", "assets/339e4.svg", 5)
            ));
        }

        if (packageRepo.count() == 0) {
            packageRepo.saveAll(List.of(
                    createPackage("pkg-1", "01 / PACKAGE 1 · 4 TEMPLES", "The Sacred City Escape",
                            "A meaningful introduction to Kanchipuram’s four most cherished temples.",
                            "1 day · 4 Temples", "assets/acea1.png",
                            List.of("Kamakshi Amman Temple", "Ekambareswarar Temple", "Kailasanathar Temple", "Varadharaja Perumal Temple"),
                            List.of("Comfortable day-use room", "Complimentary snacks & drinks", "Private transportation & local assistance"),
                            "₹ [Price]", "per person", "gold", 1),
                    createPackage("pkg-2", "02 / PACKAGE 2 · 6 TEMPLES", "The Complete Kanchi Retreat",
                            "More time for devotion, discovery and rest across six sacred temples.",
                            "2 days · 1 night · 6 Temples", "assets/ac226.png",
                            List.of("Kamakshi Amman Temple", "Ekambareswarar Temple", "Kailasanathar Temple", "Varadharaja Perumal Temple", "Kachapeshwarar Temple", "Ulagalantha Perumal Temple"),
                            List.of("Comfortable room · 1-night stay", "Complimentary snacks & drinks", "Private transportation & local assistance"),
                            "₹ [Price]", "per person", "maroon", 2),
                    createPackage("pkg-3", "03 / PACKAGE 3 · 7 TEMPLES + SAREE SHOPPING", "Grand Kanchi & Silk Heritage",
                            "Seven revered temples paired with an authentic Kanchipuram silk saree shopping tour.",
                            "2 days · 7 Temples & Saree Shopping", "assets/34efc.png",
                            List.of("Kamakshi Amman Temple", "Ekambareswarar Temple", "Kailasanathar Temple", "Varadharaja Perumal Temple", "Kachapeshwarar Temple", "Ulagalantha Perumal Temple", "Kumarakottam Murugan Temple"),
                            List.of("Guided Kanchipuram Silk Saree Shopping", "Comfortable room & homestyle food", "Private transportation & local assistance"),
                            "₹ [Price]", "per person", "gold", 3)
            ));
        }

        if (templeRepo.count() == 0) {
            templeRepo.saveAll(List.of(
                    createTemple("Kamakshi Amman Temple", true, 1),
                    createTemple("Ekambareswarar Temple", true, 2),
                    createTemple("Kailasanathar Temple", false, 3),
                    createTemple("Varadharaja Perumal Temple", false, 4),
                    createTemple("Kachapeshwarar Temple", false, 5),
                    createTemple("Ulagalantha Perumal Temple", false, 6),
                    createTemple("Kumarakottam Murugan Temple", false, 7),
                    createTemple("Kanchipuram Silk Saree Shopping", false, 8)
            ));
        }
    }

    private RoomOption createRoom(String code, String name, String cap, String ac, String nonAc, String desc, int order) {
        RoomOption r = new RoomOption();
        r.setCode(code);
        r.setName(name);
        r.setCapacity(cap);
        r.setAcPrice(ac);
        r.setNonAcPrice(nonAc);
        r.setDescription(desc);
        r.setSortOrder(order);
        return r;
    }

    private ComplimentaryItem createComp(String label, boolean inc, int order) {
        ComplimentaryItem c = new ComplimentaryItem();
        c.setLabel(label);
        c.setIncludedByDefault(inc);
        c.setSortOrder(order);
        return c;
    }

    private FacilityItem createFacility(String name, String icon, int order) {
        FacilityItem f = new FacilityItem();
        f.setName(name);
        f.setIconPath(icon);
        f.setSortOrder(order);
        return f;
    }

    private TourPackage createPackage(String code, String tag, String name, String summary, String duration, String image,
                                      List<String> temples, List<String> inclusions, String price, String unit, String btnStyle, int order) throws Exception {
        TourPackage p = new TourPackage();
        p.setCode(code);
        p.setTag(tag);
        p.setName(name);
        p.setSummary(summary);
        p.setDuration(duration);
        p.setImagePath(image);
        p.setTemplesJson(mapper.writeValueAsString(temples));
        p.setInclusionsJson(mapper.writeValueAsString(inclusions));
        p.setPrice(price);
        p.setUnit(unit);
        p.setButtonStyle(btnStyle);
        p.setSortOrder(order);
        return p;
    }

    private CustomTemple createTemple(String name, boolean def, int order) {
        CustomTemple t = new CustomTemple();
        t.setName(name);
        t.setDefaultSelected(def);
        t.setSortOrder(order);
        return t;
    }
}

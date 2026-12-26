package com.kpmtourism;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.kpmtourism.config.DataSeeder;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class PersistenceIntegrityTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper mapper;

    @Autowired
    private DataSeeder dataSeeder;

    private String basicAuth(String user, String pass) {
        return "Basic " + Base64.getEncoder().encodeToString((user + ":" + pass).getBytes(StandardCharsets.UTF_8));
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> fetchSiteData() throws Exception {
        MvcResult res = mockMvc.perform(get("/api/site-data"))
                .andExpect(status().isOk())
                .andReturn();
        return mapper.readValue(res.getResponse().getContentAsString(StandardCharsets.UTF_8), new TypeReference<>() {});
    }

    @Test
    @SuppressWarnings("unchecked")
    void adminEditsAndEmptyListsSurviveRestartAndRepeatedSaves() throws Exception {
        Map<String, Object> data = fetchSiteData();
        Map<String, Object> residency = (Map<String, Object>) data.get("residency");
        List<Map<String, Object>> rooms = (List<Map<String, Object>>) residency.get("roomOptions");

        // Customize Room 1 name & price, and intentionally clear packages & complimentary items
        rooms.get(0).put("name", "Kanchi Royal Suite");
        rooms.get(0).put("acPrice", "₹ 2,400");
        residency.put("complimentaryItems", List.of());
        residency.put("masterComplimentary", List.of());
        residency.put("masterBenefits", List.of());
        residency.put("roomAddons", List.of());
        residency.put("scheduledOffersByRoom", Map.of(
                "room-1", List.of(Map.of("label", "15% OFF", "startDateTime", "2026-12-20T00:00", "endDateTime", "2026-12-22T23:59"))
        ));
        residency.put("fieldLocks", Map.of("room-1", List.of("name", "ac")));
        residency.put("fieldLockPin", "4321");
        data.put("packages", List.of());
        data.put("transportOptions", List.of());
        data.put("siteTexts", Map.of("heroTitle", "Custom Permanent Title", "tab1Title", "My Residency"));
        data.put("contact", Map.of("phone", "+91 90000 11111", "email", "custom@example.com"));

        mockMvc.perform(put("/api/admin/site-data")
                        .header("Authorization", basicAuth("srinivasaresidency.travels@gmail.com", "srinivasa2026"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(data)))
                .andExpect(status().isOk());

        // Simulate server restart / code push re-running DataSeeder
        dataSeeder.run();

        Map<String, Object> afterRestart = fetchSiteData();
        Map<String, Object> resAfter = (Map<String, Object>) afterRestart.get("residency");
        List<Map<String, Object>> roomsAfter = (List<Map<String, Object>>) resAfter.get("roomOptions");
        Map<String, Object> textsAfter = (Map<String, Object>) afterRestart.get("siteTexts");
        Map<String, Object> contactAfter = (Map<String, Object>) afterRestart.get("contact");

        assertEquals("Kanchi Royal Suite", roomsAfter.get(0).get("name"));
        assertEquals("₹ 2,400", roomsAfter.get(0).get("acPrice"));
        assertTrue(((List<?>) afterRestart.get("packages")).isEmpty(), "Empty packages must not be re-seeded");
        assertTrue(((List<?>) resAfter.get("complimentaryItems")).isEmpty(), "Empty complimentary must not be re-seeded");
        assertTrue(((List<?>) afterRestart.get("transportOptions")).isEmpty(), "Empty transport must remain empty");
        assertEquals("Custom Permanent Title", textsAfter.get("heroTitle"));
        assertEquals("My Residency", textsAfter.get("tab1Title"));
        assertEquals("+91 90000 11111", contactAfter.get("phone"));
        assertEquals("4321", resAfter.get("fieldLockPin"));
        assertEquals(List.of("name", "ac"), ((Map<String, Object>) resAfter.get("fieldLocks")).get("room-1"));
        assertEquals(1, ((List<?>) ((Map<String, Object>) resAfter.get("scheduledOffersByRoom")).get("room-1")).size());
    }

    @Test
    @SuppressWarnings("unchecked")
    void packageIdsRemainStableAcrossSavesAndRenames() throws Exception {
        Map<String, Object> data = fetchSiteData();
        data.put("packages", List.of(
                Map.of("id", "pkg-custom-101", "name", "Morning Darshan", "summary", "4 Temples", "buttonStyle", "gold"),
                Map.of("id", "pkg-custom-202", "name", "Evening Tour", "summary", "6 Temples", "buttonStyle", "maroon")
        ));
        data.put("masterTemples", List.of(
                Map.of("id", "mt-1", "name", "Kamakshi Amman Temple", "price", 250,
                        "packageIds", List.of("pkg-custom-101"), "packageNames", List.of("Morning Darshan"))
        ));

        mockMvc.perform(put("/api/admin/site-data")
                        .header("Authorization", basicAuth("srinivasaresidency.travels@gmail.com", "srinivasa2026"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(data)))
                .andExpect(status().isOk());

        // Rename package and save multiple times
        Map<String, Object> secondLoad = fetchSiteData();
        List<Map<String, Object>> pkgs = (List<Map<String, Object>>) secondLoad.get("packages");
        assertEquals("pkg-custom-101", pkgs.get(0).get("id"));
        assertEquals("pkg-custom-202", pkgs.get(1).get("id"));

        pkgs.get(0).put("name", "Renamed Morning Darshan");
        mockMvc.perform(put("/api/admin/site-data")
                        .header("Authorization", basicAuth("srinivasaresidency.travels@gmail.com", "srinivasa2026"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(secondLoad)))
                .andExpect(status().isOk());

        Map<String, Object> thirdLoad = fetchSiteData();
        List<Map<String, Object>> pkgsAfter = (List<Map<String, Object>>) thirdLoad.get("packages");
        assertEquals("pkg-custom-101", pkgsAfter.get(0).get("id"));
        assertEquals("Renamed Morning Darshan", pkgsAfter.get(0).get("name"));
        assertEquals("pkg-custom-202", pkgsAfter.get(1).get("id"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void adminPasswordPersistsAndIsNeverExposedPublicly() throws Exception {
        mockMvc.perform(post("/api/admin/security/password")
                        .header("Authorization", basicAuth("srinivasaresidency.travels@gmail.com", "srinivasa2026"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "currentPassword", "srinivasa2026",
                                "newPassword", "newSecret99"
                        ))))
                .andExpect(status().isOk());

        // Old password must be rejected
        mockMvc.perform(post("/api/admin/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("username", "srinivasaresidency.travels@gmail.com", "password", "srinivasa2026"))))
                .andExpect(status().isUnauthorized());

        // Legacy 'admin' username must be rejected
        mockMvc.perform(post("/api/admin/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("username", "admin", "password", "newSecret99"))))
                .andExpect(status().isUnauthorized());

        // New password must succeed
        mockMvc.perform(post("/api/admin/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("username", "srinivasaresidency.travels@gmail.com", "password", "newSecret99"))))
                .andExpect(status().isOk());

        // Public site-data must never expose adminPassword, and saving site-data must preserve it
        Map<String, Object> publicData = fetchSiteData();
        Map<String, Object> sec = (Map<String, Object>) publicData.get("security");
        assertNotNull(sec);
        assertFalse(sec.containsKey("adminPassword"));
        assertEquals(true, sec.get("hasCustomPassword"));

        mockMvc.perform(put("/api/admin/site-data")
                        .header("Authorization", basicAuth("srinivasaresidency.travels@gmail.com", "newSecret99"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(publicData)))
                .andExpect(status().isOk());

        // Password must still work after site-data PUT
        mockMvc.perform(post("/api/admin/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("username", "srinivasaresidency.travels@gmail.com", "password", "newSecret99"))))
                .andExpect(status().isOk());
    }

    @Test
    @SuppressWarnings("unchecked")
    void cancellingBookingReleasesDateWithoutUnlockingRoomLock() throws Exception {
        // Book room-1 on 2026-12-25
        MvcResult bookRes = mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "bookingType", "RESIDENCY",
                                "roomCount", 1,
                                "roomId", "room-1",
                                "roomName", "Room 1",
                                "date", "2026-12-25",
                                "name", "Test Guest",
                                "phone", "9876543210",
                                "guests", 2
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        Map<String, Object> createdBooking = mapper.readValue(bookRes.getResponse().getContentAsString(StandardCharsets.UTF_8), new TypeReference<>() {});
        Long bookingId = ((Number) createdBooking.get("id")).longValue();

        // Save site data (simulating Admin clicking Save Changes while booking is active + locking room-1)
        Map<String, Object> data = fetchSiteData();
        Map<String, Object> residency = (Map<String, Object>) data.get("residency");
        List<Map<String, Object>> rooms = (List<Map<String, Object>>) residency.get("roomOptions");
        rooms.get(0).put("availability", "Unavailable");
        mockMvc.perform(put("/api/admin/site-data")
                        .header("Authorization", basicAuth("srinivasaresidency.travels@gmail.com", "srinivasa2026"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(data)))
                .andExpect(status().isOk());

        // Cancel the booking
        mockMvc.perform(patch("/api/admin/bookings/" + bookingId)
                        .header("Authorization", basicAuth("srinivasaresidency.travels@gmail.com", "srinivasa2026"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("status", "Cancelled"))))
                .andExpect(status().isOk());

        Map<String, Object> afterCancel = fetchSiteData();
        Map<String, Object> resAfter = (Map<String, Object>) afterCancel.get("residency");
        List<Map<String, Object>> roomsAfter = (List<Map<String, Object>>) resAfter.get("roomOptions");
        Map<String, List<String>> datesAfter = (Map<String, List<String>>) resAfter.get("bookedDatesByRoom");

        assertEquals("Unavailable", roomsAfter.get(0).get("availability"), "Room lock must not be overwritten on booking cancel");
        List<String> room1Dates = datesAfter.getOrDefault("room-1", List.of());
        assertFalse(room1Dates.contains("2026-12-25"), "Cancelled booking date must be released");
    }

    @Test
    void bookingsPdfExportReturnsValidPdf() throws Exception {
        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "bookingType", "RESIDENCY",
                                "roomCount", 1,
                                "roomId", "room-1",
                                "roomName", "Room 1",
                                "date", "2026-12-28",
                                "name", "Asha",
                                "phone", "9876543210",
                                "estimatedTotal", "₹ 2,500",
                                "guests", 2,
                                "notes", "Email: asha@example.com | Address: 12 Temple St | Guests: 1) Asha (Age 30, Aadhaar 1234 5678 9012, Primary); 2) Ravi (Age 32, Aadhaar 2345 6789 0123)"
                        ))))
                .andExpect(status().isCreated());

        MvcResult pdfRes = mockMvc.perform(get("/api/admin/bookings/export.pdf")
                        .header("Authorization", basicAuth("srinivasaresidency.travels@gmail.com", "srinivasa2026")))
                .andExpect(status().isOk())
                .andReturn();
        byte[] bytes = pdfRes.getResponse().getContentAsByteArray();
        assertTrue(bytes.length > 100, "PDF should be non-empty");
        String header = new String(bytes, 0, 5, StandardCharsets.US_ASCII);
        assertEquals("%PDF-", header, "Response must start with %PDF- signature");
    }
}

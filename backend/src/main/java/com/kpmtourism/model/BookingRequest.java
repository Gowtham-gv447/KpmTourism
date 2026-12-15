package com.kpmtourism.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "KPM_BOOKING_REQUEST")
public class BookingRequest {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 1000)
    private String experience;

    private String customerName;
    private String phone;
    private String preferredDate;
    private Integer guestCount;
    private Integer roomCount = 1;
    private String roomId;
    private String roomName;
    private String acMode;
    private String addons;
    private String estimatedTotal;
    private String bookingType = "RESIDENCY";

    @Lob
    private String notes;

    @Column(length = 500)
    private String aadhaarPhotoUrl;

    private String status = "New";
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getExperience() { return experience; }
    public void setExperience(String experience) { this.experience = experience; }
    public String getCustomerName() { return customerName; }
    public void setCustomerName(String customerName) { this.customerName = customerName; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getPreferredDate() { return preferredDate; }
    public void setPreferredDate(String preferredDate) { this.preferredDate = preferredDate; }
    public Integer getGuestCount() { return guestCount; }
    public void setGuestCount(Integer guestCount) { this.guestCount = guestCount; }
    public Integer getRoomCount() { return roomCount; }
    public void setRoomCount(Integer roomCount) { this.roomCount = roomCount; }
    public String getRoomId() { return roomId; }
    public void setRoomId(String roomId) { this.roomId = roomId; }
    public String getRoomName() { return roomName; }
    public void setRoomName(String roomName) { this.roomName = roomName; }
    public String getAcMode() { return acMode; }
    public void setAcMode(String acMode) { this.acMode = acMode; }
    public String getAddons() { return addons; }
    public void setAddons(String addons) { this.addons = addons; }
    public String getEstimatedTotal() { return estimatedTotal; }
    public void setEstimatedTotal(String estimatedTotal) { this.estimatedTotal = estimatedTotal; }
    public String getBookingType() { return bookingType; }
    public void setBookingType(String bookingType) { this.bookingType = bookingType; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public String getAadhaarPhotoUrl() { return aadhaarPhotoUrl; }
    public void setAadhaarPhotoUrl(String aadhaarPhotoUrl) { this.aadhaarPhotoUrl = aadhaarPhotoUrl; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}

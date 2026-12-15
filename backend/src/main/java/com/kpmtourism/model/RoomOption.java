package com.kpmtourism.model;

import jakarta.persistence.*;

@Entity
@Table(name = "KPM_ROOM_OPTION")
public class RoomOption {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String code;
    private String name;
    private String capacity;
    private String acPrice;
    private String nonAcPrice;
    private Boolean guestsAvailable = true;
    private Boolean guestLimitEnabled = true;
    private Boolean acAvailable = true;
    private Boolean nonAcAvailable = true;
    private String availability = "Available";
    private String offer;

    @Column(length = 500)
    private String description;

    @Lob
    private String photosJson;

    private Integer sortOrder;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getCapacity() { return capacity; }
    public void setCapacity(String capacity) { this.capacity = capacity; }
    public String getAcPrice() { return acPrice; }
    public void setAcPrice(String acPrice) { this.acPrice = acPrice; }
    public String getNonAcPrice() { return nonAcPrice; }
    public void setNonAcPrice(String nonAcPrice) { this.nonAcPrice = nonAcPrice; }
    public Boolean getGuestsAvailable() { return guestsAvailable; }
    public void setGuestsAvailable(Boolean guestsAvailable) { this.guestsAvailable = guestsAvailable; }
    public Boolean getGuestLimitEnabled() { return guestLimitEnabled; }
    public void setGuestLimitEnabled(Boolean guestLimitEnabled) { this.guestLimitEnabled = guestLimitEnabled; }
    public Boolean getAcAvailable() { return acAvailable; }
    public void setAcAvailable(Boolean acAvailable) { this.acAvailable = acAvailable; }
    public Boolean getNonAcAvailable() { return nonAcAvailable; }
    public void setNonAcAvailable(Boolean nonAcAvailable) { this.nonAcAvailable = nonAcAvailable; }
    public String getAvailability() { return availability; }
    public void setAvailability(String availability) { this.availability = availability; }
    public String getOffer() { return offer; }
    public void setOffer(String offer) { this.offer = offer; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getPhotosJson() { return photosJson; }
    public void setPhotosJson(String photosJson) { this.photosJson = photosJson; }
    public Integer getSortOrder() { return sortOrder; }
    public void setSortOrder(Integer sortOrder) { this.sortOrder = sortOrder; }
}

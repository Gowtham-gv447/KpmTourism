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

    @Column(length = 500)
    private String description;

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
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public Integer getSortOrder() { return sortOrder; }
    public void setSortOrder(Integer sortOrder) { this.sortOrder = sortOrder; }
}

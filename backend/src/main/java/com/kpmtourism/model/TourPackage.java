package com.kpmtourism.model;

import jakarta.persistence.*;

@Entity
@Table(name = "KPM_TOUR_PACKAGE")
public class TourPackage {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String code;
    private String tag;
    private String name;

    @Column(length = 1000)
    private String summary;

    private String duration;
    private String imagePath;

    @Lob
    private String templesJson;

    @Lob
    private String inclusionsJson;

    private String price;
    private String unit;
    private String buttonStyle;
    private Boolean fixedTemples;
    private Boolean allowCustomTemples;
    private Integer sortOrder;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getTag() { return tag; }
    public void setTag(String tag) { this.tag = tag; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getSummary() { return summary; }
    public void setSummary(String summary) { this.summary = summary; }
    public String getDuration() { return duration; }
    public void setDuration(String duration) { this.duration = duration; }
    public String getImagePath() { return imagePath; }
    public void setImagePath(String imagePath) { this.imagePath = imagePath; }
    public String getTemplesJson() { return templesJson; }
    public void setTemplesJson(String templesJson) { this.templesJson = templesJson; }
    public String getInclusionsJson() { return inclusionsJson; }
    public void setInclusionsJson(String inclusionsJson) { this.inclusionsJson = inclusionsJson; }
    public String getPrice() { return price; }
    public void setPrice(String price) { this.price = price; }
    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }
    public String getButtonStyle() { return buttonStyle; }
    public void setButtonStyle(String buttonStyle) { this.buttonStyle = buttonStyle; }
    public Boolean getFixedTemples() { return fixedTemples; }
    public void setFixedTemples(Boolean fixedTemples) { this.fixedTemples = fixedTemples; }
    public Boolean getAllowCustomTemples() { return allowCustomTemples; }
    public void setAllowCustomTemples(Boolean allowCustomTemples) { this.allowCustomTemples = allowCustomTemples; }
    public Integer getSortOrder() { return sortOrder; }
    public void setSortOrder(Integer sortOrder) { this.sortOrder = sortOrder; }
}

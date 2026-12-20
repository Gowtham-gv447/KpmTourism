package com.kpmtourism.model;

import jakarta.persistence.*;

@Entity
@Table(name = "KPM_SITE_SETTINGS")
public class SiteSettings {
    @Id
    private Long id = 1L;

    @Column(length = 300)
    private String residencyEyebrow;

    @Column(length = 1000)
    private String residencySubtitle;

    @Column(length = 300)
    private String villaTitle;

    @Lob
    private String villaSpecsJson;

    @Lob
    private String darshanJson;

    @Lob
    private String contactJson;

    @Lob
    private String residencyExtrasJson;

    @Lob
    private String syncedDefaultJson;

    private Integer totalRooms = 3;
    private Integer offlineBookedRooms = 0;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getResidencyEyebrow() { return residencyEyebrow; }
    public void setResidencyEyebrow(String residencyEyebrow) { this.residencyEyebrow = residencyEyebrow; }
    public String getResidencySubtitle() { return residencySubtitle; }
    public void setResidencySubtitle(String residencySubtitle) { this.residencySubtitle = residencySubtitle; }
    public String getVillaTitle() { return villaTitle; }
    public void setVillaTitle(String villaTitle) { this.villaTitle = villaTitle; }
    public String getVillaSpecsJson() { return villaSpecsJson; }
    public void setVillaSpecsJson(String villaSpecsJson) { this.villaSpecsJson = villaSpecsJson; }
    public String getDarshanJson() { return darshanJson; }
    public void setDarshanJson(String darshanJson) { this.darshanJson = darshanJson; }
    public String getContactJson() { return contactJson; }
    public void setContactJson(String contactJson) { this.contactJson = contactJson; }
    public String getResidencyExtrasJson() { return residencyExtrasJson; }
    public void setResidencyExtrasJson(String residencyExtrasJson) { this.residencyExtrasJson = residencyExtrasJson; }
    public String getSyncedDefaultJson() { return syncedDefaultJson; }
    public void setSyncedDefaultJson(String syncedDefaultJson) { this.syncedDefaultJson = syncedDefaultJson; }
    public Integer getTotalRooms() { return totalRooms; }
    public void setTotalRooms(Integer totalRooms) { this.totalRooms = totalRooms; }
    public Integer getOfflineBookedRooms() { return offlineBookedRooms; }
    public void setOfflineBookedRooms(Integer offlineBookedRooms) { this.offlineBookedRooms = offlineBookedRooms; }
}

package com.kpmtourism.model;

import jakarta.persistence.*;

@Entity
@Table(name = "KPM_CUSTOM_TEMPLE")
public class CustomTemple {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;
    private Boolean defaultSelected;
    private Integer sortOrder;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public Boolean getDefaultSelected() { return defaultSelected; }
    public void setDefaultSelected(Boolean defaultSelected) { this.defaultSelected = defaultSelected; }
    public Integer getSortOrder() { return sortOrder; }
    public void setSortOrder(Integer sortOrder) { this.sortOrder = sortOrder; }
}

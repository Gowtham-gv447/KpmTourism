package com.kpmtourism.model;

import jakarta.persistence.*;

@Entity
@Table(name = "KPM_COMPLIMENTARY_ITEM")
public class ComplimentaryItem {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String label;
    private Boolean includedByDefault;
    private Integer sortOrder;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public Boolean getIncludedByDefault() { return includedByDefault; }
    public void setIncludedByDefault(Boolean includedByDefault) { this.includedByDefault = includedByDefault; }
    public Integer getSortOrder() { return sortOrder; }
    public void setSortOrder(Integer sortOrder) { this.sortOrder = sortOrder; }
}

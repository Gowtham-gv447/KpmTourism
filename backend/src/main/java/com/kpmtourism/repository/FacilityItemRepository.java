package com.kpmtourism.repository;

import com.kpmtourism.model.FacilityItem;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface FacilityItemRepository extends JpaRepository<FacilityItem, Long> {
    List<FacilityItem> findAllByOrderBySortOrderAsc();
}

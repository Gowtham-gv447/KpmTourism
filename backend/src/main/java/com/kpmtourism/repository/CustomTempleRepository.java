package com.kpmtourism.repository;

import com.kpmtourism.model.CustomTemple;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface CustomTempleRepository extends JpaRepository<CustomTemple, Long> {
    List<CustomTemple> findAllByOrderBySortOrderAsc();
}

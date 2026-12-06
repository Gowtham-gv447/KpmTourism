package com.kpmtourism.repository;

import com.kpmtourism.model.TourPackage;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface TourPackageRepository extends JpaRepository<TourPackage, Long> {
    List<TourPackage> findAllByOrderBySortOrderAsc();
}

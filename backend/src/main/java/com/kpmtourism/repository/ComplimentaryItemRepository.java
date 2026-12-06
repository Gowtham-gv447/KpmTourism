package com.kpmtourism.repository;

import com.kpmtourism.model.ComplimentaryItem;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ComplimentaryItemRepository extends JpaRepository<ComplimentaryItem, Long> {
    List<ComplimentaryItem> findAllByOrderBySortOrderAsc();
}

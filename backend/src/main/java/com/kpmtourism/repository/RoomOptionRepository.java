package com.kpmtourism.repository;

import com.kpmtourism.model.RoomOption;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface RoomOptionRepository extends JpaRepository<RoomOption, Long> {
    List<RoomOption> findAllByOrderBySortOrderAsc();
}

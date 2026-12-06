package com.kpmtourism.repository;

import com.kpmtourism.model.BookingRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface BookingRequestRepository extends JpaRepository<BookingRequest, Long> {
    List<BookingRequest> findAllByOrderByCreatedAtDesc();
}

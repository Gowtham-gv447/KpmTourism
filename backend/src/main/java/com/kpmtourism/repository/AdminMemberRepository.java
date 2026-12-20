package com.kpmtourism.repository;

import com.kpmtourism.model.AdminMember;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AdminMemberRepository extends JpaRepository<AdminMember, Long> {
    Optional<AdminMember> findByMemberIdIgnoreCase(String memberId);
    List<AdminMember> findAllByOrderByCreatedAtDesc();
}

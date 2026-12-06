package com.kpmtourism.repository;

import com.kpmtourism.model.*;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SiteSettingsRepository extends JpaRepository<SiteSettings, Long> {}

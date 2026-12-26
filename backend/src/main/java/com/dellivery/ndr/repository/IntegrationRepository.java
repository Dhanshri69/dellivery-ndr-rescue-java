package com.dellivery.ndr.repository;

import com.dellivery.ndr.entity.IntegrationEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface IntegrationRepository extends JpaRepository<IntegrationEntity, String> {
    List<IntegrationEntity> findAllByOrderByNameAsc();
}

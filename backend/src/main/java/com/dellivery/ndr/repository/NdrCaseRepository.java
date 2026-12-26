package com.dellivery.ndr.repository;

import com.dellivery.ndr.entity.NdrCase;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface NdrCaseRepository extends JpaRepository<NdrCase, String> {
    Optional<NdrCase> findByOrderId(String orderId);

    @Query("SELECT n FROM NdrCase n JOIN FETCH n.order o JOIN FETCH n.customer c WHERE n.id = :id OR o.id = :id")
    Optional<NdrCase> findDetailedByIdOrOrderId(@Param("id") String id);

    @Query("""
        SELECT n FROM NdrCase n
        JOIN FETCH n.order o
        JOIN FETCH n.customer c
        WHERE (:reason IS NULL OR n.reason = :reason)
          AND (:status IS NULL OR n.status = :status)
          AND (:language IS NULL OR n.detectedLanguage = :language)
          AND (:search IS NULL OR
               LOWER(o.id) LIKE LOWER(CONCAT('%', :search, '%')) OR
               LOWER(c.name) LIKE LOWER(CONCAT('%', :search, '%')) OR
               LOWER(c.phone) LIKE LOWER(CONCAT('%', :search, '%')) OR
               LOWER(o.awbNumber) LIKE LOWER(CONCAT('%', :search, '%')) OR
               LOWER(o.brandName) LIKE LOWER(CONCAT('%', :search, '%')))
        ORDER BY n.updatedAt DESC
        """)
    List<NdrCase> searchCases(
        @Param("search") String search,
        @Param("reason") String reason,
        @Param("status") String status,
        @Param("language") String language
    );

    @Query("SELECT n FROM NdrCase n JOIN FETCH n.order JOIN FETCH n.customer ORDER BY n.updatedAt DESC")
    List<NdrCase> findAllDetailedOrderByUpdatedAtDesc();

    long countByStatus(String status);

    @Query("SELECT COUNT(n) FROM NdrCase n WHERE n.status IN ('pending', 'ai_active', 'awaiting_customer', 'awaiting_confirmation')")
    long countPendingActive();

    @Query("SELECT COALESCE(SUM(o.codAmount), 0) FROM NdrCase n JOIN n.order o WHERE n.status IN ('pending', 'ai_active', 'awaiting_customer', 'awaiting_confirmation', 'escalated')")
    BigDecimal sumCodAtRisk();

    @Query("SELECT COALESCE(SUM(o.codAmount), 0) FROM NdrCase n JOIN n.order o WHERE n.status = 'recovered'")
    BigDecimal sumCodRecovered();

    @Modifying
    @Query("UPDATE NdrCase n SET n.rtoCostEstimate = :cost, n.updatedAt = :updatedAt")
    int updateAllRtoCostEstimates(@Param("cost") BigDecimal cost, @Param("updatedAt") Instant updatedAt);
}

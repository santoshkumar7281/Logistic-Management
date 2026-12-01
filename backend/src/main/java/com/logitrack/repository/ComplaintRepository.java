package com.logitrack.repository;

import com.logitrack.entity.Complaint;
import com.logitrack.entity.enums.ComplaintStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ComplaintRepository extends JpaRepository<Complaint, Long> {

    List<Complaint> findByCustomer_UserIdOrderByCreatedAtDesc(Long customerId);

    Page<Complaint> findAllByOrderByCreatedAtDesc(Pageable pageable);

    Page<Complaint> findByComplaintStatusOrderByCreatedAtDesc(ComplaintStatus status, Pageable pageable);

    long countByComplaintStatus(ComplaintStatus status);
}


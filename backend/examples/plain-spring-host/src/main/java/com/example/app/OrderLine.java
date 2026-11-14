package com.example.app;

import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import org.hibernate.annotations.SQLRestriction;

/**
 * An entity of the existing application with a rule the dashboards must respect: cancelled order
 * lines stay in the table (soft delete) and are invisible to every query on the entity.
 */
@Entity
@Table(name = "order_line")
@SQLRestriction("deleted = false")
public class OrderLine {

    @Id
    @GeneratedValue
    private Long id;

    /** UTC wall time. */
    private LocalDateTime orderDate;

    private String region;
    private BigDecimal netAmount;
    private boolean deleted;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Customer customer;

    protected OrderLine() {}

    public OrderLine(Customer customer, LocalDateTime orderDate, String region, BigDecimal netAmount) {
        this.customer = customer;
        this.orderDate = orderDate;
        this.region = region;
        this.netAmount = netAmount;
    }

    public Long getId() {
        return id;
    }

    /** Soft delete. */
    public void cancel() {
        this.deleted = true;
    }
}

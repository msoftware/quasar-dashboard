package com.example.app;

import com.querydsl.jpa.impl.JPAQueryFactory;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import org.springframework.transaction.annotation.Transactional;

/** A service of the existing application: JPA for writes, QueryDSL for reads, {@code @Transactional}. */
public class OrderService {

    private final EntityManager em;
    private final JPAQueryFactory queryFactory;

    OrderService(EntityManager em, JPAQueryFactory queryFactory) {
        this.em = em;
        this.queryFactory = queryFactory;
    }

    @Transactional
    public long addCustomer(String segment) {
        Customer customer = new Customer(segment);
        em.persist(customer);
        return customer.getId();
    }

    @Transactional
    public long addOrderLine(long customerId, LocalDateTime orderDate, String region, BigDecimal netAmount) {
        OrderLine line = new OrderLine(em.getReference(Customer.class, customerId), orderDate, region, netAmount);
        em.persist(line);
        return line.getId();
    }

    /** Soft delete: the row stays, the entity is gone for every query. */
    @Transactional
    public void cancel(long orderLineId) {
        em.find(OrderLine.class, orderLineId).cancel();
    }

    @Transactional(readOnly = true)
    public long countOrderLines() {
        QOrderLine line = QOrderLine.orderLine;
        Long count = queryFactory.select(line.count()).from(line).fetchOne();
        return count == null ? 0 : count;
    }

    /** Net revenue of a region as the application computes it. */
    @Transactional(readOnly = true)
    public BigDecimal revenue(String region) {
        QOrderLine line = QOrderLine.orderLine;
        BigDecimal sum = queryFactory.select(line.netAmount.sumAggregate()).from(line).where(line.region.eq(region)).fetchOne();
        return sum == null ? BigDecimal.ZERO : sum;
    }
}

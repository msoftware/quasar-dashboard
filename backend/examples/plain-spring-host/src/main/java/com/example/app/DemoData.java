package com.example.app;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * A few orders for the runnable example. Seven live order lines and a cancelled one:
 *
 * <pre>
 * EMEA  1900.00  (3 order lines)
 * AMER   930.00  (2)
 * APAC   485.00  (2, plus a cancelled line of 15.00)
 * total 3315.00  (7)
 * </pre>
 *
 * The browser tests of the frontend ({@code frontend/e2e}) rely on these numbers.
 */
final class DemoData {

    private DemoData() {}

    static void seed(OrderService orders) {
        long b2b = orders.addCustomer("B2B");
        long b2c = orders.addCustomer("B2C");
        orders.addOrderLine(b2b, LocalDateTime.parse("2026-03-01T10:00:00"), "EMEA", new BigDecimal("1200.00"));
        orders.addOrderLine(b2b, LocalDateTime.parse("2026-03-02T11:30:00"), "AMER", new BigDecimal("830.50"));
        orders.addOrderLine(b2c, LocalDateTime.parse("2026-03-03T09:15:00"), "EMEA", new BigDecimal("59.90"));
        orders.cancel(orders.addOrderLine(b2c, LocalDateTime.parse("2026-03-04T16:45:00"), "APAC", new BigDecimal("15.00")));
        orders.addOrderLine(b2b, LocalDateTime.parse("2026-03-05T08:00:00"), "APAC", new BigDecimal("410.00"));
        orders.addOrderLine(b2c, LocalDateTime.parse("2026-03-06T14:20:00"), "AMER", new BigDecimal("99.50"));
        orders.addOrderLine(b2b, LocalDateTime.parse("2026-04-02T10:10:00"), "EMEA", new BigDecimal("640.10"));
        orders.addOrderLine(b2c, LocalDateTime.parse("2026-04-03T13:05:00"), "APAC", new BigDecimal("75.00"));
    }
}

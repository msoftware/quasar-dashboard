package com.example.reporting;

import static de.jentsch.quasardashboard.model.Models.NUMERIC;
import static de.jentsch.quasardashboard.model.Models.STRING;
import static de.jentsch.quasardashboard.model.Models.TEMPORAL;

import de.jentsch.quasardashboard.metadata.DatabaseRepository;
import de.jentsch.quasardashboard.metadata.DatasetRepository;
import de.jentsch.quasardashboard.metadata.DatasetRepository.ColumnDefinition;
import de.jentsch.quasardashboard.metadata.DatasetRepository.DatasetDefinition;
import de.jentsch.quasardashboard.metadata.DatasetRepository.MetricDefinition;
import java.time.Instant;
import java.util.List;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Registers the databases and datasets the dashboards may query. Idempotent: fixed ids, only
 * missing entries are inserted, so it runs on every start.
 */
@Component
class DashboardCatalog implements ApplicationRunner {

    static final long WAREHOUSE = 1;
    static final long ORDERS = 1;

    private final DatabaseRepository databases;
    private final DatasetRepository datasets;

    DashboardCatalog(DatabaseRepository databases, DatasetRepository datasets) {
        this.databases = databases;
        this.datasets = datasets;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (databases.find(WAREHOUSE).isEmpty()) databases.insert(WAREHOUSE, "warehouse", "postgresql");
        if (!datasets.exists(ORDERS)) {
            datasets.insert(new DatasetDefinition(
                    ORDERS,
                    WAREHOUSE,
                    "orders",
                    "shop",
                    "One row per order line.",
                    "order_date",
                    List.of(
                            ColumnDefinition.of("order_date", "TIMESTAMP", TEMPORAL),
                            ColumnDefinition.of("region", "VARCHAR", STRING),
                            new ColumnDefinition("customer_id", "Customer", "BIGINT", NUMERIC, false, false, true, null),
                            ColumnDefinition.of("amount", "NUMERIC(12,2)", NUMERIC)),
                    List.of(
                            new MetricDefinition("orders", "Orders", "COUNT(*)", ",d", null),
                            new MetricDefinition("revenue", "Revenue", "SUM(amount)", "€,.2f", "Net revenue")),
                    Instant.parse("2026-01-01T00:00:00Z")));
        }
    }
}

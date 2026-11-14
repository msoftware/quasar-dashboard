package com.example.app.bi;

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
import org.springframework.beans.factory.InitializingBean;
import org.springframework.transaction.support.TransactionTemplate;

/** Registers the datasets the dashboards may query. Idempotent: fixed ids, only missing entries. */
public class BiCatalog implements InitializingBean {

    public static final long REPORTING = 1;
    public static final long ORDER_FACTS = 1;

    private final DatabaseRepository databases;
    private final DatasetRepository datasets;
    private final TransactionTemplate tx;

    BiCatalog(DatabaseRepository databases, DatasetRepository datasets, TransactionTemplate tx) {
        this.databases = databases;
        this.datasets = datasets;
        this.tx = tx;
    }

    @Override
    public void afterPropertiesSet() {
        // one transaction: a dataset is several inserts into four tables
        tx.executeWithoutResult(status -> {
            if (databases.find(REPORTING).isEmpty()) databases.insert(REPORTING, "reporting", "postgresql");
            if (!datasets.exists(ORDER_FACTS)) {
                datasets.insert(new DatasetDefinition(ORDER_FACTS, REPORTING, "order_facts", "bi", "One row per order line.", "order_date",
                        List.of(
                                ColumnDefinition.of("order_date", "TIMESTAMP", TEMPORAL),
                                ColumnDefinition.of("region", "VARCHAR", STRING),
                                ColumnDefinition.of("customer_segment", "VARCHAR", STRING),
                                new ColumnDefinition("order_line_id", "Order line", "BIGINT", NUMERIC, false, false, true, null),
                                ColumnDefinition.of("net_amount", "NUMERIC(19,2)", NUMERIC)),
                        List.of(
                                new MetricDefinition("order_lines", "Order lines", "COUNT(*)", ",d", null),
                                new MetricDefinition("revenue", "Revenue", "SUM(net_amount)", ",.2f", "Net revenue")),
                        Instant.parse("2026-01-01T00:00:00Z")));
            }
        });
    }
}

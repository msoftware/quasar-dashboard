package com.example.app.bi;

import com.example.app.QCustomer;
import com.example.app.QOrderLine;
import com.querydsl.core.Tuple;
import com.querydsl.jpa.impl.JPAQueryFactory;
import de.jentsch.quasardashboard.query.ResultCache;
import java.sql.Timestamp;
import java.util.List;
import javax.sql.DataSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Fills the reporting table from the application's data. The rows come from a QueryDSL query on
 * the entities, so soft deletes, tenant predicates and joins are the application's own rules.
 */
public class OrderFactsExport {

    private final JPAQueryFactory queryFactory;
    private final JdbcTemplate bi;
    private final TransactionTemplate biTx;
    private final ResultCache cache;

    OrderFactsExport(JPAQueryFactory queryFactory, DataSource biDataSource, ResultCache cache) {
        this.queryFactory = queryFactory;
        this.bi = new JdbcTemplate(biDataSource);
        this.biTx = new TransactionTemplate(new DataSourceTransactionManager(biDataSource));
        this.cache = cache;
    }

    /**
     * Full reload: fine for small tables; large ones load increments by a change timestamp.
     *
     * @return the number of rows in the reporting table
     */
    public int run() {
        QOrderLine line = QOrderLine.orderLine;
        QCustomer customer = QCustomer.customer;
        List<Tuple> rows = queryFactory
                .select(line.id, line.orderDate, line.region, customer.segment, line.netAmount)
                .from(line)
                .join(line.customer, customer)
                .fetch();
        List<Object[]> values = rows.stream()
                .map(r -> new Object[] {r.get(line.id), Timestamp.valueOf(r.get(line.orderDate)), r.get(line.region),
                    r.get(customer.segment), r.get(line.netAmount)})
                .toList();
        // delete and insert in one transaction: readers never see an empty table
        biTx.executeWithoutResult(status -> {
            bi.update("DELETE FROM bi.order_facts");
            bi.batchUpdate("INSERT INTO bi.order_facts (order_line_id, order_date, region, customer_segment, net_amount) VALUES (?, ?, ?, ?, ?)",
                    values);
        });
        // cached chart results are stale now
        cache.clear();
        return values.size();
    }
}

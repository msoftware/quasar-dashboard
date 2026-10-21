package com.example.reporting;

import static org.assertj.core.api.Assertions.assertThat;

import de.jentsch.quasardashboard.model.Models;
import de.jentsch.quasardashboard.model.Models.DatabaseRef;
import de.jentsch.quasardashboard.model.Models.Dataset;
import de.jentsch.quasardashboard.model.Models.DatasetColumn;
import de.jentsch.quasardashboard.model.Models.DatasetMetric;
import de.jentsch.quasardashboard.query.CompiledQuery;
import de.jentsch.quasardashboard.query.QueryCompiler;
import de.jentsch.quasardashboard.query.QueryExecutor;
import de.jentsch.quasardashboard.query.QueryObject;
import de.jentsch.quasardashboard.query.QueryResult;
import de.jentsch.quasardashboard.sql.SqlDialects;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;
import tools.jackson.databind.json.JsonMapper;

/** The query engine on DuckDB with an own dialect (no Spring context needed). */
class DuckDbDialectTest {

    private static final Instant NOW = Instant.parse("2026-03-31T00:00:00Z");
    private static final JsonMapper MAPPER = JsonMapper.builder().build();
    private static SingleConnectionDataSource duckdb;

    private static final Dataset ORDERS = new Dataset(1, "orders", null, new DatabaseRef(1, "duck"), null, "ts",
            List.of(column(1, "ts", "TIMESTAMP", Models.TEMPORAL), column(2, "region", "VARCHAR", Models.STRING),
                    column(3, "amount", "DECIMAL(12,2)", Models.NUMERIC), column(4, "qty", "INTEGER", Models.NUMERIC)),
            List.of(new DatasetMetric(1, "revenue", null, "SUM(amount)", null, null)), "2026-01-01T00:00:00.000Z");

    private static DatasetColumn column(long id, String name, String type, int generic) {
        return new DatasetColumn(id, name, null, type, generic, generic == Models.TEMPORAL, true, true, null);
    }

    @BeforeAll
    static void data() {
        duckdb = new SingleConnectionDataSource("jdbc:duckdb:", true);
        JdbcTemplate jdbc = new JdbcTemplate(duckdb);
        jdbc.execute("CREATE TABLE orders (ts TIMESTAMP, region VARCHAR, amount DECIMAL(12,2), qty INTEGER)");
        jdbc.execute("INSERT INTO orders VALUES (TIMESTAMP '2026-01-10 10:07:00', 'emea', 10.5, 1), "
                + "(TIMESTAMP '2026-01-10 10:20:00', 'EMEA', 4.5, 2), (TIMESTAMP '2026-02-01 08:00:00', 'AMER', 100, 3), "
                + "(TIMESTAMP '2026-03-15 09:00:00', 'APAC', 7, 4), (TIMESTAMP '2026-03-16 09:00:00', NULL, 1, 1)");
    }

    @AfterAll
    static void close() {
        duckdb.destroy();
    }

    private static QueryResult run(String json, String resultType) {
        CompiledQuery q = QueryCompiler.compile(ORDERS, QueryObject.parse(MAPPER.readTree(json)), resultType, new DuckDbDialect(), NOW);
        return new QueryExecutor().execute(q, duckdb, resultType, NOW);
    }

    @Test
    void isSelectedByProductName() {
        assertThat(new SqlDialects(List.of(new DuckDbDialect())).forDataSource(duckdb).name()).isEqualTo("duckdb");
    }

    @Test
    void monthAndMinuteBuckets() {
        assertThat(run("""
                {"columns":["ts"],"metrics":["revenue"],"time_grain":"P1M","time_range":"Last quarter"}""", "full").data())
                .containsExactly(
                        Map.of("ts", 1767225600000L, "revenue", 15L),
                        Map.of("ts", 1769904000000L, "revenue", 100L),
                        Map.of("ts", 1772323200000L, "revenue", 8L));
        assertThat(run("""
                {"columns":["ts"],"metrics":[{"expressionType":"SIMPLE","aggregate":"COUNT","column":null,"label":"n"}],
                 "time_grain":"PT15M","filters":[{"col":"ts","op":"TEMPORAL_RANGE","val":"2026-01-10 : 2026-01-11"}]}""", "full").data())
                .containsExactly(Map.of("ts", 1768039200000L, "n", 1L), Map.of("ts", 1768040100000L, "n", 1L));
    }

    @Test
    void filtersAveragesSeriesLimitAndPaging() {
        assertThat(run("""
                {"columns":["region"],"metrics":[{"expressionType":"SIMPLE","aggregate":"AVG","column":{"column_name":"qty"},"label":"avg_qty"}],
                 "filters":[{"col":"region","op":"ILIKE","val":"e%"}]}""", "full").data())
                .containsExactly(Map.of("region", "EMEA", "avg_qty", 2L), Map.of("region", "emea", "avg_qty", 1L));
        assertThat(run("""
                {"columns":["ts","region"],"metrics":["revenue"],"time_grain":"P1Y","series_limit":2}""", "full").data())
                .extracting(r -> r.get("region")).containsExactly("AMER", "emea");
        QueryResult page = run("""
                {"columns":["region"],"metrics":["revenue"],"orderby":[["revenue",false]],"row_limit":2,"row_offset":1}""", "full");
        assertThat(page.data()).extracting(r -> r.get("region")).containsExactly("emea", "APAC");
        QueryResult samples = run("""
                {"columns":[],"metrics":null,"orderby":[["region",true]],"row_limit":2}""", "samples");
        assertThat(samples.rowcount()).isEqualTo(5);
        assertThat(samples.data()).extracting(r -> r.get("region")).containsExactly("AMER", "APAC");
    }
}

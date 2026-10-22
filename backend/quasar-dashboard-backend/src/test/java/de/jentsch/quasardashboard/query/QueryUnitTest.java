package de.jentsch.quasardashboard.query;

import static org.assertj.core.api.Assertions.assertThat;

import de.jentsch.quasardashboard.model.Models;
import de.jentsch.quasardashboard.model.Models.DatabaseRef;
import de.jentsch.quasardashboard.model.Models.Dataset;
import de.jentsch.quasardashboard.model.Models.DatasetColumn;
import de.jentsch.quasardashboard.model.Models.DatasetMetric;
import de.jentsch.quasardashboard.sql.H2Dialect;
import de.jentsch.quasardashboard.sql.PostgresDialect;
import de.jentsch.quasardashboard.sql.Sql;
import de.jentsch.quasardashboard.sql.SqlDialect;
import de.jentsch.quasardashboard.time.TimeGrain;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** SQL generation, value mapping, CSV and the result cache without a database. */
class QueryUnitTest {

    private static final JsonMapper MAPPER = JsonMapper.builder().build();
    private static final Instant NOW = Instant.parse("2026-06-30T00:00:00Z");

    private static DatasetColumn column(String name, int type) {
        return new DatasetColumn(name.hashCode(), name, null, "X", type, type == Models.TEMPORAL, true, true, null);
    }

    private static final Dataset ORDERS = new Dataset(1, "orders", "shop", new DatabaseRef(1, "db"), null, "ts",
            List.of(column("ts", Models.TEMPORAL), column("region", Models.STRING), column("amount", Models.NUMERIC),
                    column("returned", Models.BOOLEAN)),
            List.of(new DatasetMetric(1, "revenue", null, "SUM(amount)", null, null)), "2026-01-01T00:00:00.000Z");

    private static CompiledQuery compile(String json, SqlDialect dialect, String resultType) {
        return QueryCompiler.compile(ORDERS, QueryObject.parse(MAPPER.readTree(json)), resultType, dialect, NOW);
    }

    @Test
    void buildsGroupedSqlWithBinaryCollationOnPostgres() {
        CompiledQuery q = compile("""
                {"columns":["ts","region"],"metrics":["revenue",{"expressionType":"SIMPLE","aggregate":"AVG",
                 "column":{"column_name":"amount"},"label":"avg"}],"filters":[{"col":"region","op":">","val":"M"}],
                 "time_grain":"PT15M","time_range":"Last week","orderby":[["revenue",false]],"row_limit":5,"row_offset":2}
                """, new PostgresDialect(), "full");
        String sql = q.main().text();
        assertThat(sql)
                .contains("date_bin(INTERVAL '15 minutes', CAST(\"ts\" AS TIMESTAMP), TIMESTAMP '2000-01-01 00:00:00') AS qd_c0")
                .contains("\"region\" COLLATE \"C\" AS qd_c1")
                .contains("(SUM(amount)) AS qd_m0")
                .contains("AVG(CAST(\"amount\" AS DOUBLE PRECISION)) AS qd_m1")
                .contains("FROM \"shop\".\"orders\"")
                .contains("(\"ts\" >= ? AND \"ts\" < ?)")
                .contains("(\"region\" COLLATE \"C\" > ?)")
                .contains("ORDER BY 3 DESC NULLS LAST, 1 ASC NULLS LAST, 2 ASC NULLS LAST")
                .endsWith(" LIMIT 5 OFFSET 2");
        assertThat(q.main().params()).containsExactly(LocalDateTime.parse("2026-06-23T00:00"), LocalDateTime.parse("2026-06-30T00:00"), "M");
        assertThat(q.main().display()).contains("\"ts\" >= '2026-06-23 00:00:00'").contains("> 'M'");
        assertThat(q.appliedFilters()).containsExactly("ts", "region");
        assertThat(q.fromDttm()).isEqualTo(Instant.parse("2026-06-23T00:00:00Z").toEpochMilli());
    }

    @Test
    void rendersEachOrderPositionOnce() {
        CompiledQuery q = compile("""
                {"columns":["ts","region"],"metrics":["revenue"],"orderby":[["region",false],["revenue",true],["region",true]]}
                """, new H2Dialect(), "full");
        assertThat(q.main().text()).endsWith(" ORDER BY 2 DESC NULLS LAST, 3 ASC NULLS LAST, 1 ASC NULLS LAST LIMIT 50000");
    }

    @Test
    void usesH2FunctionsForTimeGrains() {
        H2Dialect h2 = new H2Dialect();
        assertThat(h2.timeGrain("\"ts\"", TimeGrain.WEEK)).isEqualTo("DATE_TRUNC('ISO_WEEK', CAST(\"ts\" AS TIMESTAMP))");
        assertThat(h2.timeGrain("\"ts\"", TimeGrain.QUARTER)).isEqualTo("DATE_TRUNC('QUARTER', CAST(\"ts\" AS TIMESTAMP))");
        assertThat(h2.timeGrain("\"ts\"", TimeGrain.FIVE_MINUTES)).startsWith("DATEADD(MINUTE, CAST(FLOOR(DATEDIFF(MINUTE");
        assertThat(h2.binaryCollation("x")).isEqualTo("x");
        assertThat(h2.supports("H2")).isTrue();
        assertThat(h2.supports("PostgreSQL")).isFalse();
        PostgresDialect pg = new PostgresDialect();
        assertThat(pg.timeGrain("\"ts\"", TimeGrain.MONTH)).isEqualTo("date_trunc('month', CAST(\"ts\" AS TIMESTAMP))");
        assertThat(pg.supports("PostgreSQL")).isTrue();
        assertThat(pg.supports(null)).isFalse();
        assertThat(pg.name()).isEqualTo("postgresql");
        assertThat(h2.name()).isEqualTo("h2");
        assertThat(pg.quote("a\"b")).isEqualTo("\"a\"\"b\"");
        assertThat(pg.limitOffset(null, 0)).isEmpty();
        assertThat(pg.restartIdentity("t", "id", 5)).isEqualTo("ALTER TABLE t ALTER COLUMN id RESTART WITH 5");
    }

    @Test
    void buildsSeriesLimitJoinAndSamplesCount() {
        CompiledQuery series = compile("""
                {"columns":["ts","region"],"metrics":["revenue"],"series_limit":2,"time_grain":"P1D"}""", new H2Dialect(), "full");
        assertThat(series.main().text())
                .contains(" qd_t JOIN (SELECT \"region\" AS qd_s0 FROM \"shop\".\"orders\" GROUP BY \"region\" ORDER BY (SUM(amount)) DESC NULLS LAST, 1 ASC NULLS LAST LIMIT 2) qd_top")
                .contains("\"region\" IS NOT DISTINCT FROM qd_top.qd_s0");
        CompiledQuery samples = compile("""
                {"columns":[],"metrics":["revenue"],"filters":[{"col":"returned","op":"IS TRUE"}],"orderby":[["region",true]],
                 "row_limit":3}""", new H2Dialect(), "samples");
        assertThat(samples.count().text()).isEqualTo("SELECT COUNT(*) FROM \"shop\".\"orders\" WHERE (\"returned\" IS TRUE)");
        assertThat(samples.colnames()).containsExactly("ts", "region", "amount", "returned");
        assertThat(samples.main().text()).contains("ORDER BY \"region\" ASC NULLS LAST LIMIT 3");
    }

    @Test
    void coercesFilterValuesToColumnTypes() {
        assertThat(QueryCompiler.coerce(column("a", Models.NUMERIC), MAPPER.readTree("\" 12.5 \""))).isEqualTo(new BigDecimal("12.5"));
        assertThat(QueryCompiler.coerce(column("a", Models.NUMERIC), MAPPER.readTree("3"))).isEqualTo(new BigDecimal("3"));
        assertThat(QueryCompiler.coerce(column("t", Models.TEMPORAL), MAPPER.readTree("0"))).isEqualTo(LocalDateTime.parse("1970-01-01T00:00"));
        assertThat(QueryCompiler.coerce(column("t", Models.TEMPORAL), MAPPER.readTree("\"2026-06-01T10:00:00Z\"")))
                .isEqualTo(LocalDateTime.parse("2026-06-01T10:00"));
        assertThat(QueryCompiler.coerce(column("b", Models.BOOLEAN), MAPPER.readTree("\"false\""))).isEqualTo(false);
        assertThat(QueryCompiler.coerce(column("b", Models.BOOLEAN), MAPPER.readTree("true"))).isEqualTo(true);
        assertThat(QueryCompiler.coerce(column("s", Models.STRING), MAPPER.readTree("1.50"))).isEqualTo("1.5");
        assertThat(QueryCompiler.coerce(column("s", Models.STRING), MAPPER.readTree("false"))).isEqualTo("false");
    }

    @Test
    void displayInlinesLiteralsOutsideQuotes() {
        Sql sql = new Sql("SELECT '?' AS \"q?\", ? , ?, ?, ?, ?, ?, ?", Arrays.asList(
                "it's", 5, true, null, new BigDecimal("1.50"), LocalDate.parse("2026-01-02"), Instant.parse("2026-01-02T03:04:05Z")));
        assertThat(sql.display()).isEqualTo(
                "SELECT '?' AS \"q?\", 'it''s' , 5, TRUE, NULL, 1.50, '2026-01-02', '2026-01-02 03:04:05'");
        assertThat(Sql.escapeLike("50%_a\\b")).isEqualTo("50\\%\\_a\\\\b");
        Sql.Builder builder = new Sql.Builder();
        assertThat(builder.isEmpty()).isTrue();
        assertThat(builder.append("x = ?", 1).build().params()).containsExactly(1);
    }

    @Test
    void normalizesJdbcValuesToJson() {
        assertThat(QueryExecutor.normalize(LocalDateTime.parse("2026-06-30T00:00"), 2)).isEqualTo(1782777600000L);
        assertThat(QueryExecutor.normalize(LocalDate.parse("2026-06-30"), 2)).isEqualTo(1782777600000L);
        assertThat(QueryExecutor.normalize(OffsetDateTime.parse("2026-06-30T02:00+02:00"), 2)).isEqualTo(1782777600000L);
        assertThat(QueryExecutor.normalize(new java.util.Date(5), 2)).isEqualTo(5L);
        assertThat(QueryExecutor.normalize(7, 0)).isEqualTo(7L);
        assertThat(QueryExecutor.normalize((short) 7, 0)).isEqualTo(7L);
        assertThat(QueryExecutor.normalize(BigInteger.TEN, 0)).isEqualTo(10L);
        assertThat(QueryExecutor.normalize(BigInteger.TWO.pow(70), 0)).isEqualTo(Math.pow(2, 70));
        assertThat(QueryExecutor.normalize(new BigDecimal("660.00"), 0)).isEqualTo(660L);
        assertThat(QueryExecutor.normalize(new BigDecimal("1440210.04"), 0)).isEqualTo(1440210.04);
        assertThat(QueryExecutor.normalize(1440210.040000001, 0)).isEqualTo(1440210.04);
        assertThat(QueryExecutor.normalize(0.1 + 0.2, 0)).isEqualTo(0.3);
        assertThat(QueryExecutor.normalize(2.5f, 0)).isEqualTo(2.5);
        assertThat(QueryExecutor.normalize(Double.NaN, 0)).isNull();
        assertThat(QueryExecutor.normalize(0.0, 0)).isEqualTo(0L);
        assertThat(QueryExecutor.normalize(new java.util.concurrent.atomic.AtomicLong(3), 0)).isEqualTo(3L);
        assertThat(QueryExecutor.normalize(new StringBuilder("x"), 1)).isEqualTo("x");
        assertThat(QueryExecutor.normalize(null, 1)).isNull();
    }

    @Test
    void writesRfc4180Csv() {
        Map<String, Object> first = new LinkedHashMap<>();
        first.put("a", "x,y");
        first.put("b", "say \"hi\"");
        first.put("t", 0L);
        Map<String, Object> second = new LinkedHashMap<>();
        second.put("a", null);
        second.put("b", " padded");
        second.put("t", 1.0E7);
        QueryResult result = new QueryResult(List.of("a", "b", "t"), List.of(1, 1, 0), 2, List.of(first, second), List.of(), List.of(),
                null, null, null, false, "now");
        assertThat(CsvWriter.write(result)).isEqualTo("a,b,t\r\n\"x,y\",\"say \"\"hi\"\"\",0\r\n,\" padded\",10000000\r\n");
        assertThat(CsvWriter.cell(0L, true)).isEqualTo("1970-01-01T00:00:00.000Z");
        assertThat(CsvWriter.text(1.5e-9)).isEqualTo("1.5E-9");
        assertThat(CsvWriter.text(0.25)).isEqualTo("0.25");
    }

    @Test
    void neutralizesTextThatSpreadsheetsWouldRunAsAFormula() {
        assertThat(CsvWriter.cell("=HYPERLINK(\"http://x\")", false)).isEqualTo("\"'=HYPERLINK(\"\"http://x\"\")\"");
        assertThat(CsvWriter.cell("+1", false)).isEqualTo("'+1");
        assertThat(CsvWriter.cell("-2", false)).isEqualTo("'-2");
        assertThat(CsvWriter.cell("@SUM(A1)", false)).isEqualTo("'@SUM(A1)");
        assertThat(CsvWriter.cell("	x", false)).isEqualTo("'	x");
        assertThat(CsvWriter.cell("ok-text", false)).isEqualTo("ok-text");
        assertThat(CsvWriter.cell("", false)).isEmpty();
        // numbers stay numbers
        assertThat(CsvWriter.cell(-5L, false)).isEqualTo("-5");
        assertThat(CsvWriter.cell(-2.5, false)).isEqualTo("-2.5");
    }

    @Test
    void cachesOnlyResultsUpToTheRowLimitPerEntry() {
        ResultCache cache = new ResultCache(Duration.ofMinutes(1), 10, 2, new MutableClock());
        List<Map<String, Object>> rows = new ArrayList<>(List.of(Map.of("a", 1), Map.of("a", 2)));
        cache.put("two", new QueryResult(List.of("a"), List.of(0), 2, rows, List.of(), List.of(), null, null, null, false, "t"));
        rows = new ArrayList<>(List.of(Map.of("a", 1), Map.of("a", 2), Map.of("a", 3)));
        cache.put("three", new QueryResult(List.of("a"), List.of(0), 3, rows, List.of(), List.of(), null, null, null, false, "t"));
        assertThat(cache.get("two")).isNotNull();
        assertThat(cache.get("three")).isNull();
    }

    @Test
    void cachesWithTimeToLiveAndLru() {
        MutableClock clock = new MutableClock();
        ResultCache cache = new ResultCache(Duration.ofMinutes(1), 2, clock);
        QueryResult result = new QueryResult(List.of(), List.of(), 0, new ArrayList<>(), List.of(), List.of(), null, null, null, false, "t");
        assertThat(cache.enabled()).isTrue();
        assertThat(cache.get("a")).isNull();
        cache.put("a", result);
        assertThat(cache.get("a").isCached()).isTrue();
        cache.put("b", result);
        cache.put("c", result);
        assertThat(cache.size()).isEqualTo(2);
        assertThat(cache.get("b")).isNotNull();
        clock.now = clock.now.plusSeconds(61);
        assertThat(cache.get("b")).isNull();
        cache.clear();
        assertThat(cache.size()).isZero();
        ResultCache disabled = new ResultCache(Duration.ZERO, 2, clock);
        disabled.put("a", result);
        assertThat(disabled.enabled()).isFalse();
        assertThat(disabled.get("a")).isNull();
        assertThat(new ResultCache(Duration.ofSeconds(-1), 2, clock).enabled()).isFalse();
    }

    @Test
    void parsesQueryObjectsWithDefaults() {
        QueryObject q = QueryObject.parse(MAPPER.readTree("""
                {"columns":["a"],"series_limit_metric":"m","orderby":[[{"expressionType":"SIMPLE","aggregate":"COUNT","label":"c"},true]],
                 "granularity":null,"filters":null,"row_offset":null}"""));
        assertThat(q.metrics()).isEmpty();
        assertThat(q.filters()).isEmpty();
        assertThat(q.seriesLimitMetric()).isEqualTo(new QueryObject.SavedMetric("m"));
        assertThat(q.orderby().getFirst().key()).isInstanceOf(QueryObject.AdhocMetric.class);
        assertThat(q.rowOffset()).isZero();
        JsonNode raw = MAPPER.readTree("{\"columns\":[],\"metrics\":null}");
        assertThat(QueryObject.parse(raw).metrics()).isNull();
    }

    static final class MutableClock extends Clock {
        Instant now = NOW;

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}

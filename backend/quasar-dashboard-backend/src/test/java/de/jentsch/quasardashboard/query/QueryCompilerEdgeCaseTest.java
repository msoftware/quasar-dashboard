package de.jentsch.quasardashboard.query;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import de.jentsch.quasardashboard.error.QueryValidationException;
import de.jentsch.quasardashboard.model.Models;
import de.jentsch.quasardashboard.model.Models.DatabaseRef;
import de.jentsch.quasardashboard.model.Models.Dataset;
import de.jentsch.quasardashboard.model.Models.DatasetColumn;
import de.jentsch.quasardashboard.model.Models.DatasetMetric;
import de.jentsch.quasardashboard.sql.H2Dialect;
import de.jentsch.quasardashboard.sql.PostgresDialect;
import de.jentsch.quasardashboard.sql.SqlDialect;
import de.jentsch.quasardashboard.time.TimeRange;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/** Edge cases of the query compiler: validation, column values, hidden metrics and value coercion. */
class QueryCompilerEdgeCaseTest {

    private static final JsonMapper MAPPER = JsonMapper.builder().build();
    private static final Instant NOW = Instant.parse("2026-06-30T00:00:00Z");

    private static DatasetColumn column(String name, int type) {
        return new DatasetColumn(name.hashCode(), name, null, "X", type, type == Models.TEMPORAL, true, true, null);
    }

    /** Like the dataset of {@code QueryUnitTest}, but without a schema. */
    private static final Dataset ORDERS = new Dataset(1, "orders", null, new DatabaseRef(1, "db"), null, "ts",
            List.of(column("ts", Models.TEMPORAL), column("region", Models.STRING), column("amount", Models.NUMERIC),
                    column("returned", Models.BOOLEAN)),
            List.of(new DatasetMetric(1, "revenue", null, "SUM(amount)", null, null)), "2026-01-01T00:00:00.000Z");

    private static CompiledQuery compile(String json) {
        return QueryCompiler.compile(ORDERS, QueryObject.parse(MAPPER.readTree(json)), "full", new H2Dialect(), NOW);
    }

    private static QueryObject parse(String json) {
        return QueryObject.parse(MAPPER.readTree(json));
    }

    private static QueryObject.Filter filter(String col, String op, String val) {
        return new QueryObject.Filter(col, op, val == null ? null : MAPPER.readTree(val), false);
    }

    private static QueryCompiler.ColumnValuesSql values(String column, List<QueryObject.Filter> filters, String search, SqlDialect dialect) {
        return QueryCompiler.columnValues(ORDERS, column, filters, search, 10, dialect, NOW);
    }

    private static void assertInvalid(Runnable action, String message, String errorType) {
        assertThatThrownBy(action::run)
                .isInstanceOfSatisfying(QueryValidationException.class, e -> {
                    assertThat(e.getMessage()).isEqualTo(message);
                    assertThat(e.errorType()).isEqualTo(errorType);
                });
    }

    private static Object coerce(int type, String value) {
        return QueryCompiler.coerce(column("c", type), MAPPER.readTree(value));
    }

    @Test
    void buildsColumnValueQueriesWithAndWithoutSearch() {
        QueryCompiler.ColumnValuesSql plain = values("region", List.of(), null, new PostgresDialect());
        assertThat(plain.values().text()).isEqualTo("SELECT \"region\" COLLATE \"C\" AS qd_v FROM \"orders\" WHERE (\"region\" IS NOT NULL)"
                + " GROUP BY \"region\" COLLATE \"C\" ORDER BY 1 ASC LIMIT 10");
        assertThat(plain.typeGeneric()).isEqualTo(Models.STRING);
        assertThat(values("region", List.of(), "", new H2Dialect()).values().params()).isEmpty();

        QueryCompiler.ColumnValuesSql searched = values("amount", List.of(filter("region", "==", "\"North\"")), "5%", new H2Dialect());
        assertThat(searched.values().text()).isEqualTo("SELECT \"amount\" AS qd_v FROM \"orders\" WHERE (\"region\" = ?) AND"
                + " (\"amount\" IS NOT NULL) AND (LOWER(CAST(\"amount\" AS VARCHAR)) LIKE ? ESCAPE '\\') GROUP BY \"amount\" ORDER BY 1 ASC LIMIT 10");
        assertThat(searched.values().params()).containsExactly("North", "%5\\%%");
        assertThat(searched.count().text()).startsWith("SELECT COUNT(*) FROM (SELECT \"amount\" AS qd_v FROM \"orders\" WHERE")
                .endsWith(" GROUP BY \"amount\") qd_values");
    }

    @Test
    void rejectsInvalidColumnValueRequests() {
        assertInvalid(() -> values("nope", List.of(), null, new H2Dialect()), "Unknown column \"nope\" (columns)",
                QueryValidationException.INVALID_COLUMN);
        assertInvalid(() -> values("region", List.of(filter("region", "~", "\"x\"")), null, new H2Dialect()),
                "Unknown operator \"~\"", QueryValidationException.INVALID_OPERATOR);
        assertInvalid(() -> values("region", List.of(filter("nope", "==", "1")), null, new H2Dialect()),
                "Unknown column \"nope\" (filters)", QueryValidationException.INVALID_COLUMN);
    }

    @Test
    void rejectsUnknownFilterColumnsUnlessTheFilterIsExtra() {
        assertInvalid(() -> compile("{\"columns\":[\"region\"],\"metrics\":[],\"filters\":[{\"col\":\"nope\",\"op\":\"==\",\"val\":1}]}"),
                "Unknown column \"nope\" (filters)", QueryValidationException.INVALID_COLUMN);
        CompiledQuery extra = compile("""
                {"columns":["region"],"metrics":[],"filters":[{"col":"nope","op":"==","val":1,"isExtra":true},
                 {"col":"region","op":"IS NOT NULL"}]}""");
        assertThat(extra.rejectedFilters()).containsExactly(new CompiledQuery.Rejected("nope", "not_in_datasource"));
        assertThat(extra.appliedFilters()).containsExactly("region");
    }

    @Test
    void ignoresTheTimeGrainWithoutATemporalColumn() {
        CompiledQuery q = compile("{\"columns\":[\"region\"],\"metrics\":[\"revenue\"],\"time_grain\":\"P1D\"}");
        assertThat(q.main().text()).isEqualTo("SELECT \"region\" AS qd_c0, (SUM(amount)) AS qd_m0 FROM \"orders\" GROUP BY \"region\""
                + " ORDER BY 1 ASC NULLS LAST LIMIT 50000");
    }

    @Test
    void appliesNoSeriesLimitWithoutAMetricToRankBy() {
        CompiledQuery q = compile("{\"columns\":[\"ts\",\"region\"],\"metrics\":[],\"series_limit\":2}");
        assertThat(q.main().text()).doesNotContain("qd_top").endsWith("GROUP BY \"ts\", \"region\" ORDER BY 1 ASC NULLS LAST, 2 ASC NULLS LAST LIMIT 50000");
    }

    @Test
    void computesAnExtraMetricOnlyOnceForOrderingAndRanking() {
        CompiledQuery q = compile("""
                {"columns":["ts","region"],"metrics":[],"series_limit":3,
                 "series_limit_metric":{"expressionType":"SIMPLE","aggregate":"MAX","column":{"column_name":"amount"},"label":"top"},
                 "orderby":[["revenue",false],[{"expressionType":"SIMPLE","aggregate":"MAX","column":{"column_name":"amount"},"label":"top"},true],
                            ["revenue",true]]}""");
        assertThat(q.main().text())
                .contains("(SUM(amount)) AS qd_h0, MAX(\"amount\") AS qd_h1 FROM")
                .contains("ORDER BY MAX(\"amount\") DESC NULLS LAST, 1 ASC NULLS LAST LIMIT 3) qd_top")
                .endsWith("ORDER BY 3 DESC NULLS LAST, 4 ASC NULLS LAST, 1 ASC NULLS LAST, 2 ASC NULLS LAST LIMIT 50000");
        assertThat(q.outputs()).extracting(CompiledQuery.Output::hidden).containsExactly(false, false, true, true);
        assertThat(q.colnames()).containsExactly("ts", "region");
    }

    @Test
    void keepsTheRequestedColumnsOfRawSamples() {
        CompiledQuery q = QueryCompiler.compile(ORDERS, QueryObject.parse(MAPPER.readTree("{\"columns\":[\"region\"],\"metrics\":null}")),
                "samples", new H2Dialect(), NOW);
        assertThat(q.colnames()).containsExactly("region");
        assertThat(q.count().text()).isEqualTo("SELECT COUNT(*) FROM \"orders\"");
    }

    @Test
    void rejectsStructurallyInvalidQueryObjects() {
        String query = QueryValidationException.INVALID_QUERY;
        String orderby = QueryValidationException.INVALID_ORDERBY;
        String metric = QueryValidationException.INVALID_METRIC;
        assertInvalid(() -> QueryObject.parse(null), "Query must be an object", query);
        assertInvalid(() -> parse("[]"), "Query must be an object", query);
        assertInvalid(() -> parse("{}"), "\"columns\" must be an array", query);
        assertInvalid(() -> parse("{\"columns\":\"a\"}"), "\"columns\" must be an array", query);
        assertInvalid(() -> parse("{\"columns\":[1]}"), "Column names must be strings", query);
        assertInvalid(() -> parse("{\"columns\":[],\"metrics\":\"m\"}"), "\"metrics\" must be an array or null", query);
        assertInvalid(() -> parse("{\"columns\":[],\"metrics\":[1]}"), "Invalid metric", metric);
        assertInvalid(() -> parse("{\"columns\":[],\"metrics\":[{\"column\":{}}]}"), "Invalid metric column", metric);
        assertInvalid(() -> parse("{\"columns\":[],\"filters\":{}}"), "\"filters\" must be an array", query);
        assertInvalid(() -> parse("{\"columns\":[],\"filters\":[{\"col\":\"a\"}]}"), "Invalid filter: \"col\" and \"op\" are required", query);
        assertInvalid(() -> parse("{\"columns\":[],\"filters\":[{\"op\":\"==\"}]}"), "Invalid filter: \"col\" and \"op\" are required", query);
        assertInvalid(() -> parse("{\"columns\":[],\"orderby\":{}}"), "\"orderby\" must be an array", orderby);
        for (String entry : new String[] {"\"a\"", "[\"a\"]", "[\"a\",true,1]", "[\"a\",\"asc\"]"}) {
            assertInvalid(() -> parse("{\"columns\":[],\"orderby\":[" + entry + "]}"), "orderby entries must be [key, ascending]", orderby);
        }
        assertInvalid(() -> parse("{\"columns\":[],\"row_limit\":\"5\"}"), "row_limit must be between 0 and " + QueryCompiler.MAX_ROW_LIMIT, query);
        assertInvalid(() -> parse("{\"columns\":[],\"row_offset\":1.5}"), "row_offset must be >= 0", query);
        assertInvalid(() -> parse("{\"columns\":[],\"series_limit\":-1}"), "series_limit must be an integer >= 0", query);
        assertInvalid(() -> parse("{\"columns\":[],\"granularity\":5}"), "\"granularity\" must be a string", query);
        assertInvalid(() -> QueryObject.metric(null), "Invalid metric", metric);
        assertThat(parse("{\"columns\":[],\"series_limit_metric\":null,\"row_limit\":null}").seriesLimitMetric()).isNull();
    }

    @Test
    void validatesAdhocMetrics() {
        assertInvalid(() -> compile("{\"columns\":[],\"metrics\":[{\"expressionType\":\"SIMPLE\",\"label\":\"x\"}]}"),
                "Unknown aggregate \"null\"", QueryValidationException.INVALID_METRIC);
        assertInvalid(() -> compile("{\"columns\":[],\"metrics\":[{\"expressionType\":\"SIMPLE\",\"aggregate\":\"COUNT\"}]}"),
                "Metric label must not be empty", QueryValidationException.INVALID_METRIC);
        assertInvalid(() -> compile("{\"columns\":[],\"metrics\":[{\"expressionType\":\"SIMPLE\",\"aggregate\":\"COUNT\",\"label\":\"\"}]}"),
                "Metric label must not be empty", QueryValidationException.INVALID_METRIC);
    }

    @Test
    void handlesTemporalRangeAndSingleValueFiltersWithUnusualValues() {
        CompiledQuery open = compile("{\"columns\":[\"region\"],\"metrics\":[],\"filters\":[{\"col\":\"ts\",\"op\":\"TEMPORAL_RANGE\",\"val\":5}]}");
        assertThat(open.main().text()).contains("WHERE (\"ts\" IS NOT NULL)");
        assertThat(open.fromDttm()).isNull();
        CompiledQuery missing = compile("{\"columns\":[\"region\"],\"metrics\":[],\"filters\":[{\"col\":\"ts\",\"op\":\"TEMPORAL_RANGE\"}]}");
        assertThat(missing.main().text()).contains("WHERE (\"ts\" IS NOT NULL)");
        assertInvalid(() -> compile("{\"columns\":[],\"metrics\":[],\"filters\":[{\"col\":\"amount\",\"op\":\">\",\"val\":{\"a\":1}}]}"),
                "Operator \">\" on \"amount\" requires a single value", QueryValidationException.INVALID_QUERY);
        assertInvalid(() -> compile("{\"columns\":[],\"metrics\":[],\"filters\":[{\"col\":\"amount\",\"op\":\"LIKE\"}]}"),
                "Operator \"LIKE\" on \"amount\" requires a single value", QueryValidationException.INVALID_QUERY);
        assertThat(new TimeRange.Bounds(null, NOW).isOpen()).isFalse();
        assertThat(new TimeRange.Bounds(NOW, null).isOpen()).isFalse();
    }

    @Test
    void coercesOrRejectsValuesByColumnType() {
        assertInvalid(() -> coerce(Models.NUMERIC, "true"), "Value \"true\" is not numeric for column \"c\"", QueryValidationException.INVALID_QUERY);
        assertInvalid(() -> coerce(Models.NUMERIC, "\"  \""), "Value \"  \" is not numeric for column \"c\"", QueryValidationException.INVALID_QUERY);
        assertInvalid(() -> coerce(Models.TEMPORAL, "1.5"), "Value \"1.5\" is not a date for column \"c\"", QueryValidationException.INVALID_QUERY);
        assertInvalid(() -> coerce(Models.TEMPORAL, "false"), "Value \"false\" is not a date for column \"c\"", QueryValidationException.INVALID_QUERY);
        assertInvalid(() -> coerce(Models.TEMPORAL, "\"yesterday\""), "Value \"yesterday\" is not a date for column \"c\"",
                QueryValidationException.INVALID_QUERY);
        assertThat(coerce(Models.TEMPORAL, "\"2026-06-01\"")).isEqualTo(LocalDateTime.parse("2026-06-01T00:00"));
        assertThat(coerce(Models.BOOLEAN, "1")).isEqualTo(true);
        assertThat(coerce(Models.BOOLEAN, "0")).isEqualTo(false);
        assertThat(coerce(Models.BOOLEAN, "\"true\"")).isEqualTo(true);
        assertInvalid(() -> coerce(Models.BOOLEAN, "2"), "Value \"2\" is not boolean for column \"c\"", QueryValidationException.INVALID_QUERY);
        assertInvalid(() -> coerce(Models.BOOLEAN, "\"1\""), "Value \"1\" is not boolean for column \"c\"", QueryValidationException.INVALID_QUERY);
    }
}

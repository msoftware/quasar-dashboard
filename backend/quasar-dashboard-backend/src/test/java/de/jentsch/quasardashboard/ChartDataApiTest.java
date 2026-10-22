package de.jentsch.quasardashboard;

import static org.assertj.core.api.Assertions.assertThat;

import de.jentsch.quasardashboard.metadata.DatasetRepository;
import de.jentsch.quasardashboard.metadata.DatasetRepository.ColumnDefinition;
import de.jentsch.quasardashboard.metadata.DatasetRepository.DatasetDefinition;
import de.jentsch.quasardashboard.metadata.DatasetRepository.MetricDefinition;
import de.jentsch.quasardashboard.model.Models;
import de.jentsch.quasardashboard.support.ApiTest;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;

/** {@code POST /chart/data}: execution, cache, CSV and the mapping of errors to 400/404/422/500. */
class ChartDataApiTest extends ApiTest {

    @Autowired
    DatasetRepository datasets;

    private static Map<String, Object> context(Object query, Object... overrides) {
        Map<String, Object> ctx = new HashMap<>(Map.of(
                "datasource", Map.of("id", 1, "type", "table"),
                "queries", List.of(query),
                "result_format", "json",
                "result_type", "full"));
        for (int i = 0; i < overrides.length; i += 2) ctx.put((String) overrides[i], overrides[i + 1]);
        return ctx;
    }

    private static Map<String, Object> query(Object... entries) {
        Map<String, Object> q = new HashMap<>(Map.of("columns", List.of(), "metrics", List.of("count"), "filters", List.of()));
        for (int i = 0; i < entries.length; i += 2) q.put((String) entries[i], entries[i + 1]);
        return q;
    }

    private static Map<String, Object> adhoc(String aggregate, String column, String label) {
        Map<String, Object> m = new HashMap<>(Map.of("expressionType", "SIMPLE", "aggregate", aggregate, "label", label,
                "hasCustomLabel", false, "optionName", "o_" + label));
        m.put("column", column == null ? null : Map.of("column_name", column));
        return m;
    }

    private static Map<String, Object> filter(String col, String op, Object val) {
        Map<String, Object> f = new HashMap<>(Map.of("col", col, "op", op));
        if (val != NONE) f.put("val", val);
        return f;
    }

    private static final Object NONE = new Object();

    private Map<String, Object> regionCounts() {
        return query("columns", List.of("region"), "filters", List.of(filter("region", "IN", List.of("EMEA", "APAC"))),
                "orderby", List.of(List.of("count", false)), "row_limit", 10);
    }

    @Test
    void executesQueriesAndReportsCacheHitsUnlessForced() {
        JsonNode first = post("/chart/data", context(regionCounts())).body().get("result").get(0);
        assertThat(first.get("rowcount").intValue()).isEqualTo(2);
        assertThat(first.get("is_cached").booleanValue()).isFalse();
        assertThat(first.get("colnames").toString()).isEqualTo("[\"region\",\"count\"]");
        assertThat(first.get("data").get(0).toString()).isEqualTo("{\"region\":\"EMEA\",\"count\":1680}");
        JsonNode second = post("/chart/data", context(regionCounts())).body().get("result").get(0);
        assertThat(second.get("is_cached").booleanValue()).isTrue();
        assertThat(second.get("data")).isEqualTo(first.get("data"));
        JsonNode forced = post("/chart/data", context(regionCounts(), "force", true)).body().get("result").get(0);
        assertThat(forced.get("is_cached").booleanValue()).isFalse();
    }

    @Test
    void answersEveryQueryInOrder() {
        Map<String, Object> ctx = context(regionCounts());
        ctx.put("queries", List.of(regionCounts(), query(), query("columns", List.of("channel"))));
        JsonNode result = post("/chart/data", ctx).body().get("result");
        assertThat(result).hasSize(3);
        assertThat(result.get(1).get("data").toString()).isEqualTo("[{\"count\":5000}]");
        assertThat(result.get(2).get("rowcount").intValue()).isEqualTo(4);
    }

    @Test
    void returnsCsvWithContentDisposition() throws Exception {
        Response res = post("/chart/data", context(regionCounts(), "result_format", "csv"));
        assertThat(res.raw().getContentType()).isEqualTo("text/csv; charset=utf-8");
        assertThat(res.raw().getHeader("Content-Disposition")).isEqualTo("attachment; filename=\"sales.csv\"");
        String text = res.raw().getContentAsString(StandardCharsets.UTF_8);
        assertThat(text).isEqualTo("region,count\r\nEMEA,1680\r\nAPAC,1113\r\n");
        Response raw = post("/chart/data", context(query("columns", List.of("order_date", "country"), "metrics", null,
                "orderby", List.of(List.of("order_id", true)), "row_limit", 2), "result_format", "csv"));
        assertThat(raw.raw().getContentAsString(StandardCharsets.UTF_8))
                .isEqualTo("order_date,country\r\n2024-06-30T04:53:00.000Z,Spain\r\n2024-06-30T09:32:00.000Z,Canada\r\n");
    }

    @Test
    void acceptsBodiesWithoutJsonContentType() {
        Response res = perform(MockMvcRequestBuilders.post(URI.create(API + "/chart/data"))
                .contentType(MediaType.TEXT_PLAIN)
                .content(json(context(query()))));
        assertThat(res.status()).isEqualTo(200);
    }

    @Test
    void mapsErrorsTo422404And400() {
        Response r422 = post("/chart/data", context(query("columns", List.of("nope"))));
        assertThat(r422.status()).isEqualTo(422);
        assertThat(r422.body().get("message").stringValue()).isEqualTo("Unknown column \"nope\" (columns)");
        JsonNode error = r422.body().get("errors").get(0);
        assertThat(error.get("error_type").stringValue()).isEqualTo("INVALID_COLUMN_ERROR");
        assertThat(error.get("level").stringValue()).isEqualTo("error");
        assertThat(error.get("extra").get("column").stringValue()).isEqualTo("nope");

        Response r404 = post("/chart/data", context(query(), "datasource", Map.of("id", 99, "type", "table")));
        assertThat(r404.status()).isEqualTo(404);
        assertThat(r404.body().get("message").stringValue()).isEqualTo("Dataset not found");

        Response r400 = post("/chart/data", Map.of("queries", List.of()));
        assertThat(r400.status()).isEqualTo(400);
        assertThat(r400.body().get("message").propertyNames()).containsExactlyInAnyOrder("datasource", "queries", "result_format", "result_type");
        assertThat(post("/chart/data", "[1]").status()).isEqualTo(400);
        assertThat(post("/chart/data", context(query(), "result_type", "all")).status()).isEqualTo(400);
        assertThat(post("/chart/data", context(query(), "datasource", Map.of("id", "1"))).status()).isEqualTo(400);
        assertThat(post("/chart/data", "").status()).isEqualTo(400);
    }

    static Stream<Arguments> invalidQueries() {
        return Stream.of(
                invalid("unknown column", query("columns", List.of("nope")), "INVALID_COLUMN_ERROR"),
                invalid("unknown saved metric", query("metrics", List.of("nope")), "INVALID_METRIC_ERROR"),
                invalid("unknown filter column", query("filters", List.of(filter("nope", "==", 1))), "INVALID_COLUMN_ERROR"),
                invalid("unknown operator", query("filters", List.of(filter("region", "XX", 1))), "INVALID_OPERATOR_ERROR"),
                invalid("SUM on a string", query("metrics", List.of(adhoc("SUM", "region", "s"))), "INVALID_METRIC_ERROR"),
                invalid("unknown aggregate", query("metrics", List.of(adhoc("MEDIAN", "revenue", "m"))), "INVALID_METRIC_ERROR"),
                invalid("aggregate without column", query("metrics", List.of(adhoc("SUM", null, "s"))), "INVALID_METRIC_ERROR"),
                invalid("unknown metric column", query("metrics", List.of(adhoc("SUM", "nope", "s"))), "INVALID_COLUMN_ERROR"),
                invalid("empty label", query("metrics", List.of(adhoc("COUNT", null, ""))), "INVALID_METRIC_ERROR"),
                invalid("not SIMPLE", query("metrics", List.of(Map.of("expressionType", "SQL", "sqlExpression", "1", "label", "x"))),
                        "INVALID_METRIC_ERROR"),
                invalid("metric neither string nor object", query("metrics", List.of(5)), "INVALID_METRIC_ERROR"),
                invalid("metric column without name", query("metrics", List.of(Map.of("expressionType", "SIMPLE", "aggregate", "COUNT",
                        "column", Map.of(), "label", "x"))), "INVALID_METRIC_ERROR"),
                invalid("duplicate labels", query("metrics", List.of("count", adhoc("SUM", "quantity", "count"))), "DUPLICATE_METRIC_LABEL_ERROR"),
                invalid("column collides with a label", query("columns", List.of("count"), "metrics", List.of(adhoc("COUNT", null, "region"))),
                        "INVALID_COLUMN_ERROR"),
                invalid("column named like a metric label", query("columns", List.of("region"), "metrics", List.of(adhoc("COUNT", null, "region"))),
                        "INVALID_QUERY_ERROR"),
                invalid("row limit too high", query("row_limit", 50001), "INVALID_QUERY_ERROR"),
                invalid("row limit negative", query("row_limit", -1), "INVALID_QUERY_ERROR"),
                invalid("row limit not an integer", query("row_limit", "ten"), "INVALID_QUERY_ERROR"),
                invalid("row offset negative", query("row_offset", -1), "INVALID_QUERY_ERROR"),
                invalid("series limit negative", query("series_limit", -1), "INVALID_QUERY_ERROR"),
                invalid("invalid time range", query("time_range", "Yesterday-ish"), "INVALID_TIME_RANGE_ERROR"),
                invalid("non temporal granularity", query("granularity", "region", "time_range", "Last week"), "INVALID_QUERY_ERROR"),
                invalid("unknown granularity", query("granularity", "nope"), "INVALID_COLUMN_ERROR"),
                invalid("invalid time grain", query("columns", List.of("order_date"), "time_grain", "P2D"), "INVALID_TIME_GRAIN_ERROR"),
                invalid("IN without values", query("filters", List.of(filter("region", "IN", NONE))), "INVALID_QUERY_ERROR"),
                invalid("comparison without value", query("filters", List.of(filter("revenue", ">", NONE))), "INVALID_QUERY_ERROR"),
                invalid("comparison with a list", query("filters", List.of(filter("revenue", ">", List.of(1)))), "INVALID_QUERY_ERROR"),
                invalid("not numeric", query("filters", List.of(filter("revenue", ">", "abc"))), "INVALID_QUERY_ERROR"),
                invalid("boolean for a number", query("filters", List.of(filter("revenue", ">", true))), "INVALID_QUERY_ERROR"),
                invalid("not a date", query("filters", List.of(filter("order_date", ">", "yesterday"))), "INVALID_QUERY_ERROR"),
                invalid("not boolean", query("filters", List.of(filter("is_returned", "==", "maybe"))), "INVALID_QUERY_ERROR"),
                invalid("TEMPORAL_RANGE on text", query("filters", List.of(filter("region", "TEMPORAL_RANGE", "Last week"))), "INVALID_QUERY_ERROR"),
                invalid("invalid TEMPORAL_RANGE", query("filters", List.of(filter("order_date", "TEMPORAL_RANGE", "soon"))), "INVALID_TIME_RANGE_ERROR"),
                invalid("raw rows ordered by a metric", query("metrics", null, "columns", List.of("region"),
                        "orderby", List.of(List.of(adhoc("COUNT", null, "c"), true))), "INVALID_ORDERBY_ERROR"),
                invalid("raw rows ordered by an unknown column", query("metrics", null, "columns", List.of("region"),
                        "orderby", List.of(List.of("nope", true))), "INVALID_ORDERBY_ERROR"),
                invalid("orderby not an array", query("orderby", "count"), "INVALID_ORDERBY_ERROR"),
                invalid("orderby entry malformed", query("orderby", List.of(List.of("count"))), "INVALID_ORDERBY_ERROR"),
                invalid("orderby by an unknown metric", query("orderby", List.of(List.of("nope", true))), "INVALID_METRIC_ERROR"),
                invalid("columns not an array", query("columns", "region"), "INVALID_QUERY_ERROR"),
                invalid("column not a string", query("columns", List.of(1)), "INVALID_QUERY_ERROR"),
                invalid("metrics not an array", query("metrics", "count"), "INVALID_QUERY_ERROR"),
                invalid("filters not an array", query("filters", "region"), "INVALID_QUERY_ERROR"),
                invalid("filter without op", query("filters", List.of(Map.of("col", "region"))), "INVALID_QUERY_ERROR"),
                invalid("time range not a string", query("time_range", 7), "INVALID_QUERY_ERROR"),
                invalid("query not an object", "nope", "INVALID_QUERY_ERROR"));
    }

    private static Arguments invalid(String name, Object query, String errorType) {
        return Arguments.of(Named.of(name, query), errorType);
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("invalidQueries")
    void rejectsSemanticallyInvalidQueriesWith422(Object query, String errorType) {
        Response res = post("/chart/data", context(query));
        assertThat(res.status()).as("%s", res.body()).isEqualTo(422);
        assertThat(res.body().get("errors").get(0).get("error_type").stringValue()).isEqualTo(errorType);
    }

    @Test
    void treatsColumnsThatCollideWithLabelsAsInvalid() {
        Response res = post("/chart/data", context(query("columns", List.of("region"), "metrics", List.of(adhoc("COUNT", null, "region")))));
        assertThat(res.body().get("message").stringValue()).isEqualTo("Column \"region\" collides with a metric label");
    }

    @Test
    void supportsSamplesQueryTextAndConstantRows() {
        JsonNode samples = post("/chart/data", context(query("row_limit", 3), "result_type", "samples")).body().get("result").get(0);
        assertThat(samples.get("rowcount").intValue()).isEqualTo(5000);
        assertThat(samples.get("data")).hasSize(3);
        assertThat(samples.get("colnames")).hasSize(10);
        JsonNode sql = post("/chart/data", context(regionCounts(), "result_type", "query")).body().get("result").get(0);
        assertThat(sql.get("data")).isEmpty();
        assertThat(sql.get("rowcount").intValue()).isZero();
        assertThat(sql.get("query").stringValue())
                .contains("FROM \"public\".\"sales\"")
                .contains("\"region\" IN ('EMEA', 'APAC')")
                .contains("LIMIT 10");
        JsonNode empty = post("/chart/data", context(query("metrics", List.of()))).body().get("result").get(0);
        assertThat(empty.get("data").toString()).isEqualTo("[{}]");
        assertThat(empty.get("rowcount").intValue()).isEqualTo(1);
        JsonNode emptyLimited = post("/chart/data", context(query("metrics", List.of(), "row_limit", 0))).body().get("result").get(0);
        assertThat(emptyLimited.get("data")).isEmpty();
        JsonNode emptyOffset = post("/chart/data", context(query("metrics", List.of(), "row_offset", 1))).body().get("result").get(0);
        assertThat(emptyOffset.get("data")).isEmpty();
    }

    @Test
    void rejectsTheTimeRangeWithoutTemporalColumnAndAcceptsNullMetricsAsRawRows() {
        datasets.insert(new DatasetDefinition(null, 1, "inventory", "main", null, null,
                List.of(ColumnDefinition.of("sku", "VARCHAR", Models.STRING), ColumnDefinition.of("stock", "INTEGER", Models.NUMERIC)),
                List.of(), Instant.parse("2026-01-01T00:00:00Z")));
        long id = get("/dataset/" + q(Map.of("filters", List.of(Map.of("col", "table_name", "opr", "eq", "value", "inventory")),
                "order_column", "id", "order_direction", "desc"))).body().get("ids").get(0).longValue();
        Map<String, Object> ctx = context(query("time_range", "Last week", "metrics", List.of(adhoc("SUM", "stock", "stock"))),
                "datasource", Map.of("id", id, "type", "table"));
        JsonNode result = post("/chart/data", ctx).body().get("result").get(0);
        assertThat(result.get("rejected_filters").toString()).isEqualTo("[{\"column\":\"__time_range\",\"reason\":\"no_temporal_column\"}]");
        assertThat(result.get("data").get(0).get("stock").intValue()).isEqualTo(65064);
    }

    @Test
    void answersDatabaseErrorsWith500() {
        datasets.insert(new DatasetDefinition(null, 1, "sales", "public", null, "order_date",
                List.of(ColumnDefinition.of("region", "VARCHAR", Models.STRING)),
                List.of(new MetricDefinition("broken", null, "SUM(no_such_column)", null, null)),
                Instant.parse("2026-01-01T00:00:00Z")));
        long id = get("/dataset/" + q(Map.of("order_column", "id", "order_direction", "desc"))).body().get("ids").get(0).longValue();
        Response res = post("/chart/data", context(query("metrics", List.of("broken")), "datasource", Map.of("id", id, "type", "table")));
        assertThat(res.status()).isEqualTo(500);
        assertThat(res.body().get("errors").get(0).get("error_type").stringValue()).isEqualTo("GENERIC_DB_ENGINE_ERROR");
        // the database's message (table and column names, SQL) stays in the log
        assertThat(res.body().get("message").stringValue()).matches("Database error \\(reference [0-9a-f]{8}\\)");
        assertThat(res.body().toString()).doesNotContain("no_such_column");
    }

    @Test
    void appliesFiltersOnAllValueTypes() {
        JsonNode result = post("/chart/data", context(query("filters", List.of(
                filter("order_date", "<", 1719792000000L),
                filter("is_returned", "==", 0),
                filter("quantity", "IN", 5),
                filter("channel", "IN", java.util.Arrays.asList("Online", null)),
                filter("revenue", "LIKE", "%5%"),
                filter("region", "NOT IN", List.of()),
                filter("country", "LIKE", null),
                filter("order_date", "TEMPORAL_RANGE", 5))))).body().get("result").get(0);
        // LIKE NULL never matches
        assertThat(result.get("data").get(0).get("count").intValue()).isZero();
        JsonNode booleans = post("/chart/data", context(query("filters", List.of(filter("is_returned", "==", "true"),
                filter("is_returned", "!=", 0), filter("quantity", "IS TRUE", NONE))))).body().get("result").get(0);
        assertThat(booleans.get("data").get(0).get("count").intValue()).isZero();
        JsonNode trueCount = post("/chart/data", context(query("filters", List.of(filter("is_returned", "==", 1))))).body().get("result").get(0);
        assertThat(trueCount.get("data").get(0).get("count").intValue()).isEqualTo(279);
        JsonNode openRange = post("/chart/data", context(query("filters", List.of(filter("order_date", "TEMPORAL_RANGE", "No filter")))))
                .body().get("result").get(0);
        assertThat(openRange.get("data").get(0).get("count").intValue()).isEqualTo(5000);
    }
}

package de.jentsch.quasardashboard;

import static org.assertj.core.api.Assertions.assertThat;

import de.jentsch.quasardashboard.support.ApiTest;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;

/**
 * Safety of writes and saved data: optimistic locking with {@code version}, a {@code query_context}
 * bound to the chart's dataset, safe CSV file names and the number of queries per request.
 */
class WriteSafetyApiTest extends ApiTest {

    private static final String STALE_CHART = "Chart was changed by someone else. Reload and try again.";
    private static final String STALE_DASHBOARD = "Dashboard was changed by someone else. Reload and try again.";

    @Autowired
    JdbcTemplate jdbc;

    private static Map<String, Object> queryContext(long datasetId) {
        return Map.of(
                "datasource", Map.of("id", datasetId, "type", "table"),
                "queries", List.of(Map.of("columns", List.of("region"), "metrics", List.of("count"), "filters", List.of())),
                "result_format", "json",
                "result_type", "full");
    }

    private static Map<String, Object> chart(Object... overrides) {
        Map<String, Object> body = new HashMap<>(Map.of(
                "slice_name", "Locking test",
                "viz_type", "bar",
                "datasource_id", 1,
                "datasource_type", "table",
                "params", Map.of("viz_type", "bar", "datasource", "1__table")));
        for (int i = 0; i < overrides.length; i += 2) body.put((String) overrides[i], overrides[i + 1]);
        return body;
    }

    private static String fieldError(Response res, String field) {
        return res.body().get("message").get(field).get(0).stringValue();
    }

    @Test
    void chartsCarryAVersionAndRefuseOutdatedWrites() {
        assertThat(get("/chart/1").body().get("result").get("version").longValue()).isEqualTo(1);
        assertThat(get("/chart/").body().get("result").get(0).has("version")).isTrue();

        Response first = put("/chart/1", Map.of("slice_name", "First", "version", 1));
        assertThat(first.status()).isEqualTo(200);
        assertThat(first.body().get("result").get("version").longValue()).isEqualTo(2);

        Response stale = put("/chart/1", Map.of("slice_name", "Second", "version", 1));
        assertThat(stale.status()).isEqualTo(409);
        assertThat(fieldError(stale, "version")).isEqualTo(STALE_CHART);
        assertThat(get("/chart/1").body().get("result").get("slice_name").stringValue()).isEqualTo("First");

        // without version the write is not checked; it still counts
        Response unchecked = put("/chart/1", Map.of("slice_name", "Third"));
        assertThat(unchecked.body().get("result").get("version").longValue()).isEqualTo(3);
        Response nullVersion = put("/chart/1", "{\"slice_name\":\"Fourth\",\"version\":null}");
        assertThat(nullVersion.status()).isEqualTo(200);

        assertThat(put("/chart/1", Map.of("version", "x")).status()).isEqualTo(400);
        assertThat(fieldError(put("/chart/1", Map.of("version", 1.5)), "version")).isEqualTo("Must be an integer.");
        // the version check comes before the validation of other fields, as in the mock backend
        assertThat(put("/chart/1", Map.of("slice_name", "", "version", 1)).status()).isEqualTo(409);
    }

    @Test
    void dashboardsCarryAVersionAlsoChangedByChartWrites() {
        JsonNode empty = get("/dashboard/3").body().get("result");
        assertThat(empty.get("version").longValue()).isEqualTo(1);
        assertThat(get("/dashboard/").body().get("result").get(0).has("version")).isTrue();

        Response saved = put("/dashboard/3", Map.of("description", "mine", "version", 1));
        assertThat(saved.body().get("result").get("version").longValue()).isEqualTo(2);
        Response filters = put("/dashboard/3/filters", Map.of("native_filter_configuration", List.of(), "version", 2));
        assertThat(filters.status()).isEqualTo(200);
        assertThat(filters.body().get("result").get("version").longValue()).isEqualTo(3);
        Response staleFilters = put("/dashboard/3/filters", Map.of("native_filter_configuration", List.of(), "version", 2));
        assertThat(staleFilters.status()).isEqualTo(409);
        assertThat(fieldError(staleFilters, "version")).isEqualTo(STALE_DASHBOARD);

        // a chart appended by someone else is a change of the dashboard
        assertThat(post("/chart/", chart("dashboards", List.of(3))).status()).isEqualTo(201);
        assertThat(get("/dashboard/3").body().get("result").get("version").longValue()).isEqualTo(4);
        Response stale = put("/dashboard/3", Map.of("position_json", empty.get("position_json"), "version", 3));
        assertThat(stale.status()).isEqualTo(409);
        assertThat(get("/dashboard/3").body().get("result").get("position_json").get("items")).hasSize(1);

        // deleting a chart changes the dashboards that contained it
        assertThat(delete("/chart/1").status()).isEqualTo(200);
        assertThat(get("/dashboard/1").body().get("result").get("version").longValue()).isEqualTo(2);
    }

    @Test
    void refusesAQueryContextOnAnotherDatasetThanDatasourceId() {
        Response post = post("/chart/", chart("query_context", queryContext(2)));
        assertThat(post.status()).isEqualTo(400);
        assertThat(fieldError(post, "query_context")).isEqualTo("datasource.id must equal datasource_id.");
        // partial update: compared with the stored datasource_id (chart 1 is on dataset 1)
        assertThat(put("/chart/1", Map.of("query_context", queryContext(2))).status()).isEqualTo(400);
        assertThat(put("/chart/1", Map.of("query_context", queryContext(1))).status()).isEqualTo(200);
        assertThat(put("/chart/1", Map.of("datasource_id", 2, "query_context", queryContext(2))).status()).isEqualTo(200);
        assertThat(put("/chart/1", Map.of("query_context", Map.of("datasource", Map.of("id", "1")))).status()).isEqualTo(400);
    }

    @Test
    void runsSavedChartDataOnTheDatasetOfTheChart() {
        // a context stored before the consistency check existed, pointing to the employees dataset
        String foreign = get("/chart/1").body().get("result").get("query_context").toString().replace("\"id\":1", "\"id\":3");
        jdbc.update("UPDATE qd_chart SET query_context = ? WHERE id = 1", foreign);
        Response res = get("/chart/1/data");
        assertThat(res.status()).isEqualTo(200);
        assertThat(res.body().get("result").get(0).get("colnames").toString()).isEqualTo("[\"region\",\"total_revenue\"]");
    }

    @Test
    void removesControlCharactersAndQuotesFromCsvFileNames() {
        jdbc.update("UPDATE qd_chart SET slice_name = ? WHERE id = 1", "Bad \"name\"\r\nX-Injected: 1\\");
        Response csv = getRaw("/chart/1/data?format=csv");
        assertThat(csv.status()).isEqualTo(200);
        assertThat(csv.raw().getHeader("Content-Disposition")).isEqualTo("attachment; filename=\"Bad nameX-Injected: 1.csv\"");
    }

    @Test
    void limitsTheQueriesPerRequest() {
        Map<String, Object> query = Map.of("columns", List.of(), "metrics", List.of("count"), "filters", List.of());
        Map<String, Object> context = new HashMap<>(queryContext(1));
        context.put("queries", Collections.nCopies(101, query));
        Response tooMany = post("/chart/data", context);
        assertThat(tooMany.status()).isEqualTo(400);
        assertThat(fieldError(tooMany, "queries")).isEqualTo("At most 100 queries per request.");
        context.put("queries", Collections.nCopies(100, query));
        assertThat(post("/chart/data", context).status()).isEqualTo(200);
    }
}

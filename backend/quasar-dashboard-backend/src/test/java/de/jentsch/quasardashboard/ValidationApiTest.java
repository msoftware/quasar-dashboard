package de.jentsch.quasardashboard;

import static org.assertj.core.api.Assertions.assertThat;

import de.jentsch.quasardashboard.support.ApiTest;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.node.ObjectNode;

/** Request bodies and parameters at the edges of the validation of every write endpoint. */
class ValidationApiTest extends ApiTest {

    @Autowired
    JdbcTemplate jdbc;

    private static void assertFieldError(Response res, String field, String error) {
        assertThat(res.status()).isEqualTo(400);
        assertThat(res.body().get("message").get(field).get(0).stringValue()).isEqualTo(error);
    }

    private static void assertMessage(Response res, int status, String message) {
        assertThat(res.status()).isEqualTo(status);
        assertThat(res.body().get("message").stringValue()).isEqualTo(message);
    }

    @Test
    void rejectsBodiesThatAreNotObjectsOrBlank() {
        assertMessage(post("/dashboard/", "[]"), 400, "Request body must be a JSON object");
        assertMessage(put("/dashboard/1", "\"text\""), 400, "Request body must be a JSON object");
        assertMessage(post("/chart/", "[]"), 400, "Request body must be a JSON object");
        assertMessage(put("/chart/1", "42"), 400, "Request body must be a JSON object");
        assertMessage(post("/chart/data", "[]"), 400, "Request body must be a QueryContext");
        assertMessage(post("/dashboard/", "   "), 400, "Request body must be valid JSON");
        assertMessage(post("/chart/", ""), 400, "Request body must be valid JSON");
    }

    @Test
    void limitsDashboardTitles() {
        assertFieldError(post("/dashboard/", Map.of("dashboard_title", "   ")), "dashboard_title", "Length must be between 1 and 500.");
        assertFieldError(post("/dashboard/", Map.of("dashboard_title", "x".repeat(501))), "dashboard_title",
                "Length must be between 1 and 500.");
        assertFieldError(put("/dashboard/1", "{\"dashboard_title\":null}"), "dashboard_title", "Length must be between 1 and 500.");
        assertThat(post("/dashboard/", Map.of("dashboard_title", "x".repeat(500))).status()).isEqualTo(201);
    }

    @Test
    void checksTheRefreshFrequencyNextToAValidFilterConfiguration() {
        Map<String, Object> filter = Map.of("id", "f", "name", "Region", "filterType", "filter_select", "targets", List.of(),
                "scope", Map.of("excluded", List.of()));
        assertFieldError(put("/dashboard/1", Map.of("json_metadata", Map.of("native_filter_configuration", List.of(filter),
                "refresh_frequency", -1))), "json_metadata", "refresh_frequency must be an integer >= 0.");
        Response ok = put("/dashboard/1", Map.of("json_metadata", Map.of("native_filter_configuration", List.of(filter),
                "refresh_frequency", 60)));
        assertThat(ok.status()).isEqualTo(200);
        assertThat(ok.body().get("result").get("json_metadata").get("refresh_frequency").intValue()).isEqualTo(60);
    }

    @Test
    void validatesPartialChartUpdates() {
        assertFieldError(put("/chart/1", Map.of("slice_name", "x".repeat(251))), "slice_name", "Length must be between 1 and 250.");
        assertFieldError(put("/chart/1", "{\"slice_name\":null}"), "slice_name", "Length must be between 1 and 250.");
        assertFieldError(put("/chart/1", Map.of("datasource_type", "view")), "datasource_type", "Must be \"table\".");
        assertFieldError(put("/chart/1", Map.of("params", "x")), "params", "Must be an object.");
        assertFieldError(put("/chart/1", Map.of("query_context", List.of())), "query_context", "Must be an object.");
        assertFieldError(put("/chart/1", Map.of("dashboards", List.of("x"))), "dashboards", "Dashboard does not exist.");
        assertFieldError(put("/chart/1", Map.of("dashboards", 3)), "dashboards", "Dashboard does not exist.");
        assertThat(put("/chart/1", Map.of("datasource_type", "table", "slice_name", "x".repeat(250))).status()).isEqualTo(200);
    }

    @Test
    void requiresParamsWhenCreatingAChart() {
        Response res = post("/chart/", Map.of("slice_name", "No params", "viz_type", "bar", "datasource_id", 1, "datasource_type", "table"));
        assertFieldError(res, "params", "Must be an object.");
        assertThat(res.body().get("message").size()).isEqualTo(1);
    }

    @Test
    void validatesQueryContexts() {
        Map<String, Object> datasource = Map.of("id", 1, "type", "table");
        assertFieldError(post("/chart/data", Map.of("datasource", datasource, "queries", Map.of(), "result_format", "json",
                "result_type", "full")), "queries", "At least one query required.");
        assertFieldError(post("/chart/data", Map.of("datasource", datasource, "queries", List.of(), "result_format", "json",
                "result_type", "full")), "queries", "At least one query required.");
        assertFieldError(post("/chart/data", Map.of("datasource", datasource, "result_format", "json", "result_type", "full")),
                "queries", "At least one query required.");
    }

    @Test
    void runsSavedChartsWithTheirStoredResultTypeOrFull() {
        ObjectNode context = (ObjectNode) get("/chart/1").body().get("result").get("query_context");
        context.put("result_type", "query");
        assertThat(put("/chart/1", Map.of("query_context", context)).status()).isEqualTo(200);
        Response query = get("/chart/1/data");
        assertThat(query.status()).isEqualTo(200);
        assertThat(query.body().get("result").get(0).get("query").stringValue()).startsWith("SELECT ");
        assertThat(query.body().get("result").get(0).get("data")).isEmpty();

        context.remove("result_type");
        assertThat(put("/chart/1", Map.of("query_context", context)).status()).isEqualTo(200);
        Response full = get("/chart/1/data");
        assertThat(full.status()).isEqualTo(200);
        assertThat(full.body().get("result").get(0).get("data")).isNotEmpty();
    }

    @Test
    void refusesSavedDataOfChartsWithoutAnObjectAsQueryContext() {
        jdbc.update("UPDATE qd_chart SET query_context = ? WHERE id = 1", "[1]");
        assertMessage(get("/chart/1/data"), 400, "Chart has no saved query context");
    }

    @Test
    void treatsEmptyColumnValueFiltersAsNoFilters() {
        Response res = getRaw("/dataset/1/column/region/values?filters=");
        assertThat(res.status()).isEqualTo(200);
        assertThat(res.body().get("count").intValue()).isEqualTo(4);
    }
}

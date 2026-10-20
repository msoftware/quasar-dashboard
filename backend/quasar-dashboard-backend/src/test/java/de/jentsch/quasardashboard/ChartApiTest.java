package de.jentsch.quasardashboard;

import static org.assertj.core.api.Assertions.assertThat;

import de.jentsch.quasardashboard.support.ApiTest;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Chart CRUD, linking to dashboards and the data of saved charts. */
class ChartApiTest extends ApiTest {

    @org.springframework.beans.factory.annotation.Autowired
    org.springframework.jdbc.core.JdbcTemplate jdbc;

    private static Map<String, Object> chart(Object... overrides) {
        Map<String, Object> body = new HashMap<>(Map.of(
                "slice_name", "My chart",
                "viz_type", "bar",
                "datasource_id", 1,
                "datasource_type", "table",
                "params", Map.of("viz_type", "bar", "datasource", "1__table")));
        for (int i = 0; i < overrides.length; i += 2) body.put((String) overrides[i], overrides[i + 1]);
        return body;
    }

    @Test
    void returnsChartsWithTheirDashboards() {
        Response res = get("/chart/1");
        assertThat(res.status()).isEqualTo(200);
        JsonNode chart = res.body().get("result");
        assertThat(chart.get("slice_name").stringValue()).isEqualTo("Revenue by Region");
        assertThat(chart.get("dashboards").toString()).isEqualTo("[1]");
        assertThat(chart.get("datasource_type").stringValue()).isEqualTo("table");
        assertThat(chart.get("params").get("x_axis").stringValue()).isEqualTo("region");
        assertThat(chart.get("query_context").get("queries")).hasSize(1);
        assertThat(chart.get("cache_timeout").isNull()).isTrue();
        assertThat(get("/chart/99").status()).isEqualTo(404);
        assertThat(get("/chart/99").body().get("message").stringValue()).isEqualTo("Chart not found");
        assertThat(get("/chart/abc").status()).isEqualTo(404);
        assertThat(get("/chart/").body().get("result").get(9).get("dashboards").toString()).isEqualTo("[2]");
    }

    @Test
    void acceptsCustomVizTypesAndRejectsInvalidNames() {
        Response gauge = post("/chart/", chart("viz_type", "gauge", "params", Map.of("viz_type", "gauge")));
        assertThat(gauge.status()).isEqualTo(201);
        assertThat(gauge.body().get("result").get("viz_type").stringValue()).isEqualTo("gauge");
        Response bad = post("/chart/", chart("viz_type", "Not Valid!"));
        assertThat(bad.status()).isEqualTo(400);
        assertThat(bad.body().get("message").get("viz_type").get(0).stringValue()).isEqualTo("Must match ^[a-z][a-z0-9_]{0,63}$.");
    }

    @Test
    void createsUpdatesLinksAndDeletes() {
        Response created = post("/chart/", chart("dashboards", List.of(3), "description", "Test"));
        assertThat(created.status()).isEqualTo(201);
        long id = created.body().get("id").longValue();
        JsonNode result = created.body().get("result");
        assertThat(id).isEqualTo(11);
        assertThat(result.get("dashboards").toString()).isEqualTo("[3]");
        assertThat(result.get("changed_on").stringValue()).isEqualTo("2026-06-30T00:00:00.000Z");
        assertThat(result.get("description").stringValue()).isEqualTo("Test");
        assertThat(result.get("query_context").isNull()).isTrue();
        JsonNode layout = get("/dashboard/3").body().get("result").get("position_json").get("layout");
        assertThat(layout.toString()).isEqualTo("[{\"i\":\"chart-11\",\"x\":0,\"y\":0,\"w\":6,\"h\":8,\"minW\":2,\"minH\":2}]");

        Response updated = put("/chart/" + id, Map.of("slice_name", "  Renamed  "));
        assertThat(updated.status()).isEqualTo(200);
        assertThat(updated.body().get("result").get("slice_name").stringValue()).isEqualTo("Renamed");
        assertThat(updated.body().get("result").get("viz_type").stringValue()).isEqualTo("bar");

        Response deleted = delete("/chart/" + id);
        assertThat(deleted.body().toString()).isEqualTo("{\"message\":\"OK\"}");
        assertThat(get("/dashboard/3").body().get("result").get("position_json").get("items")).isEmpty();
        assertThat(get("/chart/" + id).status()).isEqualTo(404);
        assertThat(delete("/chart/" + id).status()).isEqualTo(404);
    }

    @Test
    void appendsBigNumbersSmallerAndBelowExistingItems() {
        Response bigNumber = post("/chart/", chart("viz_type", "big_number", "dashboards", List.of(2)));
        JsonNode position = get("/dashboard/2").body().get("result").get("position_json");
        JsonNode last = position.get("layout").get(2);
        assertThat(last.get("i").stringValue()).isEqualTo("chart-" + bigNumber.body().get("id").longValue());
        assertThat(last.get("y").intValue()).isEqualTo(8);
        assertThat(last.get("w").intValue()).isEqualTo(3);
        assertThat(last.get("h").intValue()).isEqualTo(4);
        assertThat(get("/dashboard/2").body().get("result").get("charts").toString()).isEqualTo("[9,10," + bigNumber.body().get("id") + "]");
    }

    @Test
    void linkingIsAdditiveAndDoesNotDuplicate() {
        Response linked = put("/chart/1", Map.of("dashboards", List.of(1, 3)));
        assertThat(linked.body().get("result").get("dashboards").toString()).isEqualTo("[1,3]");
        assertThat(get("/dashboard/1").body().get("result").get("charts")).hasSize(8);
        Response again = put("/chart/1", Map.of("dashboards", List.of(3)));
        assertThat(again.body().get("result").get("dashboards").toString()).isEqualTo("[1,3]");
        assertThat(get("/dashboard/3").body().get("result").get("position_json").get("items")).hasSize(1);
    }

    @Test
    void updatesParamsAndForcesTheVizTypeIntoThem() {
        Response res = put("/chart/1", Map.of("viz_type", "line", "params", Map.of("viz_type", "bar", "x_axis", "order_date"),
                "query_context", Map.of("queries", List.of()), "datasource_id", 2, "description", "changed"));
        JsonNode chart = res.body().get("result");
        assertThat(chart.get("viz_type").stringValue()).isEqualTo("line");
        assertThat(chart.get("params").get("viz_type").stringValue()).isEqualTo("line");
        assertThat(chart.get("params").get("x_axis").stringValue()).isEqualTo("order_date");
        assertThat(chart.get("datasource_id").intValue()).isEqualTo(2);
        assertThat(chart.get("description").stringValue()).isEqualTo("changed");
        Response vizOnly = put("/chart/1", Map.of("viz_type", "pie"));
        assertThat(vizOnly.body().get("result").get("params").get("viz_type").stringValue()).isEqualTo("pie");
        Map<String, Object> clear = new HashMap<>();
        clear.put("query_context", null);
        clear.put("description", null);
        Response cleared = put("/chart/1", clear);
        assertThat(cleared.body().get("result").get("query_context").isNull()).isTrue();
        assertThat(cleared.body().get("result").get("description").isNull()).isTrue();
        assertThat(get("/chart/1/data").status()).isEqualTo(400);
        assertThat(get("/chart/1/data").body().get("message").stringValue()).isEqualTo("Chart has no saved query context");
    }

    @Test
    void validatesPayloadsWithFieldErrors() {
        Response res = post("/chart/", chart("slice_name", "", "datasource_id", 99));
        assertThat(res.status()).isEqualTo(400);
        assertThat(res.body().get("message").propertyNames()).containsExactlyInAnyOrder("slice_name", "datasource_id");
        Response everything = post("/chart/", Map.of("slice_name", "x".repeat(251), "viz_type", 1, "datasource_id", "1",
                "datasource_type", "view", "params", List.of(), "dashboards", List.of(99), "description", 5,
                "query_context", "nope"));
        assertThat(everything.body().get("message").propertyNames()).containsExactlyInAnyOrder("slice_name", "viz_type",
                "datasource_id", "datasource_type", "params", "dashboards", "description", "query_context");
        assertThat(post("/chart/", chart("dashboards", "1")).status()).isEqualTo(400);
        assertThat(put("/chart/1", Map.of("slice_name", " ")).status()).isEqualTo(400);
        assertThat(put("/chart/99", Map.of("slice_name", "x")).status()).isEqualTo(404);
        assertThat(post("/chart/", "[]").status()).isEqualTo(400);
        assertThat(post("/chart/", "{nope").body().get("message").stringValue()).isEqualTo("Request body must be valid JSON");
        assertThat(perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(java.net.URI.create(API + "/chart/")))
                .status()).isEqualTo(400);
    }

    @Test
    void removesDeletedChartsFromDashboardsFilterScopesAndRefreshExceptions() {
        JsonNode metadata = get("/dashboard/1").body().get("result").get("json_metadata");
        tools.jackson.databind.node.ObjectNode filters = mapper.createObjectNode();
        filters.set("native_filter_configuration", metadata.get("native_filter_configuration").deepCopy());
        ((tools.jackson.databind.node.ObjectNode) filters.get("native_filter_configuration").get(0).get("scope"))
                .set("excluded", mapper.valueToTree(List.of(1, 2)));
        assertThat(put("/dashboard/1/filters", filters).status()).isEqualTo(200);
        assertThat(put("/dashboard/1", Map.of("json_metadata", Map.of("timed_refresh_immune_slices", List.of(1, 4)))).status())
                .isEqualTo(200);

        assertThat(delete("/chart/1").status()).isEqualTo(200);
        JsonNode d = get("/dashboard/1").body().get("result");
        assertThat(d.get("charts").toString()).doesNotContain("1,").isEqualTo("[4,2,3,6,7,8,5]");
        assertThat(d.get("position_json").get("layout").toString()).doesNotContain("\"chart-1\"");
        assertThat(d.get("json_metadata").get("native_filter_configuration").get(0).get("scope").get("excluded").toString()).isEqualTo("[2]");
        assertThat(d.get("json_metadata").get("timed_refresh_immune_slices").toString()).isEqualTo("[4]");
        assertThat(d.get("changed_on").stringValue()).isEqualTo("2026-06-30T00:00:00.000Z");
    }

    @Test
    void servesSavedChartDataAsJsonAndCsv() throws Exception {
        Response json = get("/chart/1/data");
        assertThat(json.status()).isEqualTo(200);
        assertThat(json.body().get("result").get(0).get("colnames").toString()).isEqualTo("[\"region\",\"total_revenue\"]");
        Response csv = getRaw("/chart/1/data?format=csv");
        assertThat(csv.raw().getHeader("Content-Disposition")).isEqualTo("attachment; filename=\"Revenue by Region.csv\"");
        assertThat(csv.raw().getContentAsString(java.nio.charset.StandardCharsets.UTF_8)).startsWith("region,total_revenue\r\nEMEA,");
        Response badFormat = getRaw("/chart/1/data?format=xml");
        assertThat(badFormat.status()).isEqualTo(400);
        assertThat(badFormat.body().get("message").get("format").get(0).stringValue()).isEqualTo("Must be \"json\" or \"csv\"");
        assertThat(get("/chart/99/data").status()).isEqualTo(404);
    }

    @Test
    void answersCorruptMetadataWithAGeneric500() {
        jdbc.update("UPDATE qd_chart SET params = ? WHERE id = 1", "{not json");
        Response res = get("/chart/1");
        assertThat(res.status()).isEqualTo(500);
        assertThat(res.body().get("message").stringValue()).isEqualTo("Internal server error");
        assertThat(res.body().get("errors").get(0).get("error_type").stringValue()).isEqualTo("GENERIC_BACKEND_ERROR");
    }

    @Test
    void usesRfc6266ForNonAsciiCsvFileNames() {
        put("/chart/1", Map.of("slice_name", "Umsatz je Region – Übersicht"));
        Response csv = getRaw("/chart/1/data?format=csv");
        assertThat(csv.raw().getHeader("Content-Disposition")).contains("filename*=UTF-8''Umsatz");
    }
}

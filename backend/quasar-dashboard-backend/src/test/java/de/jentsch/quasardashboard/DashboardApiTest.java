package de.jentsch.quasardashboard;

import static org.assertj.core.api.Assertions.assertThat;

import de.jentsch.quasardashboard.support.ApiTest;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Dashboard CRUD, lookup by id or slug, charts and native filters. */
class DashboardApiTest extends ApiTest {

    private static Map<String, Object> position(int x) {
        return Map.of("version", 1, "columns", 12, "rowHeight", 50,
                "items", List.of(Map.of("id", "chart-1", "type", "chart", "chartId", 1),
                        Map.of("id", "md-1", "type", "markdown", "markdown", "# Hi", "background", "card")),
                "layout", List.of(Map.of("i", "chart-1", "x", x, "y", 0, "w", 6, "h", 8), Map.of("i", "md-1", "x", 0, "y", 8, "w", 4, "h", 4)));
    }

    @Test
    void readsByIdOrSlugAndListsItsCharts() {
        Response bySlug = get("/dashboard/sales-overview");
        assertThat(bySlug.body().get("id").intValue()).isEqualTo(1);
        assertThat(bySlug.body().get("result").get("charts").toString()).isEqualTo("[4,1,2,3,6,7,8,5]");
        assertThat(bySlug.body().get("result").get("json_metadata").get("native_filter_configuration")).hasSize(3);
        Response charts = get("/dashboard/1/charts");
        assertThat(charts.body().get("result")).hasSize(8);
        assertThat(charts.body().get("result").get(0).get("id").intValue()).isEqualTo(4);
        assertThat(charts.body().get("result").get(0).get("dashboards").toString()).isEqualTo("[1]");
        Response chartsBySlug = get("/dashboard/sales-overview/charts");
        assertThat(chartsBySlug.body().get("result").toString()).isEqualTo(charts.body().get("result").toString());
        assertThat(get("/dashboard/empty/charts").body().get("result")).isEmpty();
        assertThat(get("/dashboard/nope").status()).isEqualTo(404);
        assertThat(get("/dashboard/nope").body().get("message").stringValue()).isEqualTo("Dashboard not found");
        assertThat(get("/dashboard/nope/charts").status()).isEqualTo(404);
        assertThat(get("/dashboard/99").status()).isEqualTo(404);
        assertThat(get("/dashboard/0").status()).isEqualTo(404);
    }

    @Test
    void createsWithDefaultsRejectsDuplicateSlugsUpdatesAndDeletes() {
        Response created = post("/dashboard/", Map.of("dashboard_title", " New ", "slug", "new"));
        assertThat(created.status()).isEqualTo(201);
        long id = created.body().get("id").longValue();
        JsonNode d = created.body().get("result");
        assertThat(d.get("dashboard_title").stringValue()).isEqualTo("New");
        assertThat(d.get("position_json").toString()).isEqualTo("{\"version\":1,\"columns\":12,\"rowHeight\":50,\"items\":[],\"layout\":[]}");
        assertThat(d.get("json_metadata").toString()).isEqualTo(
                "{\"refresh_frequency\":0,\"native_filter_configuration\":[],\"color_scheme\":null,\"timed_refresh_immune_slices\":[]}");
        assertThat(d.get("published").booleanValue()).isFalse();
        assertThat(d.get("description").isNull()).isTrue();
        assertThat(d.get("charts")).isEmpty();

        Response conflict = post("/dashboard/", Map.of("dashboard_title", "Other", "slug", "new"));
        assertThat(conflict.status()).isEqualTo(409);
        assertThat(conflict.body().get("message").get("slug").get(0).stringValue()).isEqualTo("Slug already exists.");
        assertThat(post("/dashboard/", Map.of("dashboard_title", "x", "slug", "Bad Slug")).status()).isEqualTo(400);
        assertThat(post("/dashboard/", Map.of("dashboard_title", "")).status()).isEqualTo(400);

        Response updated = put("/dashboard/" + id, Map.of("position_json", position(6), "json_metadata", Map.of("refresh_frequency", 60)));
        JsonNode result = updated.body().get("result");
        assertThat(result.get("position_json").get("layout").get(0).get("x").intValue()).isEqualTo(6);
        assertThat(result.get("charts").toString()).isEqualTo("[1]");
        assertThat(result.get("json_metadata").get("refresh_frequency").intValue()).isEqualTo(60);
        assertThat(result.get("json_metadata").get("native_filter_configuration")).isEmpty();
        assertThat(get("/chart/1").body().get("result").get("dashboards").toString()).isEqualTo("[1," + id + "]");

        JsonNode filters = get("/dashboard/1").body().get("result").get("json_metadata").get("native_filter_configuration");
        Response withFilters = put("/dashboard/" + id + "/filters", Map.of("native_filter_configuration", filters));
        assertThat(withFilters.body().get("result").get("json_metadata").get("native_filter_configuration")).hasSize(3);
        assertThat(withFilters.body().get("result").get("json_metadata").get("refresh_frequency").intValue()).isEqualTo(60);

        assertThat(delete("/dashboard/" + id).status()).isEqualTo(200);
        assertThat(get("/chart/1").status()).isEqualTo(200);
        assertThat(get("/chart/1").body().get("result").get("dashboards").toString()).isEqualTo("[1]");
        assertThat(delete("/dashboard/" + id).status()).isEqualTo(404);
    }

    @Test
    void updatesPropertiesKeepsOwnSlugAndAllowsClearingIt() {
        Map<String, Object> props = new HashMap<>();
        props.put("dashboard_title", "Sales");
        props.put("slug", "sales-overview");
        props.put("description", null);
        props.put("published", false);
        props.put("css", ".x{}");
        Response res = put("/dashboard/1", props);
        assertThat(res.status()).isEqualTo(200);
        JsonNode d = res.body().get("result");
        assertThat(d.get("dashboard_title").stringValue()).isEqualTo("Sales");
        assertThat(d.get("description").isNull()).isTrue();
        assertThat(d.get("published").booleanValue()).isFalse();
        assertThat(d.get("css").stringValue()).isEqualTo(".x{}");
        assertThat(d.get("charts")).hasSize(8);
        Map<String, Object> noSlug = new HashMap<>();
        noSlug.put("slug", null);
        assertThat(put("/dashboard/1", noSlug).body().get("result").get("slug").isNull()).isTrue();
        assertThat(get("/dashboard/sales-overview").status()).isEqualTo(404);
        assertThat(put("/dashboard/2", Map.of("slug", "empty")).status()).isEqualTo(409);
        assertThat(put("/dashboard/99", Map.of("dashboard_title", "x")).status()).isEqualTo(404);
    }

    @Test
    void validatesPayloads() {
        Response all = post("/dashboard/", Map.of("dashboard_title", "x".repeat(501), "slug", 5, "published", "yes",
                "position_json", Map.of("version", 2), "description", 1, "css", false));
        assertThat(all.status()).isEqualTo(400);
        assertThat(all.body().get("message").propertyNames())
                .containsExactlyInAnyOrder("dashboard_title", "slug", "published", "position_json", "description", "css");
        for (Object metadata : List.of("nope", Map.of("native_filter_configuration", "x"), Map.of("refresh_frequency", -1),
                Map.of("refresh_frequency", 1.5), Map.of("native_filter_configuration", List.of(Map.of("id", "x"))))) {
            Response res = post("/dashboard/", Map.of("dashboard_title", "x", "json_metadata", metadata));
            assertThat(res.status()).as("%s", metadata).isEqualTo(400);
            assertThat(res.body().get("message").has("json_metadata")).isTrue();
        }
        assertThat(post("/dashboard/", "42").status()).isEqualTo(400);
        assertThat(post("/dashboard/", Map.of("dashboard_title", "ok", "json_metadata", Map.of("color_scheme", "qdPastel"))).status())
                .isEqualTo(201);
    }

    @Test
    void rejectsInvalidLayouts() {
        List<Map<String, Object>> invalid = List.of(
                Map.of("version", 1, "columns", 10, "rowHeight", 50, "items", List.of(), "layout", List.of()),
                Map.of("version", 1, "columns", 12, "rowHeight", "50", "items", List.of(), "layout", List.of()),
                Map.of("version", 1, "columns", 24, "rowHeight", 50, "items", Map.of(), "layout", List.of()),
                Map.of("version", 1, "columns", 12, "rowHeight", 50, "items", List.of(),
                        "layout", List.of(Map.of("i", "a", "x", -1, "y", 0, "w", 1, "h", 1))),
                Map.of("version", 1, "columns", 12, "rowHeight", 50, "items", List.of(),
                        "layout", List.of(Map.of("i", "a", "x", 0, "y", 0, "w", 0, "h", 1))),
                Map.of("version", 1, "columns", 12, "rowHeight", 50, "items", List.of(),
                        "layout", List.of(Map.of("x", 0, "y", 0, "w", 1, "h", 1))),
                Map.of("version", 1, "columns", 12, "rowHeight", 50, "items", List.of(Map.of("id", "a", "type", "chart", "chartId", "1")),
                        "layout", List.of()),
                Map.of("version", 1, "columns", 12, "rowHeight", 50, "items", List.of(Map.of("id", "a", "type", "markdown")), "layout", List.of()),
                Map.of("version", 1, "columns", 12, "rowHeight", 50, "items", List.of(Map.of("type", "markdown", "markdown", "x")),
                        "layout", List.of()),
                Map.of("version", 1, "columns", 12, "rowHeight", 50, "items", List.of(Map.of("id", "a", "type", "image")), "layout", List.of()));
        for (Map<String, Object> p : invalid) {
            Response res = put("/dashboard/1", Map.of("position_json", p));
            assertThat(res.status()).as("%s", p).isEqualTo(400);
            assertThat(res.body().get("message").get("position_json").get(0).stringValue()).isEqualTo("Invalid layout.");
        }
        Map<String, Object> nullPosition = new HashMap<>();
        nullPosition.put("position_json", null);
        assertThat(put("/dashboard/1", nullPosition).status()).isEqualTo(400);
        assertThat(put("/dashboard/1", Map.of("position_json", Map.of("version", 1, "columns", 24, "rowHeight", 40, "items", List.of(),
                "layout", List.of()))).status()).isEqualTo(200);
    }

    @Test
    void validatesNativeFilterConfigurations() {
        Response bad = put("/dashboard/1/filters", Map.of("native_filter_configuration", List.of(Map.of("id", "f", "name", "F"))));
        assertThat(bad.status()).isEqualTo(400);
        assertThat(bad.body().get("message").get("native_filter_configuration").get(0).stringValue()).isEqualTo("Invalid filter configuration.");
        assertThat(put("/dashboard/1/filters", Map.of()).status()).isEqualTo(400);
        assertThat(put("/dashboard/1/filters", Map.of("native_filter_configuration", List.of(Map.of("id", "f", "name", "F",
                "filterType", "filter_select", "targets", List.of(), "scope", Map.of("excluded", "x"))))).status()).isEqualTo(400);
        Response cleared = put("/dashboard/1/filters", Map.of("native_filter_configuration", List.of()));
        assertThat(cleared.status()).isEqualTo(200);
        assertThat(cleared.body().get("result").get("json_metadata").get("native_filter_configuration")).isEmpty();
        assertThat(put("/dashboard/99/filters", Map.of("native_filter_configuration", List.of())).status()).isEqualTo(404);
    }

    @Test
    void createsWithAllProperties() {
        Map<String, Object> body = new HashMap<>(Map.of("dashboard_title", "Full", "slug", "full", "description", "d", "published", true,
                "css", "a{}", "position_json", position(0), "json_metadata", Map.of("refresh_frequency", 30, "color_scheme", "qdVivid")));
        JsonNode d = post("/dashboard", body).body().get("result");
        assertThat(d.get("published").booleanValue()).isTrue();
        assertThat(d.get("charts").toString()).isEqualTo("[1]");
        assertThat(d.get("json_metadata").get("color_scheme").stringValue()).isEqualTo("qdVivid");
        assertThat(d.get("json_metadata").get("timed_refresh_immune_slices")).isEmpty();
        assertThat(get("/dashboard/full").body().get("result").get("description").stringValue()).isEqualTo("d");
    }
}

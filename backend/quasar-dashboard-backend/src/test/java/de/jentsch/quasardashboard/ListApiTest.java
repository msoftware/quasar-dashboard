package de.jentsch.quasardashboard;

import static org.assertj.core.api.Assertions.assertThat;

import de.jentsch.quasardashboard.support.ApiTest;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** List endpoints with {@code q}: filters, sorting, pagination, validation. */
class ListApiTest extends ApiTest {

    private static List<String> values(JsonNode list, String field) {
        return list.get("result").values().stream().map(n -> n.get(field).asString()).toList();
    }

    @Test
    void filtersDatasetsWithContainsAndReturnsCountIdsResult() {
        Response res = getRaw("/dataset/" + q(Map.of("filters", List.of(Map.of("col", "table_name", "opr", "ct", "value", "SAL")),
                "page", 0, "page_size", 25)));
        assertThat(res.status()).isEqualTo(200);
        assertThat(res.body().get("count").intValue()).isEqualTo(1);
        assertThat(res.body().get("ids").toString()).isEqualTo("[1]");
        JsonNode first = res.body().get("result").get(0);
        assertThat(first.get("table_name").stringValue()).isEqualTo("sales");
        assertThat(first.get("column_count").intValue()).isEqualTo(10);
        assertThat(first.get("database").toString()).isEqualTo("{\"id\":1,\"database_name\":\"analytics\"}");
        assertThat(first.has("columns")).isFalse();
        assertThat(first.has("metrics")).isFalse();
    }

    @Test
    void paginatesAndSortsWithCountBeforePagination() {
        Response res = getRaw("/dataset/" + q(Map.of("order_column", "table_name", "order_direction", "desc", "page", 1, "page_size", 2)));
        assertThat(res.body().get("count").intValue()).isEqualTo(4);
        assertThat(values(res.body(), "table_name")).containsExactly("inventory", "employees");
    }

    @Test
    void defaultOrderOfDatasetsIsTableNameAscending() {
        assertThat(values(get("/dataset/").body(), "table_name")).containsExactly("employees", "inventory", "sales", "web_traffic");
        assertThat(values(get("/dataset").body(), "table_name")).hasSize(4);
    }

    @Test
    void sortsDatasetsByDatabaseColumnCountAndChangedOn() {
        assertThat(values(getRaw("/dataset/" + q(Map.of("order_column", "column_count"))).body(), "table_name"))
                .containsExactly("web_traffic", "employees", "inventory", "sales");
        assertThat(values(getRaw("/dataset/" + q(Map.of("order_column", "database", "order_direction", "desc"))).body(), "table_name"))
                .containsExactly("inventory", "sales", "web_traffic", "employees"); // ties by id
        // equal changed_on: ties are ordered by id
        assertThat(values(getRaw("/dataset/" + q(Map.of("order_column", "changed_on"))).body(), "table_name"))
                .containsExactly("sales", "web_traffic", "employees", "inventory");
    }

    @Test
    void supportsEqSwInNeqAndTheDatabaseFilter() {
        Response byDb = getRaw("/dataset/" + q(Map.of("filters", List.of(Map.of("col", "database", "opr", "eq", "value", 2)))));
        assertThat(values(byDb.body(), "table_name")).containsExactly("inventory");
        Response sw = getRaw("/chart/" + q(Map.of("filters", List.of(Map.of("col", "slice_name", "opr", "sw", "value", "revenue")))));
        assertThat(sw.body().get("count").intValue()).isEqualTo(5);
        Response in = getRaw("/chart/" + q(Map.of("filters", List.of(Map.of("col", "viz_type", "opr", "in", "value", List.of("pie", "line"))))));
        assertThat(in.body().get("count").intValue()).isEqualTo(3);
        Response unpublished = getRaw("/dashboard/" + q(Map.of("filters", List.of(Map.of("col", "published", "opr", "eq", "value", false)))));
        assertThat(values(unpublished.body(), "slug")).containsExactly("empty");
        assertThat(unpublished.body().get("result").get(0).has("position_json")).isFalse();
        assertThat(unpublished.body().get("result").get(0).has("json_metadata")).isFalse();
        assertThat(unpublished.body().get("result").get(0).get("charts").toString()).isEqualTo("[]");
        Response neq = getRaw("/chart/" + q(Map.of("filters", List.of(Map.of("col", "datasource_id", "opr", "neq", "value", 1)))));
        assertThat(values(neq.body(), "slice_name")).containsExactlyInAnyOrder("Daily Visits by Device", "Bounce Rate by Page");
    }

    @Test
    void comparesNumbersAndTextWithGtAndLt() {
        Response gt = getRaw("/chart/" + q(Map.of("filters", List.of(Map.of("col", "id", "opr", "gt", "value", 8)), "order_column", "id")));
        assertThat(gt.body().get("ids").toString()).isEqualTo("[9,10]");
        Response lt = getRaw("/chart/" + q(Map.of("filters", List.of(Map.of("col", "id", "opr", "lt", "value", "3")), "order_column", "id")));
        assertThat(lt.body().get("ids").toString()).isEqualTo("[1,2]");
        Response text = getRaw("/dataset/" + q(Map.of("filters", List.of(Map.of("col", "table_name", "opr", "gt", "value", "s")))));
        assertThat(values(text.body(), "table_name")).containsExactly("sales", "web_traffic");
        Response notANumber = getRaw("/chart/" + q(Map.of("filters", List.of(Map.of("col", "id", "opr", "gt", "value", "x")))));
        assertThat(notANumber.body().get("count").intValue()).isZero();
    }

    @Test
    void eqWithUncoercibleValuesMatchesNothingAndNeqMatchesAll() {
        Response eq = getRaw("/dashboard/" + q(Map.of("filters", List.of(Map.of("col", "published", "opr", "eq", "value", "yes")))));
        assertThat(eq.body().get("count").intValue()).isZero();
        Response neq = getRaw("/dashboard/" + q(Map.of("filters", List.of(Map.of("col", "published", "opr", "neq", "value", "yes")))));
        assertThat(neq.body().get("count").intValue()).isEqualTo(3);
        Response publishedText = getRaw("/dashboard/" + q(Map.of("filters", List.of(Map.of("col", "published", "opr", "eq", "value", "true")))));
        assertThat(publishedText.body().get("count").intValue()).isEqualTo(2);
        Response emptyIn = getRaw("/chart/" + q(Map.of("filters", List.of(Map.of("col", "viz_type", "opr", "in", "value", List.of())))));
        assertThat(emptyIn.body().get("count").intValue()).isZero();
        Response slugNeq = getRaw("/dashboard/" + q(Map.of("filters", List.of(Map.of("col", "slug", "opr", "neq", "value", "empty")))));
        assertThat(slugNeq.body().get("count").intValue()).isEqualTo(2);
    }

    @Test
    void containsEscapesLikeWildcards() {
        Response pct = getRaw("/chart/" + q(Map.of("filters", List.of(Map.of("col", "slice_name", "opr", "ct", "value", "%")))));
        assertThat(pct.body().get("count").intValue()).isZero();
        Response underscore = getRaw("/dataset/" + q(Map.of("filters", List.of(Map.of("col", "table_name", "opr", "ct", "value", "b_")))));
        assertThat(values(underscore.body(), "table_name")).containsExactly("web_traffic");
    }

    @Test
    void sortsChartsAndDashboards() {
        Response bySlice = getRaw("/chart/" + q(Map.of("order_column", "slice_name", "page_size", 3)));
        assertThat(values(bySlice.body(), "slice_name"))
                .containsExactly("Bounce Rate by Page", "Daily Visits by Device", "Monthly Revenue by Region");
        Response byViz = getRaw("/chart/" + q(Map.of("order_column", "viz_type", "order_direction", "desc", "page_size", 1)));
        assertThat(values(byViz.body(), "viz_type")).containsExactly("table");
        Response byTitle = getRaw("/dashboard/" + q(Map.of("order_column", "dashboard_title")));
        assertThat(values(byTitle.body(), "dashboard_title")).containsExactly("Leeres Dashboard", "Sales Overview", "Web Traffic");
        Response byPublished = getRaw("/dashboard/" + q(Map.of("order_column", "published")));
        assertThat(values(byPublished.body(), "slug")).first().isEqualTo("empty");
        // default order: changed_on desc, ties by id
        assertThat(get("/chart/").body().get("ids").toString()).isEqualTo("[1,2,3,4,5,6,7,8,9,10]");
    }

    @Test
    void listsDatabasesAndReturnsDetails() {
        Response list = get("/database/");
        assertThat(values(list.body(), "database_name")).containsExactly("analytics", "warehouse");
        Response filtered = getRaw("/database/" + q(Map.of("filters", List.of(Map.of("col", "backend", "opr", "eq", "value", "duckdb")))));
        assertThat(values(filtered.body(), "database_name")).containsExactly("warehouse");
        assertThat(get("/database").status()).isEqualTo(200);
        Response detail = get("/database/2");
        assertThat(detail.body().toString())
                .isEqualTo("{\"id\":2,\"result\":{\"id\":2,\"database_name\":\"warehouse\",\"backend\":\"duckdb\"}}");
        assertThat(get("/database/99").status()).isEqualTo(404);
        assertThat(get("/database/99").body().get("message").stringValue()).isEqualTo("Database not found");
        assertThat(get("/database/abc").status()).isEqualTo(404);
    }

    @Test
    void rejectsInvalidQWith400() {
        assertThat(getRaw("/dataset/?q=%7Bnope").status()).isEqualTo(400);
        assertThat(getRaw("/dataset/?q=%7Bnope").body().get("message").stringValue()).isEqualTo("Invalid \"q\" parameter: not valid JSON");
        assertThat(getRaw("/dataset/?q=%5B1%5D").status()).isEqualTo(400);
        Response pageSize = getRaw("/dataset/" + q(Map.of("page_size", 101)));
        assertThat(pageSize.status()).isEqualTo(400);
        assertThat(pageSize.body().get("message").get("page_size").get(0).stringValue()).isEqualTo("Must be between 1 and 100");
        assertThat(getRaw("/dataset/" + q(Map.of("page", -1))).status()).isEqualTo(400);
        assertThat(getRaw("/dataset/" + q(Map.of("page", 1.5))).status()).isEqualTo(400);
        assertThat(getRaw("/dataset/" + q(Map.of("order_direction", "up"))).status()).isEqualTo(400);
        assertThat(getRaw("/dataset/" + q(Map.of("order_column", 3))).status()).isEqualTo(400);
        Response secret = getRaw("/dataset/" + q(Map.of("filters", List.of(Map.of("col", "secret", "opr", "eq", "value", 1)))));
        assertThat(secret.status()).isEqualTo(400);
        assertThat(secret.body().get("message").get("filters").get(0).stringValue()).isEqualTo("Column \"secret\" is not filterable");
        assertThat(getRaw("/dataset/" + q(Map.of("filters", List.of(Map.of("col", "id", "opr", "xx", "value", 1))))).status()).isEqualTo(400);
        assertThat(getRaw("/dataset/" + q(Map.of("filters", "nope"))).status()).isEqualTo(400);
        Response unsortable = getRaw("/dataset/" + q(Map.of("order_column", "description")));
        assertThat(unsortable.body().get("message").get("order_column").get(0).stringValue())
                .isEqualTo("Column \"description\" is not sortable");
        assertThat(getRaw("/chart/" + q(Map.of("page", 0, "page_size", 25, "filters", List.of()))).status()).isEqualTo(200);
    }
}

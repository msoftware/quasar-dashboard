package de.jentsch.quasardashboard;

import static org.assertj.core.api.Assertions.assertThat;

import de.jentsch.quasardashboard.support.ApiTest;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** {@code /dataset/{id}} and the distinct column values. */
class DatasetApiTest extends ApiTest {

    private String filters(Object value) {
        return URLEncoder.encode(json(value), StandardCharsets.UTF_8);
    }

    @Test
    void returnsDetailsWithColumnsAndMetrics() {
        Response res = get("/dataset/1");
        assertThat(res.status()).isEqualTo(200);
        JsonNode ds = res.body().get("result");
        assertThat(res.body().get("id").intValue()).isEqualTo(1);
        assertThat(ds.get("columns")).hasSize(10);
        assertThat(ds.get("metrics")).hasSize(3);
        assertThat(ds.get("main_dttm_col").stringValue()).isEqualTo("order_date");
        assertThat(ds.get("schema").stringValue()).isEqualTo("public");
        assertThat(ds.get("changed_on").stringValue()).isEqualTo("2026-06-29T12:00:00.000Z");
        JsonNode orderDate = ds.get("columns").get(1);
        assertThat(orderDate.get("column_name").stringValue()).isEqualTo("order_date");
        assertThat(orderDate.get("type_generic").intValue()).isEqualTo(2);
        assertThat(orderDate.get("is_dttm").booleanValue()).isTrue();
        assertThat(orderDate.get("verbose_name").isNull()).isTrue();
        assertThat(ds.get("columns").get(0).get("groupby").booleanValue()).isFalse();
        JsonNode revenue = ds.get("metrics").get(1);
        assertThat(revenue.get("metric_name").stringValue()).isEqualTo("total_revenue");
        assertThat(revenue.get("expression").stringValue()).isEqualTo("SUM(revenue)");
        assertThat(revenue.get("d3format").stringValue()).isEqualTo("€,.2f");
        assertThat(revenue.get("verbose_name").stringValue()).isEqualTo("Total revenue");
        assertThat(get("/dataset/99").status()).isEqualTo(404);
        assertThat(get("/dataset/99").body().get("message").stringValue()).isEqualTo("Dataset not found");
        assertThat(get("/dataset/-1").status()).isEqualTo(404);
    }

    @Test
    void returnsDistinctColumnValuesWithSearchLimitAndFilters() {
        assertThat(get("/dataset/1/column/region/values").body().toString())
                .isEqualTo("{\"result\":[\"AMER\",\"APAC\",\"EMEA\",\"LATAM\"],\"count\":4}");
        Response search = getRaw("/dataset/1/column/country/values?search=an&limit=2");
        assertThat(search.body().get("result").toString()).isEqualTo("[\"Canada\",\"France\"]");
        assertThat(search.body().get("count").intValue()).isEqualTo(4); // Canada, France, Germany, Japan
        Response cascaded = getRaw("/dataset/1/column/country/values?filters="
                + filters(List.of(Map.of("col", "region", "op", "IN", "val", List.of("AMER")))));
        assertThat(cascaded.body().get("result").toString()).isEqualTo("[\"Canada\",\"United States\"]");
        assertThat(get("/dataset/1/column/nope/values").status()).isEqualTo(404);
        assertThat(get("/dataset/1/column/nope/values").body().get("message").stringValue()).isEqualTo("Column not found");
        assertThat(get("/dataset/99/column/region/values").status()).isEqualTo(404);
    }

    @Test
    void columnValuesExcludeNullAndSupportOtherTypes() {
        assertThat(get("/dataset/1/column/channel/values").body().get("result").toString())
                .isEqualTo("[\"Online\",\"Partner\",\"Retail\"]");
        assertThat(get("/dataset/1/column/is_returned/values").body().get("result").toString()).isEqualTo("[false,true]");
        JsonNode quantities = get("/dataset/1/column/quantity/values").body();
        assertThat(quantities.get("count").intValue()).isEqualTo(20);
        assertThat(quantities.get("result").get(0).intValue()).isEqualTo(1);
        JsonNode hireDates = getRaw("/dataset/3/column/hire_date/values?limit=1").body();
        assertThat(hireDates.get("result").get(0).longValue()).isEqualTo(1422316800000L); // 2015-01-27
        Response unicodeSearch = getRaw("/dataset/2/column/page/values?search=" + URLEncoder.encode("%", StandardCharsets.UTF_8));
        assertThat(unicodeSearch.body().get("result")).isEmpty();
        Response caseInsensitive = getRaw("/dataset/2/column/page/values?search=HOME");
        assertThat(caseInsensitive.body().get("result").toString()).isEqualTo("[\"/home\"]");
    }

    @Test
    void validatesColumnValueParameters() {
        assertThat(getRaw("/dataset/1/column/region/values?limit=0").status()).isEqualTo(400);
        assertThat(getRaw("/dataset/1/column/region/values?limit=10001").status()).isEqualTo(400);
        Response notANumber = getRaw("/dataset/1/column/region/values?limit=ten");
        assertThat(notANumber.status()).isEqualTo(400);
        assertThat(notANumber.body().get("message").get("limit").get(0).stringValue()).isEqualTo("Must be 1..10000");
        Response badJson = getRaw("/dataset/1/column/region/values?filters=" + filters("{nope"));
        assertThat(badJson.status()).isEqualTo(400);
        assertThat(badJson.body().get("message").get("filters").get(0).stringValue()).isEqualTo("Must be URL encoded JSON");
        Response notArray = getRaw("/dataset/1/column/region/values?filters=" + filters(Map.of("col", "region")));
        assertThat(notArray.body().get("message").get("filters").get(0).stringValue()).isEqualTo("Must be an array");
        Response unknownColumn = getRaw("/dataset/1/column/region/values?filters="
                + filters(List.of(Map.of("col", "nope", "op", "==", "val", 1))));
        assertThat(unknownColumn.status()).isEqualTo(422);
        assertThat(unknownColumn.body().get("errors").get(0).get("error_type").stringValue()).isEqualTo("INVALID_COLUMN_ERROR");
        Response unknownOperator = getRaw("/dataset/1/column/region/values?filters="
                + filters(List.of(Map.of("col", "region", "op", "XX", "val", 1))));
        assertThat(unknownOperator.status()).isEqualTo(422);
    }
}

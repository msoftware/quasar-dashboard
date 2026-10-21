package de.jentsch.quasardashboard.dashboard;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/** Structure checks and edits of {@code position_json} and {@code json_metadata} without a database. */
class PositionsTest {

    private static final JsonMapper MAPPER = JsonMapper.builder().build();

    private static JsonNode json(String text) {
        return MAPPER.readTree(text);
    }

    /** A valid layout with {@code layout} and {@code items} replaced by the given JSON arrays. */
    private static JsonNode position(String layout, String items) {
        return json("{\"version\":1,\"columns\":12,\"rowHeight\":50,\"layout\":" + layout + ",\"items\":" + items + "}");
    }

    @Test
    void acceptsValidLayoutsWithChartsAndMarkdown() {
        assertThat(Positions.isPosition(Positions.emptyPosition())).isTrue();
        assertThat(Positions.isPosition(position("""
                [{"i":"a","x":0,"y":0,"w":6,"h":8},{"i":"b","x":6,"y":0,"w":6,"h":8}]""", """
                [{"id":"a","type":"chart","chartId":1},{"id":"b","type":"markdown","markdown":"# Hi"}]"""))).isTrue();
        // as in the mock backend: any string, also an empty one
        assertThat(Positions.isPosition(position("[]", "[{\"id\":\"m\",\"type\":\"markdown\",\"markdown\":\"\"}]"))).isTrue();
        assertThat(Positions.isPosition(json("{\"version\":1,\"columns\":24,\"rowHeight\":40.5,\"layout\":[],\"items\":[]}"))).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "null",
        "[]",
        "{\"columns\":12,\"rowHeight\":50,\"layout\":[],\"items\":[]}",
        "{\"version\":2,\"columns\":12,\"rowHeight\":50,\"layout\":[],\"items\":[]}",
        "{\"version\":1,\"columns\":6,\"rowHeight\":50,\"layout\":[],\"items\":[]}",
        "{\"version\":1,\"columns\":12,\"layout\":[],\"items\":[]}",
        "{\"version\":1,\"columns\":12,\"rowHeight\":\"50\",\"layout\":[],\"items\":[]}",
        "{\"version\":1,\"columns\":12,\"rowHeight\":50,\"layout\":[],\"items\":{}}",
        "{\"version\":1,\"columns\":12,\"rowHeight\":50,\"items\":[]}",
        "{\"version\":1,\"columns\":12,\"rowHeight\":50,\"layout\":{},\"items\":[]}"
    })
    void rejectsInvalidLayoutFrames(String text) {
        assertThat(Positions.isPosition(json(text))).isFalse();
    }

    @Test
    void rejectsMissingLayouts() {
        assertThat(Positions.isPosition(null)).isFalse();
        assertThat(Positions.isPosition(json("{\"version\":1,\"columns\":12,\"rowHeight\":50,\"layout\":[]}"))).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "[{\"x\":0,\"y\":0,\"w\":1,\"h\":1}]",
        "[{\"i\":\"a\",\"y\":0,\"w\":1,\"h\":1}]",
        "[{\"i\":\"a\",\"x\":-1,\"y\":0,\"w\":1,\"h\":1}]",
        "[{\"i\":\"a\",\"x\":0,\"y\":0.5,\"w\":1,\"h\":1}]",
        "[{\"i\":\"a\",\"x\":0,\"y\":0,\"w\":0,\"h\":1}]",
        "[{\"i\":\"a\",\"x\":0,\"y\":0,\"w\":1,\"h\":0}]"
    })
    void rejectsInvalidLayoutEntries(String layout) {
        assertThat(Positions.isPosition(position(layout, "[]"))).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "[{\"type\":\"chart\",\"chartId\":1}]",
        "[{\"id\":\"a\",\"type\":\"chart\"}]",
        "[{\"id\":\"a\",\"type\":\"chart\",\"chartId\":\"1\"}]",
        "[{\"id\":\"a\",\"type\":\"markdown\"}]",
        "[{\"id\":\"a\",\"type\":\"markdown\",\"markdown\":5}]",
        "[{\"id\":\"a\",\"type\":\"image\",\"markdown\":\"x\"}]",
        "[{\"id\":\"a\"}]"
    })
    void rejectsInvalidItems(String items) {
        assertThat(Positions.isPosition(position("[]", items))).isFalse();
    }

    @Test
    void checksNativeFilterConfigurations() {
        String valid = "{\"id\":\"f\",\"name\":\"Region\",\"filterType\":\"filter_select\",\"targets\":[],\"scope\":{\"excluded\":[3]}}";
        assertThat(Positions.isFilterConfiguration(json("[]"))).isTrue();
        assertThat(Positions.isFilterConfiguration(json("[" + valid + "]"))).isTrue();
        assertThat(Positions.isFilterConfiguration(null)).isFalse();
        assertThat(Positions.isFilterConfiguration(json("{}"))).isFalse();
        for (String broken : new String[] {
            valid.replace("\"id\":\"f\",", ""),
            valid.replace("\"name\":\"Region\",", ""),
            valid.replace("\"filterType\":\"filter_select\",", ""),
            valid.replace("\"targets\":[]", "\"targets\":{}"),
            valid.replace("\"targets\":[],", ""),
            valid.replace(",\"scope\":{\"excluded\":[3]}", ""),
            valid.replace("\"scope\":{\"excluded\":[3]}", "\"scope\":[]"),
            valid.replace("{\"excluded\":[3]}", "{}"),
            valid.replace("\"excluded\":[3]", "\"excluded\":3")
        }) {
            assertThat(Positions.isFilterConfiguration(json("[" + broken + "]"))).as(broken).isFalse();
        }
    }

    @Test
    void mergesMetadataShallowlyOntoACopyOrTheDefaults() {
        JsonNode base = json("{\"refresh_frequency\":30,\"color_scheme\":\"blue\"}");
        ObjectNode merged = Positions.mergeMetadata(base, json("{\"color_scheme\":\"red\",\"extra\":{\"a\":1}}"));
        assertThat(merged.toString()).isEqualTo("{\"refresh_frequency\":30,\"color_scheme\":\"red\",\"extra\":{\"a\":1}}");
        assertThat(base.toString()).isEqualTo("{\"refresh_frequency\":30,\"color_scheme\":\"blue\"}");
        assertThat(Positions.mergeMetadata(null, null)).isEqualTo(Positions.defaultMetadata());
        assertThat(Positions.mergeMetadata(json("[]"), json("[1]"))).isEqualTo(Positions.defaultMetadata());
        assertThat(Positions.mergeMetadata(json("null"), json("{\"refresh_frequency\":5}")).get("refresh_frequency").intValue()).isEqualTo(5);
    }

    @Test
    void listsUniqueChartIdsOfChartItemsOnly() {
        JsonNode p = position("[]", """
                [{"id":"a","type":"chart","chartId":3},{"id":"b","type":"markdown","markdown":"x","chartId":9},
                 {"id":"c","type":"chart","chartId":1},{"id":"d","type":"chart","chartId":3},{"id":"e","type":"chart","chartId":"7"},
                 {"id":"f","type":"chart"}]""");
        assertThat(Positions.chartIds(p)).containsExactly(3L, 1L);
        assertThat(Positions.chartIds(json("{}"))).isEmpty();
        assertThat(Positions.chartIds(null)).isEmpty();
    }

    @Test
    void appendsChartsBelowTheLowestItemWithAFreeId() {
        JsonNode p = position("""
                [{"i":"chart-5","x":0,"y":0,"w":6,"h":3},{"i":"chart-5-2","x":6,"y":2,"w":6,"h":4},{"i":"loose"}]""", """
                [{"id":"chart-5","type":"markdown","markdown":"taken"},{"id":"chart-5-2","type":"markdown","markdown":"taken too"},
                 {"type":"markdown","markdown":"no id"}]""");
        ObjectNode appended = Positions.appendChart(p, 5, "line");
        assertThat(appended.get("items").get(3).toString()).isEqualTo("{\"id\":\"chart-5-3\",\"type\":\"chart\",\"chartId\":5}");
        assertThat(appended.get("layout").get(3).toString())
                .isEqualTo("{\"i\":\"chart-5-3\",\"x\":0,\"y\":6,\"w\":6,\"h\":8,\"minW\":2,\"minH\":2}");
        assertThat(p.get("items")).hasSize(3);

        ObjectNode bigNumber = Positions.appendChart(Positions.emptyPosition(), 2, "big_number");
        assertThat(bigNumber.get("layout").get(0).toString())
                .isEqualTo("{\"i\":\"chart-2\",\"x\":0,\"y\":0,\"w\":3,\"h\":4,\"minW\":2,\"minH\":2}");
        assertThat(Positions.appendChart(bigNumber, 2, "big_number")).isEqualTo(bigNumber);
    }

    @Test
    void removesAChartsItemsAndLayoutEntries() {
        JsonNode p = position("""
                [{"i":"a","x":0,"y":0,"w":1,"h":1},{"i":"b","x":1,"y":0,"w":1,"h":1},{"x":2}]""", """
                [{"id":"a","type":"chart","chartId":4},{"id":"b","type":"chart","chartId":"4"},
                 {"id":"c","type":"markdown","markdown":"x","chartId":4},{"id":"d","type":"chart","chartId":5},{"id":"e","type":"chart"}]""");
        ObjectNode removed = Positions.removeChart(p, 4);
        assertThat(removed.get("items").toString())
                .isEqualTo("[{\"id\":\"b\",\"type\":\"chart\",\"chartId\":\"4\"},{\"id\":\"c\",\"type\":\"markdown\",\"markdown\":\"x\",\"chartId\":4},"
                        + "{\"id\":\"d\",\"type\":\"chart\",\"chartId\":5},{\"id\":\"e\",\"type\":\"chart\"}]");
        assertThat(removed.get("layout").toString()).isEqualTo("[{\"i\":\"b\",\"x\":1,\"y\":0,\"w\":1,\"h\":1},{\"x\":2}]");
        assertThat(Positions.removeChart(p, 99)).isNull();
    }

    @Test
    void removesAChartFromRefreshExceptionsAndFilterScopes() {
        JsonNode metadata = json("""
                {"timed_refresh_immune_slices":[4,"4",5],"native_filter_configuration":[
                  {"id":"f1","scope":{"excluded":[4,6]}},{"id":"f2","scope":{"excluded":"4"}},{"id":"f3","scope":[]},{"id":"f4"}]}""");
        ObjectNode cleaned = Positions.removeChartFromMetadata(metadata, 4);
        assertThat(cleaned.toString()).isEqualTo("""
                {"timed_refresh_immune_slices":["4",5],"native_filter_configuration":[\
                {"id":"f1","scope":{"excluded":[6]}},{"id":"f2","scope":{"excluded":"4"}},{"id":"f3","scope":[]},{"id":"f4"}]}""");
        assertThat(metadata.get("timed_refresh_immune_slices")).hasSize(3);
        assertThat(Positions.removeChartFromMetadata(json("{\"color_scheme\":null}"), 4).toString()).isEqualTo("{\"color_scheme\":null}");
    }
}

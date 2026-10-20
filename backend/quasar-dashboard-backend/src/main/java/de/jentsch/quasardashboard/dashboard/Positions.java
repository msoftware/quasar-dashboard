package de.jentsch.quasardashboard.dashboard;

import de.jentsch.quasardashboard.json.JsonNodes;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.JsonNodeFactory;
import tools.jackson.databind.node.ObjectNode;

/**
 * Structure checks and edits of {@code position_json} ({@code { version, columns, rowHeight, items,
 * layout }}) and {@code json_metadata}, mirroring the mock backend.
 */
public final class Positions {

    /** FR-DB-2 default sizes. */
    public static final int CHART_W = 6;
    public static final int CHART_H = 8;
    public static final int BIG_NUMBER_W = 3;
    public static final int BIG_NUMBER_H = 4;

    private static final JsonNodeFactory NODES = JsonNodeFactory.instance;

    private Positions() {}

    public static ObjectNode emptyPosition() {
        ObjectNode p = NODES.objectNode();
        p.put("version", 1);
        p.put("columns", 12);
        p.put("rowHeight", 50);
        p.putArray("items");
        p.putArray("layout");
        return p;
    }

    public static ObjectNode defaultMetadata() {
        ObjectNode m = NODES.objectNode();
        m.put("refresh_frequency", 0);
        m.putArray("native_filter_configuration");
        m.putNull("color_scheme");
        m.putArray("timed_refresh_immune_slices");
        return m;
    }

    /** Shallow merge of {@code patch} onto {@code base} (new object). */
    public static ObjectNode mergeMetadata(JsonNode base, JsonNode patch) {
        ObjectNode merged = base != null && base.isObject() ? ((ObjectNode) base).deepCopy() : defaultMetadata();
        if (patch != null && patch.isObject()) {
            for (var entry : patch.properties()) merged.set(entry.getKey(), entry.getValue().deepCopy());
        }
        return merged;
    }

    /** {@code true} for a structurally valid grid layout. */
    public static boolean isPosition(JsonNode p) {
        if (p == null || !p.isObject()) return false;
        if (JsonNodes.integer(p, "version").orElse(0) != 1) return false;
        int columns = JsonNodes.integer(p, "columns").orElse(0);
        if (columns != 12 && columns != 24) return false;
        JsonNode rowHeight = JsonNodes.prop(p, "rowHeight");
        if (rowHeight == null || !rowHeight.isNumber()) return false;
        JsonNode items = JsonNodes.prop(p, "items");
        JsonNode layout = JsonNodes.prop(p, "layout");
        if (items == null || !items.isArray() || layout == null || !layout.isArray()) return false;
        for (JsonNode l : JsonNodes.elements(layout)) {
            if (JsonNodes.string(l, "i").isEmpty()) return false;
            for (String key : List.of("x", "y", "w", "h")) {
                int v = JsonNodes.integer(l, key).orElse(-1);
                if (v < 0) return false;
                if ((key.equals("w") || key.equals("h")) && v == 0) return false;
            }
        }
        for (JsonNode item : JsonNodes.elements(items)) {
            if (JsonNodes.string(item, "id").isEmpty()) return false;
            String type = JsonNodes.string(item, "type").orElse("");
            if (type.equals("chart")) {
                JsonNode chartId = JsonNodes.prop(item, "chartId");
                if (chartId == null || !chartId.isNumber()) return false;
            } else if (!type.equals("markdown") || JsonNodes.string(item, "markdown").isEmpty()) {
                return false;
            }
        }
        return true;
    }

    /** {@code true} for a structurally valid {@code native_filter_configuration}. */
    public static boolean isFilterConfiguration(JsonNode filters) {
        if (filters == null || !filters.isArray()) return false;
        for (JsonNode f : JsonNodes.elements(filters)) {
            if (JsonNodes.string(f, "id").isEmpty()
                    || JsonNodes.string(f, "name").isEmpty()
                    || JsonNodes.string(f, "filterType").isEmpty()) {
                return false;
            }
            JsonNode targets = JsonNodes.prop(f, "targets");
            JsonNode scope = JsonNodes.prop(f, "scope");
            if (targets == null || !targets.isArray() || scope == null || !scope.isObject()) return false;
            JsonNode excluded = JsonNodes.prop(scope, "excluded");
            if (excluded == null || !excluded.isArray()) return false;
        }
        return true;
    }

    /** Chart ids of the chart items (item order, unique). */
    public static List<Long> chartIds(JsonNode position) {
        Set<Long> ids = new LinkedHashSet<>();
        for (JsonNode item : JsonNodes.elements(JsonNodes.prop(position, "items"))) {
            if ("chart".equals(JsonNodes.string(item, "type").orElse(null))) {
                JsonNode id = JsonNodes.prop(item, "chartId");
                if (id != null && id.isNumber()) ids.add(id.longValue());
            }
        }
        return new ArrayList<>(ids);
    }

    /**
     * Appends a chart item at the bottom with its default size (no-op if the chart is already part
     * of the dashboard). Returns the new position.
     */
    public static ObjectNode appendChart(JsonNode position, long chartId, String vizType) {
        ObjectNode p = ((ObjectNode) position).deepCopy();
        if (chartIds(p).contains(chartId)) return p;
        ArrayNode items = (ArrayNode) p.get("items");
        ArrayNode layout = (ArrayNode) p.get("layout");
        Set<String> existing = new HashSet<>();
        for (JsonNode item : items.values()) JsonNodes.string(item, "id").ifPresent(existing::add);
        String base = "chart-" + chartId;
        String id = base;
        for (int n = 2; existing.contains(id); n++) id = base + "-" + n;
        int bottom = 0;
        for (JsonNode l : layout.values()) {
            bottom = Math.max(bottom, JsonNodes.integer(l, "y").orElse(0) + JsonNodes.integer(l, "h").orElse(0));
        }
        boolean bigNumber = "big_number".equals(vizType);
        ObjectNode item = items.addObject();
        item.put("id", id);
        item.put("type", "chart");
        item.put("chartId", chartId);
        ObjectNode l = layout.addObject();
        l.put("i", id);
        l.put("x", 0);
        l.put("y", bottom);
        l.put("w", bigNumber ? BIG_NUMBER_W : CHART_W);
        l.put("h", bigNumber ? BIG_NUMBER_H : CHART_H);
        l.put("minW", 2);
        l.put("minH", 2);
        return p;
    }

    /** Removes the chart's items and layout entries; {@code null} if the dashboard does not contain it. */
    public static ObjectNode removeChart(JsonNode position, long chartId) {
        ObjectNode p = ((ObjectNode) position).deepCopy();
        Set<String> removed = new HashSet<>();
        ArrayNode items = NODES.arrayNode();
        for (JsonNode item : JsonNodes.elements(p.get("items"))) {
            JsonNode id = JsonNodes.prop(item, "chartId");
            if ("chart".equals(JsonNodes.string(item, "type").orElse(null)) && id != null && id.isNumber() && id.longValue() == chartId) {
                JsonNodes.string(item, "id").ifPresent(removed::add);
            } else {
                items.add(item);
            }
        }
        if (removed.isEmpty()) return null;
        ArrayNode layout = NODES.arrayNode();
        for (JsonNode l : JsonNodes.elements(p.get("layout"))) {
            if (!removed.contains(JsonNodes.string(l, "i").orElse(""))) layout.add(l);
        }
        p.set("items", items);
        p.set("layout", layout);
        return p;
    }

    /** Removes the chart from {@code timed_refresh_immune_slices} and every filter scope. */
    public static ObjectNode removeChartFromMetadata(JsonNode metadata, long chartId) {
        ObjectNode m = ((ObjectNode) metadata).deepCopy();
        if (m.get("timed_refresh_immune_slices") instanceof ArrayNode immune) {
            m.set("timed_refresh_immune_slices", withoutId(immune, chartId));
        }
        for (JsonNode f : JsonNodes.elements(m.get("native_filter_configuration"))) {
            if (f.get("scope") instanceof ObjectNode scope && scope.get("excluded") instanceof ArrayNode excluded) {
                scope.set("excluded", withoutId(excluded, chartId));
            }
        }
        return m;
    }

    private static ArrayNode withoutId(ArrayNode ids, long chartId) {
        ArrayNode out = NODES.arrayNode();
        for (JsonNode id : ids.values()) {
            if (!(id.isNumber() && id.longValue() == chartId)) out.add(id);
        }
        return out;
    }
}

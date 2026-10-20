package de.jentsch.quasardashboard.query;

import de.jentsch.quasardashboard.error.QueryValidationException;
import de.jentsch.quasardashboard.json.JsonNodes;
import java.util.ArrayList;
import java.util.List;
import tools.jackson.databind.JsonNode;

/**
 * A semantic query ({@code QueryObject} of the contract). Aggregation always happens in the backend;
 * the client never sends SQL.
 *
 * @param metrics {@code null} = raw rows without aggregation
 * @param rowLimit {@code null} = no limit
 */
public record QueryObject(
        List<String> columns,
        List<Metric> metrics,
        List<Filter> filters,
        String granularity,
        String timeRange,
        String timeGrain,
        List<OrderBy> orderby,
        Integer rowLimit,
        int rowOffset,
        int seriesLimit,
        Metric seriesLimitMetric) {

    /** A saved metric (its {@code metric_name}) or a {@code SIMPLE} ad-hoc metric. */
    public sealed interface Metric permits SavedMetric, AdhocMetric {
        /** Name of the result column. */
        String label();
    }

    public record SavedMetric(String name) implements Metric {
        @Override
        public String label() {
            return name;
        }
    }

    /**
     * @param column {@code null} only for {@code COUNT(*)}
     */
    public record AdhocMetric(String expressionType, String aggregate, String column, String label) implements Metric {}

    /**
     * @param val {@code null} if absent; a JSON {@code null} is kept as node
     */
    public record Filter(String col, String op, JsonNode val, boolean isExtra) {}

    /**
     * @param key a column name, a metric label or a {@link Metric}
     */
    public record OrderBy(Object key, boolean ascending) {}

    /**
     * Parses a query object. Structural errors are reported like semantic ones (422), as in the
     * reference engine.
     */
    public static QueryObject parse(JsonNode node) {
        if (node == null || !node.isObject()) throw new QueryValidationException("Query must be an object");
        JsonNode rawColumns = JsonNodes.prop(node, "columns");
        if (rawColumns == null || !rawColumns.isArray()) throw new QueryValidationException("\"columns\" must be an array");
        List<String> columns = new ArrayList<>();
        for (JsonNode c : JsonNodes.elements(rawColumns)) {
            columns.add(JsonNodes.string(c).orElseThrow(() -> new QueryValidationException("Column names must be strings")));
        }

        JsonNode rawMetrics = JsonNodes.prop(node, "metrics");
        List<Metric> metrics;
        if (rawMetrics != null && rawMetrics.isNull()) {
            metrics = null;
        } else if (rawMetrics == null) {
            metrics = List.of();
        } else if (rawMetrics.isArray()) {
            metrics = new ArrayList<>();
            for (JsonNode m : JsonNodes.elements(rawMetrics)) metrics.add(metric(m));
        } else {
            throw new QueryValidationException("\"metrics\" must be an array or null");
        }

        JsonNode rawFilters = JsonNodes.prop(node, "filters");
        List<Filter> filters = new ArrayList<>();
        if (!JsonNodes.isNullish(rawFilters)) {
            if (!rawFilters.isArray()) throw new QueryValidationException("\"filters\" must be an array");
            for (JsonNode f : JsonNodes.elements(rawFilters)) filters.add(filter(f));
        }

        List<OrderBy> orderby = new ArrayList<>();
        JsonNode rawOrder = JsonNodes.prop(node, "orderby");
        if (!JsonNodes.isNullish(rawOrder)) {
            if (!rawOrder.isArray()) throw new QueryValidationException("\"orderby\" must be an array", QueryValidationException.INVALID_ORDERBY);
            for (JsonNode o : JsonNodes.elements(rawOrder)) {
                if (!o.isArray() || o.size() != 2 || !o.get(1).isBoolean()) {
                    throw new QueryValidationException("orderby entries must be [key, ascending]", QueryValidationException.INVALID_ORDERBY);
                }
                JsonNode key = o.get(0);
                orderby.add(new OrderBy(key.isString() ? key.stringValue() : metric(key), o.get(1).booleanValue()));
            }
        }

        JsonNode rawLimit = JsonNodes.prop(node, "row_limit");
        Integer rowLimit = null;
        if (!JsonNodes.isNullish(rawLimit)) {
            rowLimit = JsonNodes.integer(rawLimit)
                    .orElseThrow(() -> new QueryValidationException("row_limit must be between 0 and " + QueryCompiler.MAX_ROW_LIMIT));
        }
        int rowOffset = optionalInt(node, "row_offset", "row_offset must be >= 0");
        int seriesLimit = optionalInt(node, "series_limit", "series_limit must be an integer >= 0");
        if (seriesLimit < 0) throw new QueryValidationException("series_limit must be an integer >= 0");
        JsonNode rawSeriesMetric = JsonNodes.prop(node, "series_limit_metric");
        Metric seriesLimitMetric = JsonNodes.isNullish(rawSeriesMetric) ? null : metric(rawSeriesMetric);

        return new QueryObject(
                columns,
                metrics,
                filters,
                optionalString(node, "granularity"),
                optionalString(node, "time_range"),
                optionalString(node, "time_grain"),
                orderby,
                rowLimit,
                rowOffset,
                seriesLimit,
                seriesLimitMetric);
    }

    static Metric metric(JsonNode m) {
        if (m != null && m.isString()) return new SavedMetric(m.stringValue());
        if (m == null || !m.isObject()) throw new QueryValidationException("Invalid metric", QueryValidationException.INVALID_METRIC);
        JsonNode column = JsonNodes.prop(m, "column");
        String columnName = null;
        if (!JsonNodes.isNullish(column)) {
            columnName = JsonNodes.string(column, "column_name")
                    .orElseThrow(() -> new QueryValidationException("Invalid metric column", QueryValidationException.INVALID_METRIC));
        }
        return new AdhocMetric(
                JsonNodes.string(m, "expressionType").orElse(null),
                JsonNodes.string(m, "aggregate").orElse(null),
                columnName,
                JsonNodes.string(m, "label").orElse(null));
    }

    private static Filter filter(JsonNode f) {
        String col = JsonNodes.string(f, "col").orElse(null);
        String op = JsonNodes.string(f, "op").orElse(null);
        if (col == null || op == null) throw new QueryValidationException("Invalid filter: \"col\" and \"op\" are required");
        return new Filter(col, op, JsonNodes.prop(f, "val"), JsonNodes.bool(JsonNodes.prop(f, "isExtra")).orElse(false));
    }

    private static String optionalString(JsonNode node, String name) {
        JsonNode value = JsonNodes.prop(node, name);
        if (JsonNodes.isNullish(value)) return null;
        return JsonNodes.string(value).orElseThrow(() -> new QueryValidationException("\"" + name + "\" must be a string"));
    }

    private static int optionalInt(JsonNode node, String name, String error) {
        JsonNode value = JsonNodes.prop(node, name);
        if (JsonNodes.isNullish(value)) return 0;
        return JsonNodes.integer(value).orElseThrow(() -> new QueryValidationException(error));
    }
}

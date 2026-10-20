package de.jentsch.quasardashboard.list;

import de.jentsch.quasardashboard.error.ApiException;
import de.jentsch.quasardashboard.json.JsonNodes;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * List query, sent as URL encoded JSON in the {@code q} parameter (Superset {@code get_list_schema},
 * JSON instead of Rison).
 *
 * @param orderColumn {@code null} = default order of the resource
 * @param orderDirection {@code asc}, {@code desc} or {@code null}
 */
public record ListQuery(List<Filter> filters, String orderColumn, String orderDirection, int page, int pageSize) {

    public static final int DEFAULT_PAGE_SIZE = 25;
    public static final int MAX_PAGE_SIZE = 100;
    private static final Set<String> OPERATORS = Set.of("eq", "neq", "ct", "sw", "gt", "lt", "in");

    public ListQuery {
        filters = List.copyOf(filters);
    }

    /** {@code { col, opr, value }} */
    public record Filter(String col, String opr, JsonNode value) {}

    public static ListQuery empty() {
        return new ListQuery(List.of(), null, null, 0, DEFAULT_PAGE_SIZE);
    }

    /**
     * Parses and validates {@code q}.
     *
     * @throws ApiException 400 for invalid JSON or values
     */
    public static ListQuery parse(String q, JsonMapper mapper) {
        if (q == null || q.isEmpty()) return empty();
        JsonNode node;
        try {
            node = mapper.readTree(q);
        } catch (JacksonException e) {
            throw ApiException.badRequest("Invalid \"q\" parameter: not valid JSON");
        }
        if (node == null || !node.isObject()) throw ApiException.badRequest("Invalid \"q\" parameter");

        int page = parseInt(node, "page", 0, 0, Integer.MAX_VALUE, "Must be an integer >= 0");
        int pageSize = parseInt(node, "page_size", DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE,
                "Must be between 1 and " + MAX_PAGE_SIZE);

        String direction = null;
        if (!JsonNodes.isNullish(JsonNodes.prop(node, "order_direction"))) {
            direction = JsonNodes.string(node, "order_direction").orElse("");
            if (!direction.equals("asc") && !direction.equals("desc")) {
                throw ApiException.badRequest("order_direction", "Must be \"asc\" or \"desc\"");
            }
        }
        String column = null;
        if (!JsonNodes.isNullish(JsonNodes.prop(node, "order_column"))) {
            column = JsonNodes.string(node, "order_column")
                    .orElseThrow(() -> ApiException.badRequest("order_column", "Must be a string"));
        }

        List<Filter> filters = new ArrayList<>();
        JsonNode rawFilters = JsonNodes.prop(node, "filters");
        if (rawFilters != null && !rawFilters.isNull()) {
            if (!rawFilters.isArray()) throw ApiException.badRequest("filters", "Invalid filter");
            for (JsonNode f : JsonNodes.elements(rawFilters)) {
                String col = JsonNodes.string(f, "col").orElse(null);
                String opr = JsonNodes.string(f, "opr").orElse(null);
                if (col == null || opr == null || !OPERATORS.contains(opr)) {
                    throw ApiException.badRequest("filters", "Invalid filter");
                }
                filters.add(new Filter(col, opr, JsonNodes.prop(f, "value")));
            }
        }
        return new ListQuery(filters, column, direction, page, pageSize);
    }

    private static int parseInt(JsonNode node, String name, int fallback, int min, int max, String error) {
        JsonNode value = JsonNodes.prop(node, name);
        if (JsonNodes.isNullish(value)) return fallback;
        int parsed = JsonNodes.integer(value).orElseThrow(() -> ApiException.badRequest(name, error));
        if (parsed < min || parsed > max) throw ApiException.badRequest(name, error);
        return parsed;
    }
}

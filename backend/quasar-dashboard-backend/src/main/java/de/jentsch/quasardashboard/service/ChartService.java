package de.jentsch.quasardashboard.service;

import de.jentsch.quasardashboard.error.ApiException;
import de.jentsch.quasardashboard.json.JsonNodes;
import de.jentsch.quasardashboard.list.ListQuery;
import de.jentsch.quasardashboard.metadata.ChartRepository;
import de.jentsch.quasardashboard.metadata.ChartRepository.ChartData;
import de.jentsch.quasardashboard.metadata.DatasetRepository;
import de.jentsch.quasardashboard.metadata.MetadataStore;
import de.jentsch.quasardashboard.model.Models.Chart;
import java.time.Clock;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** Saved charts: validation, CRUD and linking to dashboards. */
public class ChartService {

    /**
     * Viz types are not restricted to the built-in ones: hosts register their own plugins, so any
     * identifier-like name is accepted.
     */
    private static final Pattern VIZ_TYPE = Pattern.compile("^[a-z][a-z0-9_]{0,63}$");

    private final ChartRepository charts;
    private final DatasetRepository datasets;
    private final DashboardService dashboards;
    private final TransactionTemplate tx;
    private final Clock clock;

    public ChartService(ChartRepository charts, DatasetRepository datasets, DashboardService dashboards, TransactionTemplate tx,
            Clock clock) {
        this.charts = charts;
        this.datasets = datasets;
        this.dashboards = dashboards;
        this.tx = tx;
        this.clock = clock;
    }

    public MetadataStore.PageResult<Chart> list(ListQuery query) {
        return charts.list(query);
    }

    public Chart get(long id) {
        return charts.find(id).orElseThrow(() -> ApiException.notFound("Chart"));
    }

    public Chart create(JsonNode body) {
        validate(body, false, null);
        String vizType = JsonNodes.string(body, "viz_type").orElseThrow();
        return tx.execute(status -> {
            long id = charts.insert(null, new ChartData(
                    JsonNodes.string(body, "slice_name").orElseThrow().trim(),
                    JsonNodes.string(body, "description").orElse(null),
                    vizType,
                    JsonNodes.prop(body, "datasource_id").longValue(),
                    withVizType(JsonNodes.prop(body, "params"), vizType),
                    nullable(JsonNodes.prop(body, "query_context")),
                    null,
                    clock.instant()));
            linkDashboards(id, JsonNodes.prop(body, "dashboards"));
            return get(id);
        });
    }

    public Chart update(long id, JsonNode body) {
        Chart existing = get(id);
        Long expectedVersion = Versions.expected(body);
        Versions.check(expectedVersion, existing.version(), "Chart");
        validate(body, true, existing);
        String vizType = JsonNodes.string(body, "viz_type").orElse(existing.vizType());
        return tx.execute(status -> {
            boolean written = charts.update(id, new ChartData(
                    JsonNodes.has(body, "slice_name") ? JsonNodes.string(body, "slice_name").orElseThrow().trim() : existing.sliceName(),
                    JsonNodes.has(body, "description") ? JsonNodes.string(body, "description").orElse(null) : existing.description(),
                    vizType,
                    JsonNodes.has(body, "datasource_id") ? JsonNodes.prop(body, "datasource_id").longValue() : existing.datasourceId(),
                    withVizType(JsonNodes.has(body, "params") ? JsonNodes.prop(body, "params") : existing.params(), vizType),
                    JsonNodes.has(body, "query_context") ? nullable(JsonNodes.prop(body, "query_context")) : existing.queryContext(),
                    existing.cacheTimeout(),
                    clock.instant()), expectedVersion);
            // changed between the check above and this write (concurrent request)
            if (!written) throw Versions.stale("Chart");
            linkDashboards(id, JsonNodes.prop(body, "dashboards"));
            return get(id);
        });
    }

    /** Deletes the chart and removes it from all dashboards (items, layout, refresh exceptions, filter scopes). */
    public void delete(long id) {
        if (!charts.exists(id)) throw ApiException.notFound("Chart");
        tx.executeWithoutResult(status -> {
            dashboards.removeChart(id);
            charts.delete(id);
        });
    }

    /** {@code dashboards} is additive: the chart is appended at the bottom of every new dashboard. */
    private void linkDashboards(long chartId, JsonNode ids) {
        if (ids == null || !ids.isArray()) return;
        Chart chart = get(chartId);
        for (JsonNode id : JsonNodes.elements(ids)) dashboards.appendChart(id.longValue(), chart);
    }

    private static ObjectNode withVizType(JsonNode params, String vizType) {
        ObjectNode copy = ((ObjectNode) params).deepCopy();
        copy.put("viz_type", vizType);
        return copy;
    }

    private static JsonNode nullable(JsonNode node) {
        return node == null || node.isNull() ? null : node;
    }

    /** @param existing the stored chart for a partial update, {@code null} when creating */
    private void validate(JsonNode body, boolean partial, Chart existing) {
        if (body == null || !body.isObject()) throw ApiException.badRequest("Request body must be a JSON object");
        Map<String, List<String>> errors = new LinkedHashMap<>();
        if (!partial || JsonNodes.has(body, "slice_name")) {
            String name = JsonNodes.string(body, "slice_name").orElse(null);
            if (name == null || name.trim().isEmpty() || name.length() > 250) {
                errors.put("slice_name", List.of("Length must be between 1 and 250."));
            }
        }
        if (!partial || JsonNodes.has(body, "viz_type")) {
            String vizType = JsonNodes.string(body, "viz_type").orElse(null);
            if (vizType == null || !VIZ_TYPE.matcher(vizType).matches()) errors.put("viz_type", List.of("Must match ^[a-z][a-z0-9_]{0,63}$."));
        }
        if (!partial || JsonNodes.has(body, "datasource_id")) {
            var id = JsonNodes.longValue(JsonNodes.prop(body, "datasource_id"));
            if (id.isEmpty() || !datasets.exists(id.get())) errors.put("datasource_id", List.of("Dataset does not exist."));
        }
        if ((!partial || JsonNodes.has(body, "datasource_type")) && !"table".equals(JsonNodes.string(body, "datasource_type").orElse(null))) {
            errors.put("datasource_type", List.of("Must be \"table\"."));
        }
        if (!partial || JsonNodes.has(body, "params")) {
            JsonNode params = JsonNodes.prop(body, "params");
            if (params == null || !params.isObject()) errors.put("params", List.of("Must be an object."));
        }
        JsonNode queryContext = JsonNodes.prop(body, "query_context");
        if (queryContext != null && !queryContext.isNull() && !queryContext.isObject()) {
            errors.put("query_context", List.of("Must be an object."));
        } else if (queryContext != null && queryContext.isObject()) {
            // the saved data endpoint runs the context: it must query the chart's own dataset
            JsonNode contextDataset = JsonNodes.prop(JsonNodes.prop(queryContext, "datasource"), "id");
            var datasetId = JsonNodes.has(body, "datasource_id")
                    ? JsonNodes.longValue(JsonNodes.prop(body, "datasource_id"))
                    : java.util.Optional.ofNullable(existing).map(Chart::datasourceId);
            if (contextDataset != null && datasetId.isPresent() && !JsonNodes.longValue(contextDataset).equals(datasetId)) {
                errors.put("query_context", List.of("datasource.id must equal datasource_id."));
            }
        }
        JsonNode ids = JsonNodes.prop(body, "dashboards");
        if (ids != null) {
            boolean valid = ids.isArray();
            for (JsonNode id : JsonNodes.elements(ids)) {
                var value = JsonNodes.longValue(id);
                if (value.isEmpty() || !dashboards.exists(value.get())) valid = false;
            }
            if (!valid) errors.put("dashboards", List.of("Dashboard does not exist."));
        }
        JsonNode description = JsonNodes.prop(body, "description");
        if (description != null && !description.isNull() && !description.isString()) {
            errors.put("description", List.of("Must be a string."));
        }
        if (!errors.isEmpty()) throw ApiException.badRequest(errors);
    }
}

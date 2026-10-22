package de.jentsch.quasardashboard.service;

import de.jentsch.quasardashboard.dashboard.Positions;
import de.jentsch.quasardashboard.error.ApiException;
import de.jentsch.quasardashboard.json.JsonNodes;
import de.jentsch.quasardashboard.list.ListQuery;
import de.jentsch.quasardashboard.metadata.ChartRepository;
import de.jentsch.quasardashboard.metadata.DashboardRepository;
import de.jentsch.quasardashboard.metadata.DashboardRepository.DashboardData;
import de.jentsch.quasardashboard.metadata.MetadataStore;
import de.jentsch.quasardashboard.model.Models.Chart;
import de.jentsch.quasardashboard.model.Models.Dashboard;
import java.time.Clock;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;
import java.util.regex.Pattern;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** Dashboards: validation, CRUD, native filters and chart items. */
public class DashboardService {

    private static final Pattern SLUG = Pattern.compile("^[a-z0-9-]{1,255}$");

    private final DashboardRepository dashboards;
    private final ChartRepository charts;
    private final TransactionTemplate tx;
    private final Clock clock;

    public DashboardService(DashboardRepository dashboards, ChartRepository charts, TransactionTemplate tx, Clock clock) {
        this.dashboards = dashboards;
        this.charts = charts;
        this.tx = tx;
        this.clock = clock;
    }

    public MetadataStore.PageResult<Dashboard> list(ListQuery query) {
        return dashboards.list(query);
    }

    /** By numeric id or by slug. */
    public Dashboard get(String idOrSlug) {
        long id = parseId(idOrSlug);
        return (id > 0 ? dashboards.find(id) : dashboards.findBySlug(idOrSlug))
                .orElseThrow(() -> ApiException.notFound("Dashboard"));
    }

    public Dashboard get(long id) {
        return dashboards.find(id).orElseThrow(() -> ApiException.notFound("Dashboard"));
    }

    /** The charts of the dashboard in item order. */
    public List<Chart> charts(String idOrSlug) {
        return charts.findAll(get(idOrSlug).charts());
    }

    public Dashboard create(JsonNode body) {
        validate(body, false, null);
        return writing(body, null, () -> tx.execute(status -> {
            JsonNode position = JsonNodes.prop(body, "position_json");
            long id = dashboards.insert(null, new DashboardData(
                    JsonNodes.string(body, "dashboard_title").orElseThrow().trim(),
                    JsonNodes.string(body, "slug").orElse(null),
                    JsonNodes.string(body, "description").orElse(null),
                    JsonNodes.bool(JsonNodes.prop(body, "published")).orElse(false),
                    JsonNodes.string(body, "css").orElse(null),
                    position == null ? Positions.emptyPosition() : position,
                    Positions.mergeMetadata(Positions.defaultMetadata(), JsonNodes.prop(body, "json_metadata")),
                    clock.instant()));
            return get(id);
        }));
    }

    public Dashboard update(long id, JsonNode body) {
        Dashboard existing = get(id);
        Long expectedVersion = Versions.expected(body);
        Versions.check(expectedVersion, existing.version(), "Dashboard");
        validate(body, true, id);
        return writing(body, id, () -> tx.execute(status -> {
            boolean written = dashboards.update(id, new DashboardData(
                    JsonNodes.has(body, "dashboard_title")
                            ? JsonNodes.string(body, "dashboard_title").orElseThrow().trim()
                            : existing.dashboardTitle(),
                    JsonNodes.has(body, "slug") ? JsonNodes.string(body, "slug").orElse(null) : existing.slug(),
                    JsonNodes.has(body, "description") ? JsonNodes.string(body, "description").orElse(null) : existing.description(),
                    JsonNodes.has(body, "published") ? JsonNodes.bool(JsonNodes.prop(body, "published")).orElseThrow() : existing.published(),
                    JsonNodes.has(body, "css") ? JsonNodes.string(body, "css").orElse(null) : existing.css(),
                    JsonNodes.has(body, "position_json") ? JsonNodes.prop(body, "position_json") : existing.positionJson(),
                    Positions.mergeMetadata(existing.jsonMetadata(), JsonNodes.prop(body, "json_metadata")),
                    clock.instant()), expectedVersion);
            // changed between the check above and this write (concurrent request)
            if (!written) throw Versions.stale("Dashboard");
            return get(id);
        }));
    }

    /**
     * Runs a write that may set the body's slug. The slug check in {@link #validate} runs before
     * the transaction, so a concurrent request can take the slug in between; the unique constraint
     * then rejects the write and the conflict is reported like the validation does (409).
     */
    private Dashboard writing(JsonNode body, Long selfId, Supplier<Dashboard> write) {
        try {
            return write.get();
        } catch (DuplicateKeyException e) {
            String slug = JsonNodes.string(body, "slug").orElse(null);
            if (slug != null && !slug.isEmpty() && dashboards.slugTaken(slug, selfId)) {
                throw ApiException.conflict("slug", "Slug already exists.");
            }
            throw e;
        }
    }

    /** {@code PUT /dashboard/{id}/filters}: replaces only {@code native_filter_configuration}. */
    public Dashboard updateFilters(long id, JsonNode body) {
        Dashboard existing = get(id);
        Long expectedVersion = Versions.expected(body);
        Versions.check(expectedVersion, existing.version(), "Dashboard");
        JsonNode filters = JsonNodes.prop(body, "native_filter_configuration");
        if (!Positions.isFilterConfiguration(filters)) {
            throw ApiException.badRequest("native_filter_configuration", "Invalid filter configuration.");
        }
        ObjectNode metadata = Positions.mergeMetadata(existing.jsonMetadata(), null);
        metadata.set("native_filter_configuration", filters.deepCopy());
        return tx.execute(status -> {
            boolean written = dashboards.update(id, new DashboardData(existing.dashboardTitle(), existing.slug(), existing.description(),
                    existing.published(), existing.css(), existing.positionJson(), metadata, clock.instant()), expectedVersion);
            if (!written) throw Versions.stale("Dashboard");
            return get(id);
        });
    }

    public void delete(long id) {
        if (!tx.execute(status -> dashboards.delete(id))) throw ApiException.notFound("Dashboard");
    }

    /** Appends a chart at the bottom of the dashboard (no-op if it is already part of it). Inside a transaction. */
    void appendChart(long dashboardId, Chart chart) {
        Dashboard d = dashboards.find(dashboardId).orElse(null);
        if (d == null || d.charts().contains(chart.id())) return;
        JsonNode position = Positions.appendChart(d.positionJson(), chart.id(), chart.vizType());
        dashboards.update(dashboardId, new DashboardData(d.dashboardTitle(), d.slug(), d.description(), d.published(), d.css(), position,
                d.jsonMetadata(), clock.instant()));
    }

    /** Removes every reference to a chart from all dashboards. Inside a transaction. */
    void removeChart(long chartId) {
        for (Dashboard d : dashboards.findContainingChart(chartId)) {
            ObjectNode position = Positions.removeChart(d.positionJson(), chartId);
            ObjectNode metadata = Positions.removeChartFromMetadata(d.jsonMetadata(), chartId);
            dashboards.update(d.id(), new DashboardData(d.dashboardTitle(), d.slug(), d.description(), d.published(), d.css(),
                    position == null ? d.positionJson() : position, metadata, clock.instant()));
        }
    }

    boolean exists(long id) {
        return dashboards.find(id).isPresent();
    }

    private void validate(JsonNode body, boolean partial, Long selfId) {
        if (body == null || !body.isObject()) throw ApiException.badRequest("Request body must be a JSON object");
        Map<String, List<String>> errors = new LinkedHashMap<>();
        if (!partial || JsonNodes.has(body, "dashboard_title")) {
            String title = JsonNodes.string(body, "dashboard_title").orElse(null);
            if (title == null || title.trim().isEmpty() || title.length() > 500) {
                errors.put("dashboard_title", List.of("Length must be between 1 and 500."));
            }
        }
        JsonNode slug = JsonNodes.prop(body, "slug");
        if (slug != null && !slug.isNull() && (!slug.isString() || !SLUG.matcher(slug.stringValue()).matches())) {
            errors.put("slug", List.of("Must match ^[a-z0-9-]{1,255}$."));
        }
        for (String field : List.of("description", "css")) {
            JsonNode value = JsonNodes.prop(body, field);
            if (value != null && !value.isNull() && !value.isString()) errors.put(field, List.of("Must be a string."));
        }
        if (JsonNodes.has(body, "published") && !JsonNodes.prop(body, "published").isBoolean()) {
            errors.put("published", List.of("Must be a boolean."));
        }
        if (JsonNodes.has(body, "position_json") && !Positions.isPosition(JsonNodes.prop(body, "position_json"))) {
            errors.put("position_json", List.of("Invalid layout."));
        }
        if (JsonNodes.has(body, "json_metadata")) {
            JsonNode m = JsonNodes.prop(body, "json_metadata");
            if (!m.isObject()) {
                errors.put("json_metadata", List.of("Must be an object."));
            } else if (JsonNodes.has(m, "native_filter_configuration")
                    && !Positions.isFilterConfiguration(JsonNodes.prop(m, "native_filter_configuration"))) {
                errors.put("json_metadata", List.of("Invalid native_filter_configuration."));
            } else if (JsonNodes.has(m, "refresh_frequency")
                    && JsonNodes.integer(JsonNodes.prop(m, "refresh_frequency")).filter(f -> f >= 0).isEmpty()) {
                errors.put("json_metadata", List.of("refresh_frequency must be an integer >= 0."));
            }
        }
        if (!errors.isEmpty()) throw ApiException.badRequest(errors);
        String newSlug = slug != null && slug.isString() ? slug.stringValue() : null;
        if (newSlug != null && !newSlug.isEmpty() && dashboards.slugTaken(newSlug, selfId)) {
            throw ApiException.conflict("slug", "Slug already exists.");
        }
    }

    /** Positive integer id, or {@code -1} for a slug. */
    static long parseId(String raw) {
        try {
            long id = Long.parseLong(raw);
            return id > 0 ? id : -1;
        } catch (NumberFormatException e) {
            return -1;
        }
    }
}

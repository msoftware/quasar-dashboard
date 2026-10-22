package de.jentsch.quasardashboard.metadata;

import static de.jentsch.quasardashboard.list.ListSpec.number;
import static de.jentsch.quasardashboard.list.ListSpec.string;
import static de.jentsch.quasardashboard.list.ListSpec.timestamp;

import de.jentsch.quasardashboard.list.ListQuery;
import de.jentsch.quasardashboard.list.ListSpec;
import de.jentsch.quasardashboard.model.Models.Chart;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.RowMapper;
import tools.jackson.databind.JsonNode;

/** Saved charts. {@code dashboards} is derived from the dashboard ↔ chart links. */
public class ChartRepository {

    static final ListSpec LIST = new ListSpec(
            "qd_chart c",
            "c.id",
            Map.of(
                    "slice_name", string("c.slice_name"),
                    "viz_type", string("c.viz_type"),
                    "datasource_id", number("c.datasource_id"),
                    "id", number("c.id")),
            Map.of(
                    "slice_name", string("c.slice_name"),
                    "viz_type", string("c.viz_type"),
                    "datasource_id", number("c.datasource_id"),
                    "changed_on", timestamp("c.changed_on"),
                    "id", number("c.id")),
            "changed_on",
            "desc");

    private static final String SELECT =
            "c.id, c.slice_name, c.description, c.viz_type, c.datasource_id, c.params, c.query_context, c.cache_timeout, c.changed_on, "
                    + "c.version";

    /** Writable fields of a chart. */
    public record ChartData(
            String sliceName,
            String description,
            String vizType,
            long datasourceId,
            JsonNode params,
            JsonNode queryContext,
            Integer cacheTimeout,
            Instant changedOn) {}

    private final MetadataStore store;

    public ChartRepository(MetadataStore store) {
        this.store = store;
    }

    private RowMapper<Chart> row() {
        return (rs, i) -> new Chart(
                rs.getLong("id"),
                rs.getString("slice_name"),
                rs.getString("description"),
                rs.getString("viz_type"),
                rs.getLong("datasource_id"),
                "table",
                store.readJson(rs.getString("params")),
                store.readJson(rs.getString("query_context")),
                (Integer) rs.getObject("cache_timeout"),
                Timestamps.iso(rs.getObject("changed_on", LocalDateTime.class)),
                rs.getLong("version"),
                List.of());
    }

    public MetadataStore.PageResult<Chart> list(ListQuery query) {
        var page = store.page(LIST, query, SELECT, row());
        return new MetadataStore.PageResult<>(page.count(), withDashboards(page.items()));
    }

    public Optional<Chart> find(long id) {
        return store.jdbc().sql("SELECT " + SELECT + " FROM qd_chart c WHERE c.id = ?")
                .param(id)
                .query(row())
                .optional()
                .map(c -> withDashboards(List.of(c)).getFirst());
    }

    /** Charts by id, in the given order; missing ids are skipped. */
    public List<Chart> findAll(List<Long> ids) {
        if (ids.isEmpty()) return List.of();
        String placeholders = String.join(", ", java.util.Collections.nCopies(ids.size(), "?"));
        Map<Long, Chart> byId = new HashMap<>();
        store.jdbc().sql("SELECT " + SELECT + " FROM qd_chart c WHERE c.id IN (" + placeholders + ")")
                .params(new ArrayList<Object>(ids))
                .query(row())
                .list()
                .forEach(c -> byId.put(c.id(), c));
        return withDashboards(ids.stream().map(byId::get).filter(java.util.Objects::nonNull).toList());
    }

    public boolean exists(long id) {
        return store.jdbc().sql("SELECT COUNT(*) FROM qd_chart WHERE id = ?").param(id).query(Long.class).single() > 0;
    }

    public long insert(Long id, ChartData c) {
        return store.insert(
                "qd_chart",
                id,
                List.of("slice_name", "description", "viz_type", "datasource_id", "params", "query_context", "cache_timeout", "changed_on"),
                Arrays.asList(c.sliceName(), c.description(), c.vizType(), c.datasourceId(), store.writeJson(c.params()),
                        store.writeJson(c.queryContext()), c.cacheTimeout(), Timestamps.toDb(c.changedOn())));
    }

    public void update(long id, ChartData c) {
        update(id, c, null);
    }

    /**
     * Writes the chart and increases its {@code version}.
     *
     * @param expectedVersion optimistic locking: only if the stored version is this one; {@code null} = always
     * @return {@code false} if the chart was not written (other version or no chart)
     */
    public boolean update(long id, ChartData c, Long expectedVersion) {
        List<Object> params = new ArrayList<>(Arrays.asList(c.sliceName(), c.description(), c.vizType(), c.datasourceId(),
                store.writeJson(c.params()), store.writeJson(c.queryContext()), c.cacheTimeout(), Timestamps.toDb(c.changedOn()), id));
        if (expectedVersion != null) params.add(expectedVersion);
        return store.jdbc().sql("UPDATE qd_chart SET slice_name = ?, description = ?, viz_type = ?, datasource_id = ?, params = ?, "
                        + "query_context = ?, cache_timeout = ?, changed_on = ?, version = version + 1 WHERE id = ?"
                        + (expectedVersion != null ? " AND version = ?" : ""))
                .params(params)
                .update() > 0;
    }

    public void delete(long id) {
        store.jdbc().sql("DELETE FROM qd_dashboard_chart WHERE chart_id = ?").param(id).update();
        store.jdbc().sql("DELETE FROM qd_chart WHERE id = ?").param(id).update();
    }

    private List<Chart> withDashboards(List<Chart> charts) {
        if (charts.isEmpty()) return charts;
        Map<Long, List<Long>> links = dashboardIds(charts.stream().map(Chart::id).toList());
        return charts.stream()
                .map(c -> new Chart(c.id(), c.sliceName(), c.description(), c.vizType(), c.datasourceId(), c.datasourceType(),
                        c.params(), c.queryContext(), c.cacheTimeout(), c.changedOn(), c.version(), links.getOrDefault(c.id(), List.of())))
                .toList();
    }

    /** Dashboard ids (ascending) per chart id. */
    public Map<Long, List<Long>> dashboardIds(Collection<Long> chartIds) {
        Map<Long, List<Long>> out = new HashMap<>();
        if (chartIds.isEmpty()) return out;
        String placeholders = String.join(", ", java.util.Collections.nCopies(chartIds.size(), "?"));
        store.jdbc().sql("SELECT chart_id, dashboard_id FROM qd_dashboard_chart WHERE chart_id IN (" + placeholders
                        + ") ORDER BY dashboard_id")
                .params(new ArrayList<Object>(chartIds))
                .query((rs, i) -> Map.entry(rs.getLong("chart_id"), rs.getLong("dashboard_id")))
                .list()
                .forEach(e -> out.computeIfAbsent(e.getKey(), k -> new ArrayList<>()).add(e.getValue()));
        return out;
    }
}

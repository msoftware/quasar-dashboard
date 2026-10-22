package de.jentsch.quasardashboard.metadata;

import static de.jentsch.quasardashboard.list.ListSpec.bool;
import static de.jentsch.quasardashboard.list.ListSpec.number;
import static de.jentsch.quasardashboard.list.ListSpec.string;
import static de.jentsch.quasardashboard.list.ListSpec.timestamp;

import de.jentsch.quasardashboard.dashboard.Positions;
import de.jentsch.quasardashboard.list.ListQuery;
import de.jentsch.quasardashboard.list.ListSpec;
import de.jentsch.quasardashboard.model.Models.Dashboard;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.RowMapper;
import tools.jackson.databind.JsonNode;

/**
 * Dashboards. {@code charts} is derived from the chart items of {@code position_json}; the table
 * {@code qd_dashboard_chart} mirrors these links for the reverse lookup.
 */
public class DashboardRepository {

    static final ListSpec LIST = new ListSpec(
            "qd_dashboard d",
            "d.id",
            Map.of(
                    "dashboard_title", string("d.dashboard_title"),
                    "published", bool("d.published"),
                    "slug", string("d.slug"),
                    "id", number("d.id")),
            Map.of(
                    "dashboard_title", string("d.dashboard_title"),
                    "changed_on", timestamp("d.changed_on"),
                    "published", bool("d.published"),
                    "id", number("d.id")),
            "changed_on",
            "desc");

    private static final String SELECT =
            "d.id, d.dashboard_title, d.slug, d.description, d.published, d.css, d.position_json, d.json_metadata, d.changed_on, "
                    + "d.version";

    /** Writable fields of a dashboard. */
    public record DashboardData(
            String dashboardTitle,
            String slug,
            String description,
            boolean published,
            String css,
            JsonNode positionJson,
            JsonNode jsonMetadata,
            Instant changedOn) {}

    private final MetadataStore store;

    public DashboardRepository(MetadataStore store) {
        this.store = store;
    }

    private RowMapper<Dashboard> row() {
        return (rs, i) -> {
            JsonNode position = store.readJson(rs.getString("position_json"));
            return new Dashboard(
                    rs.getLong("id"),
                    rs.getString("dashboard_title"),
                    rs.getString("slug"),
                    rs.getString("description"),
                    rs.getBoolean("published"),
                    rs.getString("css"),
                    position,
                    store.readJson(rs.getString("json_metadata")),
                    Positions.chartIds(position),
                    Timestamps.iso(rs.getObject("changed_on", LocalDateTime.class)),
                    rs.getLong("version"));
        };
    }

    public MetadataStore.PageResult<Dashboard> list(ListQuery query) {
        return store.page(LIST, query, SELECT, row());
    }

    public Optional<Dashboard> find(long id) {
        return store.jdbc().sql("SELECT " + SELECT + " FROM qd_dashboard d WHERE d.id = ?").param(id).query(row()).optional();
    }

    public Optional<Dashboard> findBySlug(String slug) {
        return store.jdbc().sql("SELECT " + SELECT + " FROM qd_dashboard d WHERE d.slug = ?").param(slug).query(row()).optional();
    }

    /** Dashboards that contain the chart. */
    public List<Dashboard> findContainingChart(long chartId) {
        return store.jdbc()
                .sql("SELECT " + SELECT + " FROM qd_dashboard d WHERE d.id IN "
                        + "(SELECT dashboard_id FROM qd_dashboard_chart WHERE chart_id = ?) ORDER BY d.id")
                .param(chartId)
                .query(row())
                .list();
    }

    /** {@code true} if another dashboard uses the slug. */
    public boolean slugTaken(String slug, Long exceptId) {
        return store.jdbc().sql("SELECT COUNT(*) FROM qd_dashboard WHERE slug = ? AND id <> ?")
                .params(slug, exceptId == null ? -1L : exceptId)
                .query(Long.class)
                .single() > 0;
    }

    public long insert(Long id, DashboardData d) {
        long newId = store.insert(
                "qd_dashboard",
                id,
                List.of("dashboard_title", "slug", "description", "published", "css", "position_json", "json_metadata", "changed_on"),
                Arrays.asList(d.dashboardTitle(), d.slug(), d.description(), d.published(), d.css(), store.writeJson(d.positionJson()),
                        store.writeJson(d.jsonMetadata()), Timestamps.toDb(d.changedOn())));
        replaceLinks(newId, d.positionJson());
        return newId;
    }

    public void update(long id, DashboardData d) {
        update(id, d, null);
    }

    /**
     * Writes the dashboard and increases its {@code version}.
     *
     * @param expectedVersion optimistic locking: only if the stored version is this one; {@code null} = always
     * @return {@code false} if the dashboard was not written (other version or no dashboard)
     */
    public boolean update(long id, DashboardData d, Long expectedVersion) {
        List<Object> params = new ArrayList<>(Arrays.asList(d.dashboardTitle(), d.slug(), d.description(), d.published(), d.css(),
                store.writeJson(d.positionJson()), store.writeJson(d.jsonMetadata()), Timestamps.toDb(d.changedOn()), id));
        if (expectedVersion != null) params.add(expectedVersion);
        boolean written = store.jdbc().sql("UPDATE qd_dashboard SET dashboard_title = ?, slug = ?, description = ?, published = ?, css = ?, "
                        + "position_json = ?, json_metadata = ?, changed_on = ?, version = version + 1 WHERE id = ?"
                        + (expectedVersion != null ? " AND version = ?" : ""))
                .params(params)
                .update() > 0;
        if (written) replaceLinks(id, d.positionJson());
        return written;
    }

    public boolean delete(long id) {
        store.jdbc().sql("DELETE FROM qd_dashboard_chart WHERE dashboard_id = ?").param(id).update();
        return store.jdbc().sql("DELETE FROM qd_dashboard WHERE id = ?").param(id).update() > 0;
    }

    private void replaceLinks(long dashboardId, JsonNode position) {
        store.jdbc().sql("DELETE FROM qd_dashboard_chart WHERE dashboard_id = ?").param(dashboardId).update();
        for (Long chartId : Positions.chartIds(position)) {
            store.jdbc().sql("INSERT INTO qd_dashboard_chart (dashboard_id, chart_id) VALUES (?, ?)")
                    .params(dashboardId, chartId)
                    .update();
        }
    }
}

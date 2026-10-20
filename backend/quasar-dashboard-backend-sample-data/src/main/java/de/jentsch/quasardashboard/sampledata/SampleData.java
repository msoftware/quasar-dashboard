package de.jentsch.quasardashboard.sampledata;

import de.jentsch.quasardashboard.json.JsonNodes;
import de.jentsch.quasardashboard.metadata.ChartRepository;
import de.jentsch.quasardashboard.metadata.DashboardRepository;
import de.jentsch.quasardashboard.metadata.DatabaseRepository;
import de.jentsch.quasardashboard.metadata.DatasetRepository;
import de.jentsch.quasardashboard.metadata.DatasetRepository.ColumnDefinition;
import de.jentsch.quasardashboard.metadata.DatasetRepository.DatasetDefinition;
import de.jentsch.quasardashboard.metadata.DatasetRepository.MetricDefinition;
import de.jentsch.quasardashboard.metadata.MetadataStore;
import de.jentsch.quasardashboard.sql.SqlDialect;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.zip.GZIPInputStream;
import javax.sql.DataSource;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;

/**
 * The sample data of the mock backend (datasets {@code sales}, {@code web_traffic},
 * {@code employees}, {@code inventory} with 10 charts and 3 dashboards), exported by
 * {@code pnpm --filter @jentsch/mock-backend export:backend-fixtures}. The data ends at
 * {@link #NOW}; configure {@code quasar-dashboard.fixed-now} accordingly.
 */
public class SampleData {

    /** "Now" of the sample data. */
    public static final Instant NOW = Instant.parse("2026-06-30T00:00:00Z");

    private static final String BASE = "de/jentsch/quasardashboard/sampledata/";

    private final DataSource analytics;
    private final MetadataStore store;
    private final DatabaseRepository databases;
    private final DatasetRepository datasets;
    private final ChartRepository charts;
    private final DashboardRepository dashboards;
    private final JsonNode metadata;

    public SampleData(DataSource analytics, MetadataStore store, DatabaseRepository databases, DatasetRepository datasets,
            ChartRepository charts, DashboardRepository dashboards) {
        this.analytics = analytics;
        this.store = store;
        this.databases = databases;
        this.datasets = datasets;
        this.charts = charts;
        this.dashboards = dashboards;
        try (InputStream in = resource("metadata.json")) {
            this.metadata = store.mapper().readTree(in);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** Creates and fills the fact tables if missing and the metadata if the tables are empty. */
    public void install() {
        installFacts();
        long count = store.jdbc().sql("SELECT COUNT(*) FROM qd_database").query(Long.class).single();
        if (count == 0) installMetadata();
    }

    /** Restores the metadata (databases, datasets, charts, dashboards) of the sample data. */
    public void resetMetadata() {
        for (String table : List.of("qd_dashboard_chart", "qd_dashboard", "qd_chart", "qd_dataset_metric", "qd_dataset_column",
                "qd_dataset", "qd_database")) {
            store.jdbc().sql("DELETE FROM " + table).update();
        }
        datasets.evictCache();
        installMetadata();
    }

    /** The parsed {@code metadata.json} (seed state of the mock backend). */
    public JsonNode metadata() {
        return metadata;
    }

    // ---- facts ---------------------------------------------------------------------------------

    /** Creates the schemas and tables of all datasets and loads their rows (skips existing tables with rows). */
    public void installFacts() {
        JdbcTemplate jdbc = new JdbcTemplate(analytics);
        SqlDialect dialect = store.dialect();
        for (JsonNode ds : JsonNodes.elements(metadata.get("datasets"))) {
            String schema = JsonNodes.string(ds, "schema").orElse(null);
            String tableName = ds.get("table_name").stringValue();
            String table = (schema != null ? dialect.quote(schema) + "." : "") + dialect.quote(tableName);
            if (schema != null) jdbc.execute("CREATE SCHEMA IF NOT EXISTS " + dialect.quote(schema));
            List<JsonNode> columns = JsonNodes.elements(ds.get("columns"));
            List<String> definitions = new ArrayList<>();
            for (JsonNode c : columns) definitions.add(dialect.quote(c.get("column_name").stringValue()) + " " + c.get("type").stringValue());
            jdbc.execute("CREATE TABLE IF NOT EXISTS " + table + " (" + String.join(", ", definitions) + ")");
            Long rows = jdbc.queryForObject("SELECT COUNT(*) FROM " + table, Long.class);
            if (rows != null && rows > 0) continue;
            List<Object[]> batch = readFacts(tableName, columns);
            String placeholders = String.join(", ", java.util.Collections.nCopies(columns.size(), "?"));
            String names = String.join(", ", columns.stream().map(c -> dialect.quote(c.get("column_name").stringValue())).toList());
            jdbc.batchUpdate("INSERT INTO " + table + " (" + names + ") VALUES (" + placeholders + ")", batch);
        }
    }

    private List<Object[]> readFacts(String tableName, List<JsonNode> columns) {
        List<Object[]> rows = new ArrayList<>();
        try (InputStream in = new GZIPInputStream(resource("facts/" + tableName + ".csv.gz"));
                BufferedReader reader = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
            reader.readLine(); // header (same order as the dataset columns)
            String line;
            while ((line = reader.readLine()) != null) {
                if (line.isEmpty()) continue;
                List<String> cells = parseCsvLine(line);
                Object[] values = new Object[columns.size()];
                for (int i = 0; i < columns.size(); i++) values[i] = value(columns.get(i).get("type").stringValue(), cells.get(i));
                rows.add(values);
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return rows;
    }

    /** CSV cell → JDBC value of the column type; an empty cell is {@code NULL}. */
    static Object value(String type, String cell) {
        if (cell == null || cell.isEmpty()) return null;
        String t = type.toUpperCase(Locale.ROOT);
        if (t.startsWith("TIMESTAMP")) return LocalDateTime.ofInstant(Instant.parse(cell), ZoneOffset.UTC);
        if (t.startsWith("DATE")) return LocalDate.parse(cell);
        if (t.startsWith("BOOLEAN")) return Boolean.parseBoolean(cell);
        if (t.startsWith("BIGINT") || t.startsWith("INT")) return Long.parseLong(cell);
        if (t.startsWith("NUMERIC") || t.startsWith("DECIMAL")) return new BigDecimal(cell);
        if (t.startsWith("DOUBLE") || t.startsWith("REAL") || t.startsWith("FLOAT")) return Double.parseDouble(cell);
        return cell;
    }

    /** RFC-4180 line (quoted cells with doubled quotes). */
    static List<String> parseCsvLine(String line) {
        List<String> cells = new ArrayList<>();
        StringBuilder cell = new StringBuilder();
        boolean quoted = false;
        for (int i = 0; i < line.length(); i++) {
            char ch = line.charAt(i);
            if (quoted) {
                if (ch == '"' && i + 1 < line.length() && line.charAt(i + 1) == '"') {
                    cell.append('"');
                    i++;
                } else if (ch == '"') {
                    quoted = false;
                } else {
                    cell.append(ch);
                }
            } else if (ch == '"') {
                quoted = true;
            } else if (ch == ',') {
                cells.add(cell.toString());
                cell.setLength(0);
            } else {
                cell.append(ch);
            }
        }
        cells.add(cell.toString());
        return cells;
    }

    // ---- metadata ------------------------------------------------------------------------------

    private void installMetadata() {
        for (JsonNode db : JsonNodes.elements(metadata.get("databases"))) {
            databases.insert(db.get("id").longValue(), db.get("database_name").stringValue(), db.get("backend").stringValue());
        }
        for (JsonNode ds : JsonNodes.elements(metadata.get("datasets"))) {
            List<ColumnDefinition> columns = new ArrayList<>();
            for (JsonNode c : JsonNodes.elements(ds.get("columns"))) {
                columns.add(new ColumnDefinition(
                        c.get("column_name").stringValue(),
                        JsonNodes.string(c, "verbose_name").orElse(null),
                        c.get("type").stringValue(),
                        c.get("type_generic").intValue(),
                        c.get("is_dttm").booleanValue(),
                        c.get("groupby").booleanValue(),
                        c.get("filterable").booleanValue(),
                        JsonNodes.string(c, "description").orElse(null)));
            }
            List<MetricDefinition> metrics = new ArrayList<>();
            for (JsonNode m : JsonNodes.elements(ds.get("metrics"))) {
                metrics.add(new MetricDefinition(
                        m.get("metric_name").stringValue(),
                        JsonNodes.string(m, "verbose_name").orElse(null),
                        m.get("expression").stringValue(),
                        JsonNodes.string(m, "d3format").orElse(null),
                        JsonNodes.string(m, "description").orElse(null)));
            }
            datasets.insert(new DatasetDefinition(
                    ds.get("id").longValue(),
                    ds.get("database").get("id").longValue(),
                    ds.get("table_name").stringValue(),
                    JsonNodes.string(ds, "schema").orElse(null),
                    JsonNodes.string(ds, "description").orElse(null),
                    JsonNodes.string(ds, "main_dttm_col").orElse(null),
                    columns,
                    metrics,
                    Instant.parse(ds.get("changed_on").stringValue())));
        }
        for (JsonNode c : JsonNodes.elements(metadata.get("charts"))) {
            JsonNode queryContext = JsonNodes.prop(c, "query_context");
            charts.insert(c.get("id").longValue(), new ChartRepository.ChartData(
                    c.get("slice_name").stringValue(),
                    JsonNodes.string(c, "description").orElse(null),
                    c.get("viz_type").stringValue(),
                    c.get("datasource_id").longValue(),
                    c.get("params"),
                    queryContext == null || queryContext.isNull() ? null : queryContext,
                    null,
                    Instant.parse(c.get("changed_on").stringValue())));
        }
        for (JsonNode d : JsonNodes.elements(metadata.get("dashboards"))) {
            dashboards.insert(d.get("id").longValue(), new DashboardRepository.DashboardData(
                    d.get("dashboard_title").stringValue(),
                    JsonNodes.string(d, "slug").orElse(null),
                    JsonNodes.string(d, "description").orElse(null),
                    d.get("published").booleanValue(),
                    JsonNodes.string(d, "css").orElse(null),
                    d.get("position_json"),
                    d.get("json_metadata"),
                    Instant.parse(d.get("changed_on").stringValue())));
        }
    }

    private static InputStream resource(String name) {
        InputStream in = SampleData.class.getClassLoader().getResourceAsStream(BASE + name);
        if (in == null) throw new IllegalStateException("Missing sample data resource " + BASE + name);
        return in;
    }
}

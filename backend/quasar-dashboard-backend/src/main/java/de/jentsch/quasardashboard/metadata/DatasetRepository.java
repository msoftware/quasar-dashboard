package de.jentsch.quasardashboard.metadata;

import static de.jentsch.quasardashboard.list.ListSpec.number;
import static de.jentsch.quasardashboard.list.ListSpec.string;
import static de.jentsch.quasardashboard.list.ListSpec.timestamp;

import de.jentsch.quasardashboard.list.ListQuery;
import de.jentsch.quasardashboard.list.ListSpec;
import de.jentsch.quasardashboard.model.Models;
import de.jentsch.quasardashboard.model.Models.DatabaseRef;
import de.jentsch.quasardashboard.model.Models.Dataset;
import de.jentsch.quasardashboard.model.Models.DatasetColumn;
import de.jentsch.quasardashboard.model.Models.DatasetListItem;
import de.jentsch.quasardashboard.model.Models.DatasetMetric;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.jdbc.core.RowMapper;

/**
 * Datasets with their columns and saved metrics. Details are cached (every chart query needs them);
 * {@link #evictCache()} after changing the tables directly.
 */
public class DatasetRepository {

    private static final String COLUMN_COUNT = "(SELECT COUNT(*) FROM qd_dataset_column c WHERE c.dataset_id = ds.id)";

    static final ListSpec LIST = new ListSpec(
            "qd_dataset ds JOIN qd_database db ON db.id = ds.database_id",
            "ds.id",
            Map.of(
                    "table_name", string("ds.table_name"),
                    "schema", string("ds.schema_name"),
                    "database", number("ds.database_id"),
                    "id", number("ds.id")),
            Map.of(
                    "table_name", string("ds.table_name"),
                    "schema", string("ds.schema_name"),
                    "database", string("db.database_name"),
                    "changed_on", timestamp("ds.changed_on"),
                    "column_count", number(COLUMN_COUNT),
                    "id", number("ds.id")),
            "table_name",
            "asc");

    private static final String SELECT = "ds.id, ds.table_name, ds.schema_name, ds.description, ds.main_dttm_col, "
            + "ds.changed_on, db.id AS db_id, db.database_name";

    /** A column to register. */
    public record ColumnDefinition(
            String columnName,
            String verboseName,
            String type,
            int typeGeneric,
            boolean isDttm,
            boolean groupby,
            boolean filterable,
            String description) {

        /** Column with generic flags: groupable and filterable, temporal for {@link Models#TEMPORAL}. */
        public static ColumnDefinition of(String name, String type, int typeGeneric) {
            return new ColumnDefinition(name, null, type, typeGeneric, typeGeneric == Models.TEMPORAL, true, true, null);
        }
    }

    /** A saved metric to register; {@code expression} is SQL of the target database. */
    public record MetricDefinition(
            String metricName, String verboseName, String expression, String d3format, String description) {}

    /** A dataset to register; {@code id == null} generates one. */
    public record DatasetDefinition(
            Long id,
            long databaseId,
            String tableName,
            String schema,
            String description,
            String mainDttmCol,
            List<ColumnDefinition> columns,
            List<MetricDefinition> metrics,
            Instant changedOn) {}

    private final MetadataStore store;
    private final Map<Long, Dataset> cache = new ConcurrentHashMap<>();

    public DatasetRepository(MetadataStore store) {
        this.store = store;
    }

    public MetadataStore.PageResult<DatasetListItem> list(ListQuery query) {
        RowMapper<DatasetListItem> row = (rs, i) -> new DatasetListItem(
                rs.getLong("id"),
                rs.getString("table_name"),
                rs.getString("schema_name"),
                new DatabaseRef(rs.getLong("db_id"), rs.getString("database_name")),
                rs.getString("description"),
                rs.getString("main_dttm_col"),
                Timestamps.iso(rs.getObject("changed_on", LocalDateTime.class)),
                rs.getInt("column_count"));
        return store.page(LIST, query, SELECT + ", " + COLUMN_COUNT + " AS column_count", row);
    }

    public Optional<Dataset> find(long id) {
        Dataset cached = cache.get(id);
        if (cached != null) return Optional.of(cached);
        Optional<Dataset> loaded = load(id);
        loaded.ifPresent(d -> cache.put(id, d));
        return loaded;
    }

    public void evictCache() {
        cache.clear();
    }

    private Optional<Dataset> load(long id) {
        record Head(long id, String table, String schema, String description, String mainDttm, String changedOn, DatabaseRef db) {}
        Optional<Head> head = store.jdbc()
                .sql("SELECT " + SELECT + " FROM qd_dataset ds JOIN qd_database db ON db.id = ds.database_id WHERE ds.id = ?")
                .param(id)
                .query((rs, i) -> new Head(
                        rs.getLong("id"),
                        rs.getString("table_name"),
                        rs.getString("schema_name"),
                        rs.getString("description"),
                        rs.getString("main_dttm_col"),
                        Timestamps.iso(rs.getObject("changed_on", LocalDateTime.class)),
                        new DatabaseRef(rs.getLong("db_id"), rs.getString("database_name"))))
                .optional();
        if (head.isEmpty()) return Optional.empty();
        List<DatasetColumn> columns = store.jdbc()
                .sql("SELECT id, column_name, verbose_name, column_type, type_generic, is_dttm, groupby, filterable, description "
                        + "FROM qd_dataset_column WHERE dataset_id = ? ORDER BY sort_order, id")
                .param(id)
                .query((rs, i) -> new DatasetColumn(
                        rs.getLong("id"),
                        rs.getString("column_name"),
                        rs.getString("verbose_name"),
                        rs.getString("column_type"),
                        rs.getInt("type_generic"),
                        rs.getBoolean("is_dttm"),
                        rs.getBoolean("groupby"),
                        rs.getBoolean("filterable"),
                        rs.getString("description")))
                .list();
        List<DatasetMetric> metrics = store.jdbc()
                .sql("SELECT id, metric_name, verbose_name, expression, d3format, description "
                        + "FROM qd_dataset_metric WHERE dataset_id = ? ORDER BY sort_order, id")
                .param(id)
                .query((rs, i) -> new DatasetMetric(
                        rs.getLong("id"),
                        rs.getString("metric_name"),
                        rs.getString("verbose_name"),
                        rs.getString("expression"),
                        rs.getString("d3format"),
                        rs.getString("description")))
                .list();
        Head h = head.get();
        return Optional.of(new Dataset(h.id(), h.table(), h.schema(), h.db(), h.description(), h.mainDttm(), columns, metrics, h.changedOn()));
    }

    /** Registers a dataset with its columns and metrics. */
    public Dataset insert(DatasetDefinition d) {
        long id = store.insert(
                "qd_dataset",
                d.id(),
                List.of("database_id", "table_name", "schema_name", "description", "main_dttm_col", "changed_on"),
                Arrays.asList(d.databaseId(), d.tableName(), d.schema(), d.description(), d.mainDttmCol(),
                        Timestamps.toDb(d.changedOn())));
        int order = 0;
        for (ColumnDefinition c : d.columns()) {
            store.insert(
                    "qd_dataset_column",
                    null,
                    List.of("dataset_id", "sort_order", "column_name", "verbose_name", "column_type", "type_generic",
                            "is_dttm", "groupby", "filterable", "description"),
                    Arrays.asList(id, order++, c.columnName(), c.verboseName(), c.type(), c.typeGeneric(), c.isDttm(),
                            c.groupby(), c.filterable(), c.description()));
        }
        order = 0;
        for (MetricDefinition m : d.metrics()) {
            store.insert(
                    "qd_dataset_metric",
                    null,
                    List.of("dataset_id", "sort_order", "metric_name", "verbose_name", "expression", "d3format", "description"),
                    Arrays.asList(id, order++, m.metricName(), m.verboseName(), m.expression(), m.d3format(), m.description()));
        }
        cache.remove(id);
        return find(id).orElseThrow();
    }

    /** {@code true} if the dataset exists. */
    public boolean exists(long id) {
        return find(id).isPresent();
    }
}

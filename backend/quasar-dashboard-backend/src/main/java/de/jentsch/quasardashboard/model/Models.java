package de.jentsch.quasardashboard.model;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;
import java.util.Optional;
import tools.jackson.databind.JsonNode;

/**
 * Resources of the REST API, serialized exactly as the frontend's {@code types/domain.ts}.
 * {@code null} values are always written (the contract has {@code T | null} fields).
 */
public final class Models {

    private Models() {}

    /** {@code GenericDataType}: 0 numeric, 1 string, 2 temporal, 3 boolean. */
    public static final int NUMERIC = 0;
    public static final int STRING = 1;
    public static final int TEMPORAL = 2;
    public static final int BOOLEAN = 3;

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record Database(long id, @JsonProperty("database_name") String databaseName, String backend) {}

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record DatabaseRef(long id, @JsonProperty("database_name") String databaseName) {}

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record DatasetColumn(
            long id,
            @JsonProperty("column_name") String columnName,
            @JsonProperty("verbose_name") String verboseName,
            String type,
            @JsonProperty("type_generic") int typeGeneric,
            @JsonProperty("is_dttm") boolean isDttm,
            boolean groupby,
            boolean filterable,
            String description) {}

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record DatasetMetric(
            long id,
            @JsonProperty("metric_name") String metricName,
            @JsonProperty("verbose_name") String verboseName,
            String expression,
            String d3format,
            String description) {}

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record Dataset(
            long id,
            @JsonProperty("table_name") String tableName,
            String schema,
            DatabaseRef database,
            String description,
            @JsonProperty("main_dttm_col") String mainDttmCol,
            List<DatasetColumn> columns,
            List<DatasetMetric> metrics,
            @JsonProperty("changed_on") String changedOn) {

        public Optional<DatasetColumn> column(String name) {
            return columns.stream().filter(c -> c.columnName().equals(name)).findFirst();
        }

        public Optional<DatasetMetric> metric(String name) {
            return metrics.stream().filter(m -> m.metricName().equals(name)).findFirst();
        }
    }

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record DatasetListItem(
            long id,
            @JsonProperty("table_name") String tableName,
            String schema,
            DatabaseRef database,
            String description,
            @JsonProperty("main_dttm_col") String mainDttmCol,
            @JsonProperty("changed_on") String changedOn,
            @JsonProperty("column_count") int columnCount) {}

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record Chart(
            long id,
            @JsonProperty("slice_name") String sliceName,
            String description,
            @JsonProperty("viz_type") String vizType,
            @JsonProperty("datasource_id") long datasourceId,
            @JsonProperty("datasource_type") String datasourceType,
            JsonNode params,
            @JsonProperty("query_context") JsonNode queryContext,
            @JsonProperty("cache_timeout") Integer cacheTimeout,
            @JsonProperty("changed_on") String changedOn,
            long version,
            List<Long> dashboards) {}

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record Dashboard(
            long id,
            @JsonProperty("dashboard_title") String dashboardTitle,
            String slug,
            String description,
            boolean published,
            String css,
            @JsonProperty("position_json") JsonNode positionJson,
            @JsonProperty("json_metadata") JsonNode jsonMetadata,
            List<Long> charts,
            @JsonProperty("changed_on") String changedOn,
            long version) {

        public DashboardListItem toListItem() {
            return new DashboardListItem(id, dashboardTitle, slug, description, published, css, charts, changedOn, version);
        }
    }

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record DashboardListItem(
            long id,
            @JsonProperty("dashboard_title") String dashboardTitle,
            String slug,
            String description,
            boolean published,
            String css,
            List<Long> charts,
            @JsonProperty("changed_on") String changedOn,
            long version) {}
}

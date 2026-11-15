package de.jentsch.quasardashboard.service;

import de.jentsch.quasardashboard.datasource.AnalyticsDataSourceProvider;
import de.jentsch.quasardashboard.error.ApiException;
import de.jentsch.quasardashboard.list.ListQuery;
import de.jentsch.quasardashboard.metadata.DatasetRepository;
import de.jentsch.quasardashboard.metadata.MetadataStore;
import de.jentsch.quasardashboard.model.Models.Dataset;
import de.jentsch.quasardashboard.model.Models.DatasetListItem;
import de.jentsch.quasardashboard.query.QueryCompiler;
import de.jentsch.quasardashboard.query.QueryExecutor;
import de.jentsch.quasardashboard.query.QueryObject;
import de.jentsch.quasardashboard.sql.SqlDialects;
import de.jentsch.quasardashboard.web.Responses;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import javax.sql.DataSource;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/** Datasets and the distinct column values used by filter UIs. */
public class DatasetService {

    public static final int DEFAULT_VALUES_LIMIT = 1000;
    public static final int MAX_VALUES_LIMIT = 10_000;

    private final DatasetRepository datasets;
    private final AnalyticsDataSourceProvider dataSources;
    private final SqlDialects dialects;
    private final QueryExecutor executor;
    private final JsonMapper mapper;
    private final Clock clock;

    /**
     * @param executor its time limit per statement also applies to the column values
     */
    public DatasetService(DatasetRepository datasets, AnalyticsDataSourceProvider dataSources, SqlDialects dialects, QueryExecutor executor,
            JsonMapper mapper, Clock clock) {
        this.datasets = datasets;
        this.dataSources = dataSources;
        this.dialects = dialects;
        this.executor = executor;
        this.mapper = mapper;
        this.clock = clock;
    }

    public MetadataStore.PageResult<DatasetListItem> list(ListQuery query) {
        return datasets.list(query);
    }

    public Dataset get(long id) {
        return datasets.find(id).orElseThrow(() -> ApiException.notFound("Dataset"));
    }

    /**
     * {@code GET /dataset/{id}/column/{col}/values}: distinct values without {@code NULL},
     * ascending; {@code count} is the number of matching values before the limit. Both statements
     * run with the time limit of the {@link QueryExecutor}.
     */
    public Responses.ColumnValues columnValues(long id, String column, String search, String limitRaw, String filtersRaw) {
        Dataset dataset = get(id);
        if (dataset.column(column).isEmpty()) throw ApiException.notFound("Column");
        int limit = DEFAULT_VALUES_LIMIT;
        if (limitRaw != null) {
            try {
                limit = Integer.parseInt(limitRaw.trim());
            } catch (NumberFormatException e) {
                limit = -1;
            }
            if (limit < 1 || limit > MAX_VALUES_LIMIT) throw ApiException.badRequest("limit", "Must be 1..10000");
        }
        List<QueryObject.Filter> filters = new ArrayList<>();
        if (filtersRaw != null && !filtersRaw.isEmpty()) {
            JsonNode node;
            try {
                node = mapper.readTree(filtersRaw);
            } catch (JacksonException e) {
                throw ApiException.badRequest("filters", "Must be URL encoded JSON");
            }
            if (node == null || !node.isArray()) throw ApiException.badRequest("filters", "Must be an array");
            ObjectNode query = mapper.createObjectNode();
            query.putArray("columns");
            query.set("filters", node);
            filters.addAll(QueryObject.parse(query).filters());
        }
        DataSource dataSource = dataSources.dataSource(dataset.database());
        QueryCompiler.ColumnValuesSql sql = QueryCompiler.columnValues(dataset, column, filters,
                search == null ? null : search.trim(), limit, dialects.forDataSource(dataSource), clock.instant());
        // same time limit as chart data queries: a value list on a large table is cancelled as well
        JdbcClient jdbc = executor.client(dataSource);
        List<Object> values = new ArrayList<>();
        jdbc.sql(sql.values().text()).params(sql.values().params())
                .query((RowCallbackHandler) rs -> values.add(QueryExecutor.readValue(rs, 1, sql.typeGeneric())));
        long count = jdbc.sql(sql.count().text()).params(sql.count().params()).query(Long.class).single();
        return new Responses.ColumnValues(values, count);
    }
}

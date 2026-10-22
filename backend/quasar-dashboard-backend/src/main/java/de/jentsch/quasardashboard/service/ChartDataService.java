package de.jentsch.quasardashboard.service;

import de.jentsch.quasardashboard.datasource.AnalyticsDataSourceProvider;
import de.jentsch.quasardashboard.error.ApiException;
import de.jentsch.quasardashboard.json.JsonNodes;
import de.jentsch.quasardashboard.metadata.DatasetRepository;
import de.jentsch.quasardashboard.model.Models.Dataset;
import de.jentsch.quasardashboard.query.CompiledQuery;
import de.jentsch.quasardashboard.query.CsvWriter;
import de.jentsch.quasardashboard.query.QueryCompiler;
import de.jentsch.quasardashboard.query.QueryExecutor;
import de.jentsch.quasardashboard.query.QueryObject;
import de.jentsch.quasardashboard.query.QueryResult;
import de.jentsch.quasardashboard.query.ResultCache;
import de.jentsch.quasardashboard.sql.SqlDialect;
import de.jentsch.quasardashboard.sql.SqlDialects;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import javax.sql.DataSource;
import tools.jackson.databind.JsonNode;

/** {@code POST /chart/data}: validates a {@code QueryContext}, runs its queries and formats the result. */
public class ChartDataService {

    private static final Set<String> FORMATS = Set.of("json", "csv");
    private static final Set<String> TYPES = Set.of("full", "samples", "query");

    /** Outcome of a request: JSON results or a CSV file. */
    public sealed interface Outcome permits JsonOutcome, CsvOutcome {}

    public record JsonOutcome(List<QueryResult> result) implements Outcome {}

    public record CsvOutcome(String filename, String content) implements Outcome {}

    private final DatasetRepository datasets;
    private final AnalyticsDataSourceProvider dataSources;
    private final SqlDialects dialects;
    private final QueryExecutor executor;
    private final ResultCache cache;
    private final Clock clock;
    private final int maxRowLimit;
    private final int maxQueriesPerRequest;

    /** With the contract's limits (50,000 rows, 100 queries per request). */
    public ChartDataService(DatasetRepository datasets, AnalyticsDataSourceProvider dataSources, SqlDialects dialects,
            QueryExecutor executor, ResultCache cache, Clock clock) {
        this(datasets, dataSources, dialects, executor, cache, clock, QueryCompiler.MAX_ROW_LIMIT, 100);
    }

    public ChartDataService(DatasetRepository datasets, AnalyticsDataSourceProvider dataSources, SqlDialects dialects,
            QueryExecutor executor, ResultCache cache, Clock clock, int maxRowLimit, int maxQueriesPerRequest) {
        this.datasets = datasets;
        this.dataSources = dataSources;
        this.dialects = dialects;
        this.executor = executor;
        this.cache = cache;
        this.clock = clock;
        this.maxRowLimit = maxRowLimit;
        this.maxQueriesPerRequest = maxQueriesPerRequest;
    }

    /**
     * Runs a query context.
     *
     * @param csvName file name (without extension) for CSV; {@code null} = the dataset's table name
     */
    public Outcome run(JsonNode context, String csvName) {
        validate(context);
        long datasetId = JsonNodes.prop(context, "datasource").get("id").longValue();
        Dataset dataset = datasets.find(datasetId).orElseThrow(() -> ApiException.notFound("Dataset"));
        DataSource dataSource = dataSources.dataSource(dataset.database());
        SqlDialect dialect = dialects.forDataSource(dataSource);
        String resultType = JsonNodes.string(context, "result_type").orElseThrow();
        boolean csv = "csv".equals(JsonNodes.string(context, "result_format").orElseThrow());
        boolean force = JsonNodes.bool(JsonNodes.prop(context, "force")).orElse(false);
        Instant now = clock.instant();

        List<JsonNode> queries = JsonNodes.elements(JsonNodes.prop(context, "queries"));
        // CSV exports only the first query
        if (csv) queries = queries.subList(0, 1);
        List<QueryResult> results = new ArrayList<>();
        for (JsonNode node : queries) {
            QueryObject query = QueryObject.parse(node);
            CompiledQuery compiled = QueryCompiler.compile(dataset, query, resultType, dialect, now, maxRowLimit);
            // the query as sent plus the resolved time bounds (relative ranges move with "now")
            String key = dataset.id() + "|" + resultType + "|" + node + "|" + compiled.fromDttm() + "|" + compiled.toDttm();
            QueryResult result = force ? null : cache.get(key);
            if (result == null) {
                result = executor.execute(compiled, dataSource, resultType, now);
                cache.put(key, result);
            }
            results.add(result);
        }
        if (csv) return new CsvOutcome((csvName != null ? csvName : dataset.tableName()) + ".csv", CsvWriter.write(results.getFirst()));
        return new JsonOutcome(results);
    }

    private void validate(JsonNode body) {
        if (body == null || !body.isObject()) throw ApiException.badRequest("Request body must be a QueryContext");
        Map<String, List<String>> errors = new LinkedHashMap<>();
        JsonNode datasource = JsonNodes.prop(body, "datasource");
        if (datasource == null || JsonNodes.longValue(JsonNodes.prop(datasource, "id")).isEmpty()) {
            errors.put("datasource", List.of("Missing datasource id."));
        }
        JsonNode queries = JsonNodes.prop(body, "queries");
        if (queries == null || !queries.isArray() || queries.isEmpty()) {
            errors.put("queries", List.of("At least one query required."));
        } else if (queries.size() > maxQueriesPerRequest) {
            errors.put("queries", List.of("At most " + maxQueriesPerRequest + " queries per request."));
        }
        if (!FORMATS.contains(JsonNodes.string(body, "result_format").orElse(""))) {
            errors.put("result_format", List.of("Must be \"json\" or \"csv\"."));
        }
        if (!TYPES.contains(JsonNodes.string(body, "result_type").orElse(""))) {
            errors.put("result_type", List.of("Must be \"full\", \"samples\" or \"query\"."));
        }
        if (!errors.isEmpty()) throw ApiException.badRequest(errors);
    }
}

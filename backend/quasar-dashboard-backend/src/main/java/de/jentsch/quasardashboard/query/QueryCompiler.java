package de.jentsch.quasardashboard.query;

import static de.jentsch.quasardashboard.error.QueryValidationException.DUPLICATE_METRIC_LABEL;
import static de.jentsch.quasardashboard.error.QueryValidationException.INVALID_COLUMN;
import static de.jentsch.quasardashboard.error.QueryValidationException.INVALID_METRIC;
import static de.jentsch.quasardashboard.error.QueryValidationException.INVALID_OPERATOR;
import static de.jentsch.quasardashboard.error.QueryValidationException.INVALID_ORDERBY;
import static de.jentsch.quasardashboard.error.QueryValidationException.INVALID_TIME_GRAIN;
import static de.jentsch.quasardashboard.error.QueryValidationException.INVALID_TIME_RANGE;

import de.jentsch.quasardashboard.error.QueryValidationException;
import de.jentsch.quasardashboard.json.JsonNodes;
import de.jentsch.quasardashboard.model.Models;
import de.jentsch.quasardashboard.model.Models.Dataset;
import de.jentsch.quasardashboard.model.Models.DatasetColumn;
import de.jentsch.quasardashboard.query.CompiledQuery.Output;
import de.jentsch.quasardashboard.query.CompiledQuery.Rejected;
import de.jentsch.quasardashboard.query.QueryObject.AdhocMetric;
import de.jentsch.quasardashboard.query.QueryObject.Filter;
import de.jentsch.quasardashboard.query.QueryObject.Metric;
import de.jentsch.quasardashboard.query.QueryObject.OrderBy;
import de.jentsch.quasardashboard.query.QueryObject.SavedMetric;
import de.jentsch.quasardashboard.sql.Sql;
import de.jentsch.quasardashboard.sql.SqlDialect;
import de.jentsch.quasardashboard.time.TimeGrain;
import de.jentsch.quasardashboard.time.TimeRange;
import de.jentsch.quasardashboard.time.TimeRangeException;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import tools.jackson.databind.JsonNode;

/**
 * Validates a {@link QueryObject} against a dataset and translates it into SQL. Processing order
 * (as in the reference engine): time filter → filters → time grain → group-by/aggregation → series
 * limit → order by → offset/limit. Values from the request are always bound as parameters;
 * identifiers come from the dataset metadata only.
 */
public final class QueryCompiler {

    public static final int MAX_ROW_LIMIT = 50_000;

    static final Set<String> OPERATORS = Set.of("==", "!=", ">", "<", ">=", "<=", "LIKE", "NOT LIKE", "ILIKE",
            "NOT ILIKE", "IS NULL", "IS NOT NULL", "IN", "NOT IN", "IS TRUE", "IS FALSE", "TEMPORAL_RANGE");
    private static final Set<String> AGGREGATES = Set.of("COUNT", "COUNT_DISTINCT", "SUM", "AVG", "MIN", "MAX");
    private static final Set<String> NUMERIC_ONLY = Set.of("SUM", "AVG", "MIN", "MAX");

    /** A metric resolved against the dataset. */
    record ResolvedMetric(String label, String sql, boolean hidden) {}

    private final Dataset dataset;
    private final SqlDialect dialect;
    private final Instant now;

    private QueryCompiler(Dataset dataset, SqlDialect dialect, Instant now) {
        this.dataset = dataset;
        this.dialect = dialect;
        this.now = now;
    }

    /**
     * Compiles a query.
     *
     * @param resultType {@code full}, {@code samples} or {@code query}
     * @throws QueryValidationException for semantically invalid queries (422)
     */
    public static CompiledQuery compile(Dataset dataset, QueryObject query, String resultType, SqlDialect dialect, Instant now) {
        return compile(dataset, query, resultType, dialect, now, MAX_ROW_LIMIT);
    }

    /**
     * Compiles a query with a row limit below the contract's maximum.
     *
     * @param maxRowLimit upper bound of {@code row_limit}, also the limit when it is missing
     */
    public static CompiledQuery compile(Dataset dataset, QueryObject query, String resultType, SqlDialect dialect, Instant now,
            int maxRowLimit) {
        return new QueryCompiler(dataset, dialect, now).compile(query, resultType, maxRowLimit);
    }

    /** SQL of the column values endpoint: distinct non-NULL values (ascending) and their count. */
    public record ColumnValuesSql(Sql values, Sql count, int typeGeneric) {}

    /**
     * Distinct values of a column for filter UIs: {@code filters} restrict the rows (cascading
     * native filters), {@code search} matches case insensitively as substring.
     */
    public static ColumnValuesSql columnValues(Dataset dataset, String columnName, List<Filter> filters, String search, int limit,
            SqlDialect dialect, Instant now) {
        QueryCompiler compiler = new QueryCompiler(dataset, dialect, now);
        DatasetColumn col = compiler.column(columnName, "columns");
        Where where = new Where();
        for (Filter f : filters) {
            if (!OPERATORS.contains(f.op())) throw new QueryValidationException("Unknown operator \"" + f.op() + "\"", INVALID_OPERATOR);
            DatasetColumn filterColumn = compiler.column(f.col(), "filters");
            where.add(compiler.condition(f, filterColumn, where));
        }
        String quoted = dialect.quote(columnName);
        where.add(new Sql(quoted + " IS NOT NULL", List.of()));
        if (search != null && !search.isEmpty()) {
            String pattern = "%" + Sql.escapeLike(search.toLowerCase(java.util.Locale.ROOT)) + "%";
            where.add(new Sql("LOWER(" + dialect.toText(quoted) + ") LIKE ? ESCAPE '\\'", List.of(pattern)));
        }
        String table = (dataset.schema() != null ? dialect.quote(dataset.schema()) + "." : "") + dialect.quote(dataset.tableName());
        String expr = col.typeGeneric() == Models.STRING ? dialect.binaryCollation(quoted) : quoted;
        Sql whereSql = where.build();
        Sql values = new Sql.Builder()
                .append("SELECT " + expr + " AS qd_v FROM " + table)
                .append(whereSql)
                .append(" GROUP BY " + expr + " ORDER BY 1 ASC" + dialect.limitOffset(limit, 0))
                .build();
        Sql count = new Sql.Builder()
                .append("SELECT COUNT(*) FROM (SELECT " + expr + " AS qd_v FROM " + table)
                .append(whereSql)
                .append(" GROUP BY " + expr + ") qd_values")
                .build();
        return new ColumnValuesSql(values, count, col.typeGeneric());
    }

    private CompiledQuery compile(QueryObject query, String resultType, int maxRowLimit) {
        // ---- parameters ------------------------------------------------------------------------
        // a missing limit is the maximum, so no request loads a whole fact table
        int rowLimit = query.rowLimit() == null ? maxRowLimit : query.rowLimit();
        if (rowLimit < 0 || rowLimit > maxRowLimit) {
            throw new QueryValidationException("row_limit must be between 0 and " + maxRowLimit);
        }
        if (query.rowOffset() < 0) throw new QueryValidationException("row_offset must be >= 0");
        TimeGrain grain = null;
        if (query.timeGrain() != null) {
            grain = TimeGrain.fromCode(query.timeGrain()).orElseThrow(() ->
                    new QueryValidationException("Unknown time grain \"" + query.timeGrain() + "\"", INVALID_TIME_GRAIN));
        }

        boolean samples = "samples".equals(resultType);
        boolean raw = query.metrics() == null || samples;
        List<ResolvedMetric> metrics = new ArrayList<>();
        if (!raw) {
            for (Metric m : query.metrics()) metrics.add(resolve(m, false));
        }
        Set<String> labels = new LinkedHashSet<>();
        for (ResolvedMetric m : metrics) {
            if (!labels.add(m.label())) {
                throw new QueryValidationException("Duplicate metric label \"" + m.label() + "\"", DUPLICATE_METRIC_LABEL);
            }
        }

        List<String> columns = new ArrayList<>(query.columns());
        if (raw && (columns.isEmpty() || (samples && query.metrics() != null))) {
            columns = dataset.columns().stream().map(DatasetColumn::columnName).toList();
        }
        for (String c : columns) column(c, "columns");
        if (!raw) {
            for (String c : columns) {
                if (labels.contains(c)) throw new QueryValidationException("Column \"" + c + "\" collides with a metric label");
            }
        }

        // ---- 1. time filter, 2. filters --------------------------------------------------------
        Where where = new Where();
        if (!TimeRange.isNoFilter(query.timeRange())) {
            String granularity = query.granularity() != null ? query.granularity() : dataset.mainDttmCol();
            if (granularity == null) {
                where.rejected.add(new Rejected("__time_range", "no_temporal_column"));
            } else {
                DatasetColumn col = column(granularity, "granularity");
                if (col.typeGeneric() != Models.TEMPORAL) {
                    throw new QueryValidationException("Column \"" + granularity + "\" is not temporal");
                }
                TimeRange.Bounds bounds = timeRange(query.timeRange());
                where.intersect(bounds);
                where.add(rangeCondition(col, bounds));
                where.applied.add(granularity);
            }
        } else if (query.granularity() != null) {
            column(query.granularity(), "granularity");
        }
        List<Filter> sorted = new ArrayList<>();
        query.filters().stream().filter(f -> "TEMPORAL_RANGE".equals(f.op())).forEach(sorted::add);
        query.filters().stream().filter(f -> !"TEMPORAL_RANGE".equals(f.op())).forEach(sorted::add);
        for (Filter f : sorted) {
            if (!OPERATORS.contains(f.op())) {
                throw new QueryValidationException("Unknown operator \"" + f.op() + "\"", INVALID_OPERATOR);
            }
            DatasetColumn col = dataset.column(f.col()).orElse(null);
            if (col == null) {
                if (f.isExtra()) {
                    where.rejected.add(new Rejected(f.col(), "not_in_datasource"));
                    continue;
                }
                column(f.col(), "filters");
            }
            where.add(condition(f, col, where));
            where.applied.add(f.col());
        }

        String table = (dataset.schema() != null ? dialect.quote(dataset.schema()) + "." : "") + dialect.quote(dataset.tableName());
        List<String> colnames = new ArrayList<>(columns);
        List<Integer> coltypes = new ArrayList<>(columns.stream().map(c -> column(c, "columns").typeGeneric()).toList());

        if (raw) {
            return compileRaw(query, columns, table, where, samples, colnames, coltypes, rowLimit);
        }
        metrics.forEach(m -> {
            colnames.add(m.label());
            coltypes.add(Models.NUMERIC);
        });
        return compileAggregate(query, columns, metrics, grain, table, where, colnames, coltypes, rowLimit);
    }

    // ---- raw rows ------------------------------------------------------------------------------

    private CompiledQuery compileRaw(QueryObject query, List<String> columns, String table, Where where, boolean samples,
            List<String> colnames, List<Integer> coltypes, Integer rowLimit) {
        List<String> order = new ArrayList<>();
        for (OrderBy o : query.orderby()) {
            if (!(o.key() instanceof String key) || dataset.column(key).isEmpty()) {
                String label = o.key() instanceof Metric m ? m.label() : String.valueOf(o.key());
                throw new QueryValidationException("Cannot order raw rows by \"" + label + "\"", INVALID_ORDERBY);
            }
            order.add(sortable(key) + direction(o.ascending()));
        }
        List<Output> outputs = new ArrayList<>();
        List<String> select = new ArrayList<>();
        for (String c : columns) {
            select.add(dialect.quote(c));
            outputs.add(new Output(c, column(c, "columns").typeGeneric(), false));
        }
        Sql.Builder sql = new Sql.Builder().append("SELECT " + String.join(", ", select) + " FROM " + table);
        Sql whereSql = where.build();
        sql.append(whereSql);
        if (!order.isEmpty()) sql.append(" ORDER BY " + String.join(", ", order));
        sql.append(dialect.limitOffset(rowLimit, query.rowOffset()));
        Sql count = samples ? new Sql.Builder().append("SELECT COUNT(*) FROM " + table).append(whereSql).build() : null;
        return new CompiledQuery(colnames, coltypes, outputs, sql.build(), count, false, rowLimit, query.rowOffset(),
                List.copyOf(where.applied), where.rejected, where.from, where.to);
    }

    // ---- aggregation ---------------------------------------------------------------------------

    private CompiledQuery compileAggregate(QueryObject query, List<String> columns, List<ResolvedMetric> metrics, TimeGrain grain,
            String table, Where where, List<String> colnames, List<Integer> coltypes, Integer rowLimit) {
        String bucketColumn = grain == null ? null : columns.stream()
                .filter(c -> column(c, "columns").typeGeneric() == Models.TEMPORAL)
                .findFirst()
                .orElse(null);
        List<ResolvedMetric> hidden = new ArrayList<>();

        // order keys: columns, selected metrics, or extra metrics computed for sorting only
        record Key(int position, boolean ascending) {}
        List<Key> keys = new ArrayList<>();
        for (OrderBy o : query.orderby()) {
            if (o.key() instanceof String key && columns.contains(key)) {
                keys.add(new Key(columns.indexOf(key), o.ascending()));
            } else if (o.key() instanceof String key && indexOf(metrics, key) >= 0) {
                keys.add(new Key(columns.size() + indexOf(metrics, key), o.ascending()));
            } else {
                Metric m = o.key() instanceof Metric metric ? metric : new SavedMetric((String) o.key());
                keys.add(new Key(position(extraMetric(m, metrics, hidden), columns, metrics, hidden), o.ascending()));
            }
        }
        List<String> seriesColumns = columns.size() > 1 ? columns.subList(1, columns.size()) : List.of();
        ResolvedMetric rank = null;
        if (query.seriesLimit() > 0 && !seriesColumns.isEmpty()) {
            rank = query.seriesLimitMetric() != null
                    ? extraMetric(query.seriesLimitMetric(), metrics, hidden)
                    : metrics.isEmpty() ? null : metrics.getFirst();
        }

        if (columns.isEmpty() && metrics.isEmpty()) {
            return new CompiledQuery(colnames, coltypes, List.of(), new Sql("", List.of()), null, true, rowLimit,
                    query.rowOffset(), List.copyOf(where.applied), where.rejected, where.from, where.to);
        }

        List<String> groupExpressions = columns.stream().map(c -> groupExpression(c, bucketColumn, grain)).toList();
        List<String> select = new ArrayList<>();
        List<Output> outputs = new ArrayList<>();
        for (int i = 0; i < columns.size(); i++) {
            select.add(groupExpressions.get(i) + " AS " + alias("c", i));
            outputs.add(new Output(columns.get(i), column(columns.get(i), "columns").typeGeneric(), false));
        }
        for (int i = 0; i < metrics.size(); i++) {
            select.add(metrics.get(i).sql() + " AS " + alias("m", i));
            outputs.add(new Output(metrics.get(i).label(), Models.NUMERIC, false));
        }
        for (int i = 0; i < hidden.size(); i++) {
            select.add(hidden.get(i).sql() + " AS " + alias("h", i));
            outputs.add(new Output(null, Models.NUMERIC, true));
        }

        Sql whereSql = where.build();
        Sql.Builder sql = new Sql.Builder().append("SELECT " + String.join(", ", select) + " FROM " + table);
        if (rank != null) {
            // ---- 5. series limit: top N series by the rank metric over all rows of a series
            List<String> seriesExpressions = groupExpressions.subList(1, groupExpressions.size());
            List<String> inner = new ArrayList<>();
            List<String> join = new ArrayList<>();
            List<String> ordinals = new ArrayList<>();
            for (int i = 0; i < seriesExpressions.size(); i++) {
                inner.add(seriesExpressions.get(i) + " AS " + alias("s", i));
                join.add(seriesExpressions.get(i) + " IS NOT DISTINCT FROM qd_top." + alias("s", i));
                ordinals.add((i + 1) + " ASC NULLS LAST");
            }
            sql.append(" qd_t JOIN (SELECT " + String.join(", ", inner) + " FROM " + table)
                    .append(whereSql)
                    .append(" GROUP BY " + String.join(", ", seriesExpressions) + " ORDER BY " + rank.sql() + " DESC NULLS LAST, "
                            + String.join(", ", ordinals) + dialect.limitOffset(query.seriesLimit(), 0) + ") qd_top ON "
                            + String.join(" AND ", join));
        }
        sql.append(whereSql);
        if (!columns.isEmpty()) sql.append(" GROUP BY " + String.join(", ", groupExpressions));
        List<String> order = new ArrayList<>();
        // a repeated position cannot change the order: only its first occurrence is rendered
        Set<Integer> ordered = new HashSet<>();
        for (Key k : keys) if (ordered.add(k.position())) order.add((k.position() + 1) + direction(k.ascending()));
        // without orderby: group keys ascending; with orderby: group keys break ties (deterministic)
        for (int i = 0; i < columns.size(); i++) if (ordered.add(i)) order.add((i + 1) + direction(true));
        if (!order.isEmpty()) sql.append(" ORDER BY " + String.join(", ", order));
        sql.append(dialect.limitOffset(rowLimit, query.rowOffset()));
        return new CompiledQuery(colnames, coltypes, outputs, sql.build(), null, false, rowLimit, query.rowOffset(),
                List.copyOf(where.applied), where.rejected, where.from, where.to);
    }

    private String groupExpression(String name, String bucketColumn, TimeGrain grain) {
        String quoted = dialect.quote(name);
        if (name.equals(bucketColumn)) return dialect.timeGrain(quoted, grain);
        return column(name, "columns").typeGeneric() == Models.STRING ? dialect.binaryCollation(quoted) : quoted;
    }

    private static int indexOf(List<ResolvedMetric> metrics, String label) {
        for (int i = 0; i < metrics.size(); i++) if (metrics.get(i).label().equals(label)) return i;
        return -1;
    }

    private static int position(ResolvedMetric m, List<String> columns, List<ResolvedMetric> metrics, List<ResolvedMetric> hidden) {
        int visible = metrics.indexOf(m);
        return visible >= 0 ? columns.size() + visible : columns.size() + metrics.size() + hidden.indexOf(m);
    }

    /** A metric needed for sorting or series ranking: a selected one, an already hidden one, or a new hidden one. */
    private ResolvedMetric extraMetric(Metric m, List<ResolvedMetric> metrics, List<ResolvedMetric> hidden) {
        String label = m.label();
        for (ResolvedMetric r : metrics) if (r.label().equals(label)) return r;
        for (ResolvedMetric r : hidden) if (r.label().equals(label)) return r;
        ResolvedMetric resolved = resolve(m, true);
        hidden.add(resolved);
        return resolved;
    }

    private String direction(boolean ascending) {
        return ascending ? " ASC NULLS LAST" : " DESC NULLS LAST";
    }

    private String sortable(String columnName) {
        String quoted = dialect.quote(columnName);
        return column(columnName, "orderby").typeGeneric() == Models.STRING ? dialect.binaryCollation(quoted) : quoted;
    }

    private static String alias(String prefix, int i) {
        return "qd_" + prefix + i;
    }

    // ---- metrics ---------------------------------------------------------------------------------

    /** Resolves a saved or ad-hoc metric to its SQL aggregate. */
    ResolvedMetric resolve(Metric metric, boolean hidden) {
        if (metric instanceof SavedMetric saved) {
            var definition = dataset.metric(saved.name()).orElseThrow(() -> new QueryValidationException(
                    "Unknown metric \"" + saved.name() + "\"", INVALID_METRIC, Map.of("metric", saved.name())));
            return new ResolvedMetric(saved.name(), "(" + definition.expression() + ")", hidden);
        }
        AdhocMetric m = (AdhocMetric) metric;
        if (!"SIMPLE".equals(m.expressionType())) {
            throw new QueryValidationException("Only SIMPLE ad-hoc metrics are supported", INVALID_METRIC);
        }
        if (m.aggregate() == null || !AGGREGATES.contains(m.aggregate())) {
            throw new QueryValidationException("Unknown aggregate \"" + m.aggregate() + "\"", INVALID_METRIC);
        }
        if (m.label() == null || m.label().isEmpty()) {
            throw new QueryValidationException("Metric label must not be empty", INVALID_METRIC);
        }
        if (m.column() == null) {
            if (!m.aggregate().equals("COUNT")) {
                throw new QueryValidationException(m.aggregate() + " requires a column", INVALID_METRIC);
            }
            return new ResolvedMetric(m.label(), "COUNT(*)", hidden);
        }
        DatasetColumn column = dataset.column(m.column()).orElseThrow(() -> new QueryValidationException(
                "Unknown column \"" + m.column() + "\" in metric \"" + m.label() + "\"", INVALID_COLUMN, Map.of("column", m.column())));
        if (NUMERIC_ONLY.contains(m.aggregate()) && column.typeGeneric() != Models.NUMERIC) {
            throw new QueryValidationException(
                    m.aggregate() + " requires a numeric column, \"" + m.column() + "\" is not numeric", INVALID_METRIC);
        }
        String c = dialect.quote(m.column());
        String sql = switch (m.aggregate()) {
            case "COUNT" -> "COUNT(" + c + ")";
            case "COUNT_DISTINCT" -> "COUNT(DISTINCT " + c + ")";
            case "AVG" -> "AVG(" + dialect.toDouble(c) + ")";
            default -> m.aggregate() + "(" + c + ")";
        };
        return new ResolvedMetric(m.label(), sql, hidden);
    }

    // ---- filters -----------------------------------------------------------------------------------

    private DatasetColumn column(String name, String context) {
        return dataset.column(name).orElseThrow(() -> new QueryValidationException(
                "Unknown column \"" + name + "\" (" + context + ")", INVALID_COLUMN, Map.of("column", name)));
    }

    private TimeRange.Bounds timeRange(String expression) {
        try {
            return TimeRange.parse(expression, now);
        } catch (TimeRangeException e) {
            throw new QueryValidationException(e.getMessage(), INVALID_TIME_RANGE);
        }
    }

    private Sql rangeCondition(DatasetColumn col, TimeRange.Bounds bounds) {
        String c = dialect.quote(col.columnName());
        List<String> parts = new ArrayList<>();
        List<Object> params = new ArrayList<>();
        if (bounds.since() != null) {
            parts.add(c + " >= ?");
            params.add(utc(bounds.since()));
        }
        if (bounds.until() != null) {
            parts.add(c + " < ?");
            params.add(utc(bounds.until()));
        }
        if (parts.isEmpty()) parts.add(c + " IS NOT NULL");
        return new Sql(String.join(" AND ", parts), params);
    }

    private Sql condition(Filter f, DatasetColumn col, Where where) {
        String c = dialect.quote(col.columnName());
        String op = f.op();
        switch (op) {
            case "IS NULL", "IS NOT NULL":
                return new Sql(c + " " + op, List.of());
            case "IS TRUE", "IS FALSE":
                return col.typeGeneric() == Models.BOOLEAN ? new Sql(c + " " + op, List.of()) : never();
            case "TEMPORAL_RANGE": {
                if (col.typeGeneric() != Models.TEMPORAL) {
                    throw new QueryValidationException("Column \"" + f.col() + "\" is not temporal");
                }
                TimeRange.Bounds bounds = timeRange(f.val() != null && f.val().isString() ? f.val().stringValue() : null);
                where.intersect(bounds);
                return rangeCondition(col, bounds);
            }
            case "IN", "NOT IN": {
                if (f.val() == null) {
                    throw new QueryValidationException("Operator \"" + op + "\" on \"" + f.col() + "\" requires values");
                }
                List<JsonNode> raw = f.val().isArray() ? JsonNodes.elements(f.val()) : List.of(f.val());
                List<Object> values = new ArrayList<>();
                for (JsonNode v : raw) if (!v.isNull()) values.add(coerce(col, v));
                if (values.isEmpty()) return op.equals("IN") ? never() : new Sql(c + " IS NOT NULL", List.of());
                return new Sql(c + " " + op + " (" + String.join(", ", Collections.nCopies(values.size(), "?")) + ")", values);
            }
            case "LIKE", "NOT LIKE", "ILIKE", "NOT ILIKE": {
                JsonNode value = scalar(f);
                if (value.isNull()) return never();
                // % and _ are wildcards, every other character (including the escape character) is literal
                String pattern = JsonNodes.scalarText(value).replace("\\", "\\\\");
                String expr = col.typeGeneric() == Models.STRING ? c : dialect.toText(c);
                String operator = (op.startsWith("NOT") ? "NOT " : "") + (op.contains("ILIKE") ? dialect.ilike() : "LIKE");
                return new Sql(expr + " " + operator + " ? ESCAPE '\\'", List.of(pattern));
            }
            default: {
                JsonNode value = scalar(f);
                if (value.isNull()) return never();
                Object v = coerce(col, value);
                String expr = col.typeGeneric() == Models.STRING && !op.equals("==") && !op.equals("!=") ? dialect.binaryCollation(c) : c;
                String sqlOp = switch (op) {
                    case "==" -> "=";
                    case "!=" -> "<>";
                    default -> op;
                };
                return new Sql(expr + " " + sqlOp + " ?", List.of(v));
            }
        }
    }

    private static Sql never() {
        return new Sql("1=0", List.of());
    }

    private static JsonNode scalar(Filter f) {
        if (f.val() == null || f.val().isArray() || f.val().isObject()) {
            throw new QueryValidationException("Operator \"" + f.op() + "\" on \"" + f.col() + "\" requires a single value");
        }
        return f.val();
    }

    /** Normalizes a filter value to the column's type (as the reference engine's {@code coerceValue}). */
    static Object coerce(DatasetColumn column, JsonNode value) {
        String name = column.columnName();
        String text = JsonNodes.scalarText(value);
        return switch (column.typeGeneric()) {
            case Models.NUMERIC -> {
                if (value.isNumber()) yield value.decimalValue();
                try {
                    if (value.isBoolean() || text.isBlank()) throw new NumberFormatException();
                    yield new BigDecimal(text.trim());
                } catch (NumberFormatException e) {
                    throw new QueryValidationException("Value \"" + text + "\" is not numeric for column \"" + name + "\"");
                }
            }
            case Models.TEMPORAL -> {
                if (value.isIntegralNumber()) yield utc(Instant.ofEpochMilli(value.longValue()));
                Instant parsed = value.isString() ? TimeRange.parseIso(value.stringValue()) : null;
                if (parsed == null) throw new QueryValidationException("Value \"" + text + "\" is not a date for column \"" + name + "\"");
                yield utc(parsed);
            }
            case Models.BOOLEAN -> {
                if (value.isBoolean()) yield value.booleanValue();
                if (text.equals("true") || (value.isNumber() && text.equals("1"))) yield Boolean.TRUE;
                if (text.equals("false") || (value.isNumber() && text.equals("0"))) yield Boolean.FALSE;
                throw new QueryValidationException("Value \"" + text + "\" is not boolean for column \"" + name + "\"");
            }
            default -> text;
        };
    }

    private static LocalDateTime utc(Instant instant) {
        return LocalDateTime.ofInstant(instant, ZoneOffset.UTC);
    }

    /** Collected {@code WHERE} conditions, applied/rejected filters and the effective time bounds. */
    private static final class Where {
        final List<Sql> conditions = new ArrayList<>();
        final Set<String> applied = new LinkedHashSet<>();
        final List<Rejected> rejected = new ArrayList<>();
        Long from;
        Long to;

        void add(Sql condition) {
            conditions.add(condition);
        }

        void intersect(TimeRange.Bounds bounds) {
            if (bounds.since() != null) from = from == null ? bounds.since().toEpochMilli() : Math.max(from, bounds.since().toEpochMilli());
            if (bounds.until() != null) to = to == null ? bounds.until().toEpochMilli() : Math.min(to, bounds.until().toEpochMilli());
        }

        Sql build() {
            Sql.Builder sql = new Sql.Builder();
            for (int i = 0; i < conditions.size(); i++) {
                sql.append(i == 0 ? " WHERE " : " AND ").append("(").append(conditions.get(i)).append(")");
            }
            return sql.build();
        }
    }
}

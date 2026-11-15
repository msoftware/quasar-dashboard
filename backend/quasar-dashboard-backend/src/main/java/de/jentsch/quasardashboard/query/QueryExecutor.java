package de.jentsch.quasardashboard.query;

import de.jentsch.quasardashboard.metadata.Timestamps;
import de.jentsch.quasardashboard.model.Models;
import de.jentsch.quasardashboard.query.CompiledQuery.Output;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.math.MathContext;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.simple.JdbcClient;

/** Runs a {@link CompiledQuery} and maps the rows to the value types of the contract. */
public class QueryExecutor {

    private static final Logger log = LoggerFactory.getLogger(QueryExecutor.class);
    private static final MathContext FIFTEEN_DIGITS = new MathContext(15);
    /** 2^53: integral doubles below are written as JSON integers. */
    private static final double SAFE_INTEGER = 9.007199254740992E15;

    /** Seconds per SQL statement; {@code 0} = no limit. */
    private final int timeoutSeconds;

    /** Without a time limit (the database's own setting applies). */
    public QueryExecutor() {
        this(Duration.ZERO);
    }

    /**
     * @param timeout time limit of a single statement ({@code Statement.setQueryTimeout}, whole
     *     seconds, at least 1 if positive); {@code 0} or {@code null} = no limit
     */
    public QueryExecutor(Duration timeout) {
        long millis = timeout == null ? 0 : Math.max(0, timeout.toMillis());
        this.timeoutSeconds = millis == 0 ? 0 : (int) Math.max(1, Math.ceilDiv(millis, 1000));
    }

    /** Seconds per statement, {@code 0} = no limit. */
    int timeoutSeconds() {
        return timeoutSeconds;
    }

    /**
     * A client for {@code dataSource} whose statements carry the time limit of this executor. For
     * every statement that reads analytics data, also outside of {@link #execute} (the distinct
     * values of a column).
     */
    public JdbcClient client(DataSource dataSource) {
        JdbcTemplate template = new JdbcTemplate(dataSource);
        template.setQueryTimeout(timeoutSeconds);
        return JdbcClient.create(template);
    }

    /**
     * Executes the query ({@code resultType = query} only renders the SQL).
     *
     * @param now {@code queried_dttm}
     */
    public QueryResult execute(CompiledQuery q, DataSource dataSource, String resultType, Instant now) {
        String display = q.main().display();
        List<Map<String, Object>> data = new ArrayList<>();
        int rowcount;
        if ("query".equals(resultType)) {
            rowcount = 0;
        } else if (q.constantRow()) {
            int total = 1;
            int start = Math.min(q.rowOffset(), total);
            int end = q.rowLimit() == null ? total : Math.min(total, start + q.rowLimit());
            for (int i = start; i < end; i++) data.add(new LinkedHashMap<>());
            rowcount = data.size();
        } else {
            JdbcClient jdbc = client(dataSource);
            if (log.isDebugEnabled()) log.debug("Chart data query: {}", display);
            // RowCallbackHandler: called once per row (the result set is already positioned)
            jdbc.sql(q.main().text()).params(q.main().params()).query((RowCallbackHandler) rs -> data.add(row(rs, rs.getMetaData(), q.outputs())));
            rowcount = data.size();
            if (q.count() != null) {
                rowcount = jdbc.sql(q.count().text()).params(q.count().params()).query(Long.class).single().intValue();
            }
        }
        return new QueryResult(
                q.colnames(),
                q.coltypes(),
                rowcount,
                data,
                q.appliedFilters().stream().map(c -> Map.of("column", c)).toList(),
                q.rejectedFilters().stream().map(QueryExecutor::rejected).toList(),
                q.fromDttm(),
                q.toDttm(),
                display,
                false,
                Timestamps.iso(now));
    }

    private static Map<String, String> rejected(CompiledQuery.Rejected r) {
        Map<String, String> out = new LinkedHashMap<>();
        out.put("column", r.column());
        out.put("reason", r.reason());
        return out;
    }

    private static Map<String, Object> row(ResultSet rs, ResultSetMetaData md, List<Output> outputs) throws SQLException {
        Map<String, Object> row = new LinkedHashMap<>();
        for (int i = 0; i < outputs.size(); i++) {
            Output out = outputs.get(i);
            if (out.hidden()) continue;
            row.put(out.name(), value(rs, md, i + 1, out.typeGeneric()));
        }
        return row;
    }

    /** Reads column {@code index} of the current row as JSON value of the contract. */
    public static Object readValue(ResultSet rs, int index, int typeGeneric) throws SQLException {
        return value(rs, rs.getMetaData(), index, typeGeneric);
    }

    /** Reads a column independently of the JVM time zone and normalizes it to a JSON value. */
    static Object value(ResultSet rs, ResultSetMetaData md, int index, int typeGeneric) throws SQLException {
        Object v = switch (md.getColumnType(index)) {
            // PgJDBC reports timestamptz as TIMESTAMP; it only converts to an offset type
            case Types.TIMESTAMP -> withOffset(md.getColumnTypeName(index))
                    ? rs.getObject(index, OffsetDateTime.class)
                    : rs.getObject(index, LocalDateTime.class);
            case Types.DATE -> rs.getObject(index, LocalDate.class);
            case Types.TIMESTAMP_WITH_TIMEZONE -> rs.getObject(index, OffsetDateTime.class);
            case Types.CLOB, Types.NCLOB -> rs.getString(index);
            default -> rs.getObject(index);
        };
        return normalize(v, typeGeneric);
    }

    /** {@code timestamptz} (PostgreSQL) or {@code … WITH TIME ZONE}: an instant, not a wall time. */
    static boolean withOffset(String typeName) {
        if (typeName == null) return false;
        String name = typeName.toLowerCase(java.util.Locale.ROOT);
        return name.equals("timestamptz") || name.contains("with time zone");
    }

    /** Java value → JSON value of the contract (temporal → epoch ms, numbers as long or double). */
    static Object normalize(Object v, int typeGeneric) {
        if (v == null) return null;
        if (v instanceof LocalDateTime t) return t.toInstant(ZoneOffset.UTC).toEpochMilli();
        if (v instanceof LocalDate d) return d.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli();
        if (v instanceof OffsetDateTime t) return t.toInstant().toEpochMilli();
        if (v instanceof java.util.Date d) return d.getTime();
        if (v instanceof Integer || v instanceof Long || v instanceof Short || v instanceof Byte) return ((Number) v).longValue();
        if (v instanceof BigInteger b) {
            // separate returns: a ternary would promote the long to double
            if (b.bitLength() < 63) return b.longValue();
            return b.doubleValue();
        }
        if (v instanceof BigDecimal d) {
            BigDecimal stripped = d.stripTrailingZeros();
            if (stripped.scale() <= 0 && stripped.precision() - stripped.scale() <= 18) return stripped.longValueExact();
            return number(d.doubleValue());
        }
        if (v instanceof Double || v instanceof Float) return number(((Number) v).doubleValue());
        if (v instanceof Boolean || v instanceof String) return v;
        if (typeGeneric == Models.NUMERIC && v instanceof Number n) return number(n.doubleValue());
        return v.toString();
    }

    /**
     * Rounds to 15 significant digits (removes floating point noise of sums and averages, like
     * the reference engine) and writes integral values as integers.
     */
    static Object number(double d) {
        if (Double.isNaN(d) || Double.isInfinite(d)) return null;
        double rounded = d == 0 ? 0 : new BigDecimal(d).round(FIFTEEN_DIGITS).doubleValue();
        if (rounded == Math.rint(rounded) && Math.abs(rounded) < SAFE_INTEGER) return (long) rounded;
        return rounded;
    }
}

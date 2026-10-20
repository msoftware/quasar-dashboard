package de.jentsch.quasardashboard.sql;

import de.jentsch.quasardashboard.time.TimeGrain;

/**
 * Database specific SQL fragments. The library ships {@link PostgresDialect} and {@link H2Dialect};
 * register an own {@code SqlDialect} bean to support another database.
 */
public interface SqlDialect {

    /** Short name for logs and errors. */
    String name();

    /** {@code true} if this dialect handles the database ({@code DatabaseMetaData.getDatabaseProductName()}). */
    boolean supports(String databaseProductName);

    /** Quoted identifier. */
    default String quote(String identifier) {
        return '"' + identifier.replace("\"", "\"\"") + '"';
    }

    /** Truncation of a temporal expression to the start of its time grain bucket (UTC). */
    String timeGrain(String expression, TimeGrain grain);

    /** Floating point cast (used for {@code AVG}, so integer columns do not average to integers). */
    default String toDouble(String expression) {
        return "CAST(" + expression + " AS DOUBLE PRECISION)";
    }

    /** Text cast (pattern matching on non-text columns). */
    default String toText(String expression) {
        return "CAST(" + expression + " AS VARCHAR)";
    }

    /**
     * Binary (code point) ordering for a text expression, so sorting and comparisons match the
     * reference engine independently of the database collation.
     */
    default String binaryCollation(String textExpression) {
        return textExpression;
    }

    /** Case insensitive {@code LIKE} operator (without {@code NOT}). */
    default String ilike() {
        return "ILIKE";
    }

    /** {@code LIMIT}/{@code OFFSET} clause (with leading space), {@code limit == null} = no limit. */
    default String limitOffset(Integer limit, int offset) {
        StringBuilder sql = new StringBuilder();
        if (limit != null) sql.append(" LIMIT ").append(limit);
        if (offset > 0) sql.append(" OFFSET ").append(offset);
        return sql.toString();
    }

    /** Statement that continues an identity column at {@code next} (after inserts with explicit ids). */
    default String restartIdentity(String table, String column, long next) {
        return "ALTER TABLE " + table + " ALTER COLUMN " + column + " RESTART WITH " + next;
    }
}

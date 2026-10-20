package de.jentsch.quasardashboard.sql;

import de.jentsch.quasardashboard.time.TimeGrain;

/**
 * PostgreSQL (13+, {@code date_bin} needs 14+). Temporal values are interpreted in the session time
 * zone; run the session in UTC or store UTC wall times in {@code timestamp} columns.
 */
public class PostgresDialect implements SqlDialect {

    @Override
    public String name() {
        return "postgresql";
    }

    @Override
    public boolean supports(String databaseProductName) {
        return databaseProductName != null && databaseProductName.toLowerCase(java.util.Locale.ROOT).contains("postgres");
    }

    @Override
    public String timeGrain(String expression, TimeGrain grain) {
        // date_trunc on a DATE yields timestamptz: always work on timestamp
        String ts = "CAST(" + expression + " AS TIMESTAMP)";
        if (grain.minuteBucket() > 0) {
            return "date_bin(INTERVAL '" + grain.minuteBucket() + " minutes', " + ts + ", TIMESTAMP '2000-01-01 00:00:00')";
        }
        return "date_trunc('" + grain.unit() + "', " + ts + ")";
    }

    @Override
    public String binaryCollation(String textExpression) {
        return textExpression + " COLLATE \"C\"";
    }
}

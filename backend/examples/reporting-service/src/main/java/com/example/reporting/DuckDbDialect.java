package com.example.reporting;

import de.jentsch.quasardashboard.sql.SqlDialect;
import de.jentsch.quasardashboard.time.TimeGrain;

/**
 * DuckDB as analytic database. Everything else (quoting, ILIKE, LIMIT/OFFSET, NULLS LAST, IS NOT
 * DISTINCT FROM, binary string order) works with the defaults of {@link SqlDialect}.
 */
public class DuckDbDialect implements SqlDialect {

    @Override
    public String name() {
        return "duckdb";
    }

    @Override
    public boolean supports(String databaseProductName) {
        return "DuckDB".equalsIgnoreCase(databaseProductName);
    }

    @Override
    public String timeGrain(String expression, TimeGrain grain) {
        String ts = "CAST(" + expression + " AS TIMESTAMP)";
        if (grain.minuteBucket() > 0) {
            return "time_bucket(INTERVAL '" + grain.minuteBucket() + " minutes', " + ts + ", TIMESTAMP '2000-01-01 00:00:00')";
        }
        return "date_trunc('" + grain.unit() + "', " + ts + ")";
    }

    @Override
    public String toDouble(String expression) {
        return "CAST(" + expression + " AS DOUBLE)";
    }
}

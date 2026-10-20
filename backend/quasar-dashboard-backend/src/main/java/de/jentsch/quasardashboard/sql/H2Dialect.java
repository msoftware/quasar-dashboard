package de.jentsch.quasardashboard.sql;

import de.jentsch.quasardashboard.time.TimeGrain;

/**
 * H2 2.x. Text comparisons use H2's default (code point) collation. Saved metric expressions are
 * written unquoted; use {@code DATABASE_TO_LOWER=TRUE} so they resolve lower case column names.
 */
public class H2Dialect implements SqlDialect {

    private static final String EPOCH = "TIMESTAMP '2000-01-01 00:00:00'";

    @Override
    public String name() {
        return "h2";
    }

    @Override
    public boolean supports(String databaseProductName) {
        return "H2".equalsIgnoreCase(databaseProductName);
    }

    @Override
    public String timeGrain(String expression, TimeGrain grain) {
        String ts = "CAST(" + expression + " AS TIMESTAMP)";
        if (grain.minuteBucket() > 0) {
            int size = grain.minuteBucket();
            return "DATEADD(MINUTE, CAST(FLOOR(DATEDIFF(MINUTE, " + EPOCH + ", " + ts + ") / " + size + ".0) AS BIGINT) * "
                    + size + ", " + EPOCH + ")";
        }
        // ISO_WEEK: weeks start on Monday (WEEK depends on the locale)
        String field = grain == TimeGrain.WEEK ? "ISO_WEEK" : grain.unit().toUpperCase(java.util.Locale.ROOT);
        return "DATE_TRUNC('" + field + "', " + ts + ")";
    }
}

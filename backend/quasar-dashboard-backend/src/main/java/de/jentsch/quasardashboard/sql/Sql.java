package de.jentsch.quasardashboard.sql;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

/** A SQL statement with positional parameters and a readable form with inlined literals. */
public record Sql(String text, List<Object> params) {

    private static final DateTimeFormatter TS = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    public Sql {
        // not List.copyOf: NULL parameters are allowed
        params = java.util.Collections.unmodifiableList(new ArrayList<>(params));
    }

    /** Escapes {@code %}, {@code _} and the escape character itself for {@code LIKE ? ESCAPE '\'}. */
    public static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    /**
     * Readable SQL for the "Query" tab: parameters are inlined as literals (display only, never
     * executed).
     */
    public String display() {
        StringBuilder out = new StringBuilder();
        int param = 0;
        boolean inString = false;
        boolean inIdentifier = false;
        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            if (ch == '\'' && !inIdentifier) inString = !inString;
            else if (ch == '"' && !inString) inIdentifier = !inIdentifier;
            if (ch == '?' && !inString && !inIdentifier && param < params.size()) {
                out.append(literal(params.get(param++)));
            } else {
                out.append(ch);
            }
        }
        return out.toString();
    }

    static String literal(Object value) {
        if (value == null) return "NULL";
        if (value instanceof Number || value instanceof Boolean) {
            return value instanceof BigDecimal d ? d.toPlainString() : value.toString().toUpperCase(java.util.Locale.ROOT);
        }
        if (value instanceof LocalDateTime t) return "'" + TS.format(t) + "'";
        if (value instanceof LocalDate d) return "'" + d + "'";
        if (value instanceof Instant t) return "'" + TS.format(LocalDateTime.ofInstant(t, ZoneOffset.UTC)) + "'";
        return "'" + value.toString().replace("'", "''") + "'";
    }

    /** Mutable builder that keeps text and parameters in sync. */
    public static final class Builder {
        private final StringBuilder text = new StringBuilder();
        private final List<Object> params = new ArrayList<>();

        public Builder append(String sql) {
            text.append(sql);
            return this;
        }

        public Builder append(String sql, Object... values) {
            text.append(sql);
            params.addAll(java.util.Arrays.asList(values));
            return this;
        }

        public Builder append(Sql sql) {
            text.append(sql.text());
            params.addAll(sql.params());
            return this;
        }

        public boolean isEmpty() {
            return text.isEmpty();
        }

        public Sql build() {
            return new Sql(text.toString(), params);
        }
    }
}

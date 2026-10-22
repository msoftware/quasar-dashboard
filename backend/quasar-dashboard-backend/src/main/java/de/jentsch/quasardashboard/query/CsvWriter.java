package de.jentsch.quasardashboard.query;

import de.jentsch.quasardashboard.model.Models;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * RFC-4180 CSV: comma separated, CRLF line endings, header row with {@code colnames}, fields with
 * commas, quotes, line breaks or surrounding blanks quoted, temporal values as ISO-8601.
 */
public final class CsvWriter {

    private static final Pattern NEEDS_QUOTES = Pattern.compile("[\",\r\n]");
    private static final DateTimeFormatter ISO =
            DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'").withZone(ZoneOffset.UTC);

    private CsvWriter() {}

    public static String write(QueryResult result) {
        StringBuilder out = new StringBuilder();
        List<String> names = result.colnames();
        for (int i = 0; i < names.size(); i++) {
            if (i > 0) out.append(',');
            out.append(cell(names.get(i), false));
        }
        out.append("\r\n");
        for (Map<String, Object> row : result.data()) {
            for (int i = 0; i < names.size(); i++) {
                if (i > 0) out.append(',');
                out.append(cell(row.get(names.get(i)), result.coltypes().get(i) == Models.TEMPORAL));
            }
            out.append("\r\n");
        }
        return out.toString();
    }

    /** First characters that make spreadsheets evaluate a cell. */
    private static final String FORMULA_START = "=+-@\t\r";

    static String cell(Object value, boolean temporal) {
        if (value == null) return "";
        String text = temporal && value instanceof Number n ? ISO.format(Instant.ofEpochMilli(n.longValue())) : text(value);
        // spreadsheets run text starting with = + - @ tab or CR as a formula (CSV injection); numbers stay numbers
        if (value instanceof String && !text.isEmpty() && FORMULA_START.indexOf(text.charAt(0)) >= 0) text = "'" + text;
        boolean quote = NEEDS_QUOTES.matcher(text).find() || !text.equals(text.strip());
        return quote ? '"' + text.replace("\"", "\"\"") + '"' : text;
    }

    /** JavaScript-like number formatting ({@code 1.0E7 → 10000000}). */
    static String text(Object value) {
        if (value instanceof Double d) {
            double abs = Math.abs(d);
            if (abs >= 1e-6 && abs < 1e21) return BigDecimal.valueOf(d).stripTrailingZeros().toPlainString();
        }
        return value.toString();
    }
}

package de.jentsch.quasardashboard.time;

import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Time range grammar, identical to the client and the mock backend
 * ({@code packages/mock-backend/src/shared/time-range.ts}).
 *
 * <ul>
 *   <li>{@code No filter} (also empty / {@code null})
 *   <li>{@code Last day|week|month|quarter|year}
 *   <li>{@code Last <n> <unit>}, {@code Next <n> <unit>}
 *   <li>{@code <since> : <until>}; each side is ISO-8601, {@code today}, {@code now}, {@code <n> <unit>
 *       ago}, {@code <n> <unit> later} or empty (open)
 * </ul>
 *
 * Intervals are half-open {@code [since, until)}, everything is UTC. Sub-day units are relative to
 * {@code now}, all other units to {@code today} (UTC midnight of {@code now}).
 */
public final class TimeRange {

    public static final String NO_FILTER = "No filter";

    /** Resolved bounds; {@code null} means open. */
    public record Bounds(Instant since, Instant until) {

        public static final Bounds OPEN = new Bounds(null, null);

        public boolean isOpen() {
            return since == null && until == null;
        }
    }

    enum Unit {
        SECOND(ChronoUnit.SECONDS, true),
        MINUTE(ChronoUnit.MINUTES, true),
        HOUR(ChronoUnit.HOURS, true),
        DAY(ChronoUnit.DAYS, false),
        WEEK(ChronoUnit.WEEKS, false),
        MONTH(ChronoUnit.MONTHS, false),
        QUARTER(null, false),
        YEAR(ChronoUnit.YEARS, false);

        final ChronoUnit chrono;
        final boolean subDay;

        Unit(ChronoUnit chrono, boolean subDay) {
            this.chrono = chrono;
            this.subDay = subDay;
        }
    }

    private static final Map<String, Unit> UNIT_ALIASES = Map.ofEntries(
            Map.entry("s", Unit.SECOND),
            Map.entry("sec", Unit.SECOND),
            Map.entry("second", Unit.SECOND),
            Map.entry("seconds", Unit.SECOND),
            Map.entry("min", Unit.MINUTE),
            Map.entry("minute", Unit.MINUTE),
            Map.entry("minutes", Unit.MINUTE),
            Map.entry("h", Unit.HOUR),
            Map.entry("hour", Unit.HOUR),
            Map.entry("hours", Unit.HOUR),
            Map.entry("d", Unit.DAY),
            Map.entry("day", Unit.DAY),
            Map.entry("days", Unit.DAY),
            Map.entry("w", Unit.WEEK),
            Map.entry("week", Unit.WEEK),
            Map.entry("weeks", Unit.WEEK),
            Map.entry("month", Unit.MONTH),
            Map.entry("months", Unit.MONTH),
            Map.entry("quarter", Unit.QUARTER),
            Map.entry("quarters", Unit.QUARTER),
            Map.entry("y", Unit.YEAR),
            Map.entry("year", Unit.YEAR),
            Map.entry("years", Unit.YEAR));

    private static final Pattern RANGE_SEPARATOR = Pattern.compile("(?:^|\\s):(?:\\s|$)");
    private static final Pattern RELATIVE =
            Pattern.compile("^(last|next)\\s+(?:(\\d+)\\s+)?([a-z]+)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern AGO = Pattern.compile("^(\\d+)\\s+([a-z]+)\\s+(ago|later)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern ISO = Pattern.compile(
            "^(\\d{4})-(\\d{2})-(\\d{2})(?:[T ](\\d{2}):(\\d{2})(?::(\\d{2})(?:\\.(\\d{1,3}))?)?(Z|[+-]\\d{2}:?\\d{2})?)?$",
            Pattern.CASE_INSENSITIVE);

    private TimeRange() {}

    /** {@code true} for {@code null}, blank and {@code "No filter"} (case insensitive). */
    public static boolean isNoFilter(String expression) {
        return expression == null || expression.isBlank() || expression.trim().equalsIgnoreCase(NO_FILTER);
    }

    /**
     * Resolves an expression to {@code [since, until)}.
     *
     * @throws TimeRangeException for expressions outside the grammar
     */
    public static Bounds parse(String expression, Instant now) {
        if (isNoFilter(expression)) return Bounds.OPEN;
        String s = expression.trim();
        Matcher separator = RANGE_SEPARATOR.matcher(s);
        if (separator.find()) {
            int idx = separator.start() + separator.group().indexOf(':');
            Instant since = parseSide(s.substring(0, idx), now, s);
            Instant until = parseSide(s.substring(idx + 1), now, s);
            if (since != null && until != null && since.isAfter(until)) throw new TimeRangeException(s);
            return new Bounds(since, until);
        }
        Matcher rel = RELATIVE.matcher(s);
        if (rel.matches()) {
            Unit unit = unit(rel.group(3), s);
            long n = rel.group(2) == null ? 1 : parseCount(rel.group(2), s);
            if (n <= 0) throw new TimeRangeException(s);
            Instant anchor = anchor(unit, now);
            return rel.group(1).equalsIgnoreCase("last")
                    ? new Bounds(add(anchor, -n, unit), anchor)
                    : new Bounds(anchor, add(anchor, n, unit));
        }
        // a single timestamp without separator is not part of the grammar
        throw new TimeRangeException(s);
    }

    /** {@code true} if the expression is valid according to the grammar. */
    public static boolean isValid(String expression, Instant now) {
        try {
            parse(expression, now);
            return true;
        } catch (TimeRangeException e) {
            return false;
        }
    }

    /** UTC midnight of the given instant. */
    public static Instant startOfDay(Instant instant) {
        return instant.atZone(ZoneOffset.UTC).toLocalDate().atStartOfDay(ZoneOffset.UTC).toInstant();
    }

    /**
     * Parses an ISO-8601 date or date-time as accepted by the grammar. Date-only values and
     * date-times without offset are UTC. Returns {@code null} for other strings.
     */
    public static Instant parseIso(String raw) {
        Matcher m = ISO.matcher(raw.trim());
        if (!m.matches()) return null;
        try {
            LocalDate date = LocalDate.of(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)), Integer.parseInt(m.group(3)));
            if (m.group(4) == null) return date.atStartOfDay(ZoneOffset.UTC).toInstant();
            int seconds = m.group(6) == null ? 0 : Integer.parseInt(m.group(6));
            int millis = m.group(7) == null ? 0 : Integer.parseInt((m.group(7) + "00").substring(0, 3));
            LocalDateTime local = date.atTime(Integer.parseInt(m.group(4)), Integer.parseInt(m.group(5)), seconds, millis * 1_000_000);
            ZoneOffset offset = m.group(8) == null || m.group(8).equalsIgnoreCase("Z")
                    ? ZoneOffset.UTC
                    : ZoneOffset.of(m.group(8).length() == 5 ? m.group(8).substring(0, 3) + ":" + m.group(8).substring(3) : m.group(8));
            return local.toInstant(offset);
        } catch (DateTimeException | NumberFormatException e) {
            return null;
        }
    }

    private static Instant parseSide(String raw, Instant now, String original) {
        String s = raw.trim();
        if (s.isEmpty()) return null;
        String lower = s.toLowerCase(Locale.ROOT);
        if (lower.equals("now")) return now;
        if (lower.equals("today")) return startOfDay(now);
        Matcher ago = AGO.matcher(s);
        if (ago.matches()) {
            Unit unit = unit(ago.group(2), original);
            long n = parseCount(ago.group(1), original);
            return add(anchor(unit, now), ago.group(3).equalsIgnoreCase("ago") ? -n : n, unit);
        }
        Instant iso = parseIso(s);
        if (iso != null) return iso;
        throw new TimeRangeException(original);
    }

    private static long parseCount(String digits, String original) {
        try {
            return Long.parseLong(digits);
        } catch (NumberFormatException e) {
            throw new TimeRangeException(original);
        }
    }

    private static Unit unit(String raw, String original) {
        Unit unit = UNIT_ALIASES.get(raw.trim().toLowerCase(Locale.ROOT));
        if (unit == null) throw new TimeRangeException(original);
        return unit;
    }

    private static Instant anchor(Unit unit, Instant now) {
        return unit.subDay ? now : startOfDay(now);
    }

    /** Adds {@code n} units in UTC; months, quarters and years clamp to the end of the month. */
    static Instant add(Instant instant, long n, Unit unit) {
        ZonedDateTime t = instant.atZone(ZoneOffset.UTC);
        return switch (unit) {
            case QUARTER -> t.plusMonths(n * 3).toInstant();
            case YEAR -> t.plusMonths(n * 12).toInstant();
            default -> t.plus(n, unit.chrono).toInstant();
        };
    }
}

package de.jentsch.quasardashboard.metadata;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;

/** Metadata timestamps are stored as UTC wall time and returned as ISO-8601 with milliseconds. */
public final class Timestamps {

    private static final DateTimeFormatter ISO = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'");

    private Timestamps() {}

    public static LocalDateTime toDb(Instant instant) {
        return LocalDateTime.ofInstant(instant, ZoneOffset.UTC);
    }

    /** {@code 2026-06-29T12:00:00.000Z} (as JavaScript's {@code toISOString()}). */
    public static String iso(LocalDateTime utc) {
        return utc == null ? null : ISO.format(utc);
    }

    public static String iso(Instant instant) {
        return iso(toDb(instant));
    }
}

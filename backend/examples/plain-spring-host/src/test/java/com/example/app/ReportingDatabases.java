package com.example.app;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.util.Map;
import java.util.UUID;

/** Reporting databases for the tests, as overrides of {@code dashboard.properties}. */
final class ReportingDatabases {

    private ReportingDatabases() {}

    /**
     * A fresh H2 database in memory, so test classes in one JVM do not see each other's data. It
     * lives until the JVM ends ({@code DB_CLOSE_DELAY}); a second start with the same map is a
     * restart on the same database.
     */
    static Map<String, Object> freshH2() {
        return Map.of("bi.datasource.url", "jdbc:h2:mem:bi-" + UUID.randomUUID() + ";DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1");
    }

    /** A real PostgreSQL (embedded binaries, no Docker). */
    static Map<String, Object> of(EmbeddedPostgres postgres) {
        return Map.of(
                "bi.datasource.url", postgres.getJdbcUrl("postgres", "postgres"),
                "bi.datasource.username", "postgres",
                "bi.datasource.password", "");
    }
}

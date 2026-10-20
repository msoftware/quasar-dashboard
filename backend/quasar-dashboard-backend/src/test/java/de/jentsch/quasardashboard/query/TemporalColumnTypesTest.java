package de.jentsch.quasardashboard.query;

import static org.assertj.core.api.Assertions.assertThat;

import de.jentsch.quasardashboard.model.Models;
import de.jentsch.quasardashboard.model.Models.DatabaseRef;
import de.jentsch.quasardashboard.model.Models.Dataset;
import de.jentsch.quasardashboard.model.Models.DatasetColumn;
import de.jentsch.quasardashboard.sql.H2Dialect;
import de.jentsch.quasardashboard.sql.PostgresDialect;
import de.jentsch.quasardashboard.sql.SqlDialect;
import de.jentsch.quasardashboard.support.EmbeddedPostgresDatabase;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;
import tools.jackson.databind.json.JsonMapper;

/**
 * Temporal column types beyond {@code TIMESTAMP}: {@code timestamptz} / {@code TIMESTAMP WITH TIME
 * ZONE} and {@code DATE}, read as raw values and bucketed by a time grain (session in UTC).
 */
class TemporalColumnTypesTest {

    private static final JsonMapper MAPPER = JsonMapper.builder().build();
    private static final Instant NOW = Instant.parse("2026-06-30T00:00:00Z");

    private static final Dataset EVENTS = new Dataset(1, "qd_events", null, new DatabaseRef(1, "db"), null, "at",
            List.of(new DatasetColumn(1, "at", null, "TIMESTAMPTZ", Models.TEMPORAL, true, true, true, null),
                    new DatasetColumn(2, "day", null, "DATE", Models.TEMPORAL, true, true, true, null)),
            List.of(), "2026-01-01T00:00:00.000Z");

    private static List<Map<String, Object>> run(SingleConnectionDataSource ds, SqlDialect dialect, String query) {
        CompiledQuery compiled = QueryCompiler.compile(EVENTS, QueryObject.parse(MAPPER.readTree(query)), "full", dialect, NOW);
        return new QueryExecutor().execute(compiled, ds, "full", NOW).data();
    }

    private static void check(SingleConnectionDataSource ds, SqlDialect dialect, String offsetType) {
        JdbcTemplate jdbc = new JdbcTemplate(ds);
        jdbc.execute("DROP TABLE IF EXISTS qd_events");
        jdbc.execute("CREATE TABLE qd_events (\"at\" " + offsetType + ", \"day\" DATE)");
        jdbc.execute("INSERT INTO qd_events VALUES (TIMESTAMP WITH TIME ZONE '2026-03-28 23:30:00+00', DATE '2026-03-28'), "
                + "(TIMESTAMP WITH TIME ZONE '2026-03-29 02:30:00+02', DATE '2026-03-29')");

        assertThat(run(ds, dialect, "{\"columns\":[\"at\",\"day\"],\"metrics\":null}")).containsExactlyInAnyOrder(
                Map.of("at", Instant.parse("2026-03-28T23:30:00Z").toEpochMilli(), "day", Instant.parse("2026-03-28T00:00:00Z").toEpochMilli()),
                Map.of("at", Instant.parse("2026-03-29T00:30:00Z").toEpochMilli(), "day", Instant.parse("2026-03-29T00:00:00Z").toEpochMilli()));
        assertThat(run(ds, dialect, """
                {"columns":["at"],"metrics":[{"expressionType":"SIMPLE","aggregate":"COUNT","column":null,"label":"n"}],
                 "time_grain":"P1D","time_range":"2026-03-29 : 2026-03-30"}"""))
                .containsExactly(Map.of("at", Instant.parse("2026-03-29T00:00:00Z").toEpochMilli(), "n", 1L));
    }

    @Test
    void postgresTimestamptzAndDate() {
        String url = EmbeddedPostgresDatabase.server().getJdbcUrl("postgres", "postgres");
        SingleConnectionDataSource ds = new SingleConnectionDataSource(url, "postgres", "", true);
        try {
            new JdbcTemplate(ds).execute("SET TIME ZONE 'UTC'");
            check(ds, new PostgresDialect(), "TIMESTAMPTZ");
        } finally {
            ds.destroy();
        }
    }

    @Test
    void h2TimestampWithTimeZoneAndDate() {
        SingleConnectionDataSource ds = new SingleConnectionDataSource("jdbc:h2:mem:temporal;DATABASE_TO_LOWER=TRUE", "sa", "", true);
        try {
            check(ds, new H2Dialect(), "TIMESTAMP WITH TIME ZONE");
        } finally {
            ds.destroy();
        }
    }

    @Test
    void recognizesOffsetTypeNames() {
        assertThat(QueryExecutor.withOffset("timestamptz")).isTrue();
        assertThat(QueryExecutor.withOffset("TIMESTAMP WITH TIME ZONE")).isTrue();
        assertThat(QueryExecutor.withOffset("timestamp")).isFalse();
        assertThat(QueryExecutor.withOffset(null)).isFalse();
    }
}

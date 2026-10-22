package de.jentsch.quasardashboard.query;

import static org.assertj.core.api.Assertions.assertThat;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import de.jentsch.quasardashboard.model.Models;
import de.jentsch.quasardashboard.model.Models.DatabaseRef;
import de.jentsch.quasardashboard.model.Models.Dataset;
import de.jentsch.quasardashboard.model.Models.DatasetColumn;
import de.jentsch.quasardashboard.sql.H2Dialect;
import de.jentsch.quasardashboard.sql.Sql;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;
import tools.jackson.databind.json.JsonMapper;

/** Execution against H2, mapping of JDBC values and CSV cells. */
class QueryExecutorTest {

    private static final JsonMapper MAPPER = JsonMapper.builder().build();
    private static final Instant NOW = Instant.parse("2026-06-30T00:00:00Z");

    private static final Dataset NOTES = new Dataset(1, "qd_notes", null, new DatabaseRef(1, "db"), null, null,
            List.of(new DatasetColumn(1, "body", null, "CLOB", Models.STRING, false, true, true, null),
                    new DatasetColumn(2, "n", null, "INTEGER", Models.NUMERIC, false, true, true, null)),
            List.of(), "2026-01-01T00:00:00.000Z");

    private SingleConnectionDataSource ds;

    @BeforeEach
    void createTable() {
        ds = new SingleConnectionDataSource("jdbc:h2:mem:" + UUID.randomUUID() + ";DATABASE_TO_LOWER=TRUE", "sa", "", true);
        JdbcTemplate jdbc = new JdbcTemplate(ds);
        jdbc.execute("CREATE TABLE qd_notes (\"body\" CLOB, \"n\" INTEGER)");
        jdbc.execute("INSERT INTO qd_notes VALUES ('first note', 1), ('second note', 2)");
    }

    @AfterEach
    void close() {
        ds.destroy();
    }

    private static CompiledQuery compile(String query) {
        return QueryCompiler.compile(NOTES, QueryObject.parse(MAPPER.readTree(query)), "full", new H2Dialect(), NOW);
    }

    @Test
    void readsClobColumnsAsStrings() {
        QueryResult result = new QueryExecutor().execute(compile("{\"columns\":[\"body\",\"n\"],\"metrics\":null,\"orderby\":[[\"n\",true]]}"),
                ds, "full", NOW);
        assertThat(result.data()).containsExactly(Map.of("body", "first note", "n", 1L), Map.of("body", "second note", "n", 2L));
        assertThat(new JdbcTemplate(ds).query("SELECT \"body\" FROM qd_notes WHERE \"n\" = 2",
                (rs, i) -> QueryExecutor.readValue(rs, 1, Models.STRING))).containsExactly("second note");
    }

    @Test
    void logsTheQueryAtDebugLevel() {
        Logger logger = (Logger) LoggerFactory.getLogger(QueryExecutor.class);
        Level previous = logger.getLevel();
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        logger.setLevel(Level.DEBUG);
        try {
            new QueryExecutor().execute(compile("{\"columns\":[\"n\"],\"metrics\":null,\"filters\":[{\"col\":\"n\",\"op\":\">\",\"val\":1}]}"),
                    ds, "full", NOW);
        } finally {
            logger.setLevel(previous);
            logger.detachAppender(appender);
        }
        assertThat(appender.list).extracting(ILoggingEvent::getFormattedMessage)
                .containsExactly("Chart data query: SELECT \"n\" FROM \"qd_notes\" WHERE (\"n\" > 1) LIMIT 50000");
    }

    @Test
    void skipsExecutionForQueryTextAndConstantRows() {
        QueryResult text = new QueryExecutor().execute(compile("{\"columns\":[\"n\"],\"metrics\":null}"), null, "query", NOW);
        assertThat(text.rowcount()).isZero();
        assertThat(text.query()).isEqualTo("SELECT \"n\" FROM \"qd_notes\" LIMIT 50000");
        CompiledQuery constant = new CompiledQuery(List.of(), List.of(), List.of(), new Sql("", List.of()), null, true, 0, 0, List.of(),
                List.of(), null, null);
        assertThat(new QueryExecutor().execute(constant, null, "full", NOW).data()).isEmpty();
        CompiledQuery offset = new CompiledQuery(List.of(), List.of(), List.of(), new Sql("", List.of()), null, true, null, 3, List.of(),
                List.of(), null, null);
        assertThat(new QueryExecutor().execute(offset, null, "full", NOW).data()).isEmpty();
    }

    @Test
    void roundsTheTimeoutUpToWholeSeconds() {
        assertThat(new QueryExecutor().timeoutSeconds()).isZero();
        assertThat(new QueryExecutor(null).timeoutSeconds()).isZero();
        assertThat(new QueryExecutor(java.time.Duration.ZERO).timeoutSeconds()).isZero();
        assertThat(new QueryExecutor(java.time.Duration.ofSeconds(-5)).timeoutSeconds()).isZero();
        assertThat(new QueryExecutor(java.time.Duration.ofMillis(1)).timeoutSeconds()).isEqualTo(1);
        assertThat(new QueryExecutor(java.time.Duration.ofMillis(1500)).timeoutSeconds()).isEqualTo(2);
        assertThat(new QueryExecutor(java.time.Duration.ofSeconds(30)).timeoutSeconds()).isEqualTo(30);
    }

    @Test
    void normalizesRemainingJavaTypes() {
        assertThat(QueryExecutor.normalize((byte) 4, Models.NUMERIC)).isEqualTo(4L);
        assertThat(QueryExecutor.normalize(Long.MAX_VALUE, Models.NUMERIC)).isEqualTo(Long.MAX_VALUE);
        assertThat(QueryExecutor.normalize(new BigDecimal("1E+20"), Models.NUMERIC)).isEqualTo(1.0E20);
        assertThat(QueryExecutor.normalize(new BigDecimal("-12000"), Models.NUMERIC)).isEqualTo(-12000L);
        assertThat(QueryExecutor.normalize(Double.POSITIVE_INFINITY, Models.NUMERIC)).isNull();
        assertThat(QueryExecutor.normalize(1.0E17, Models.NUMERIC)).isEqualTo(1.0E17);
        assertThat(QueryExecutor.normalize(-3.0, Models.NUMERIC)).isEqualTo(-3L);
        assertThat(QueryExecutor.normalize(true, Models.BOOLEAN)).isEqualTo(true);
        UUID id = UUID.fromString("00000000-0000-0000-0000-000000000001");
        assertThat(QueryExecutor.normalize(id, Models.NUMERIC)).isEqualTo(id.toString());
    }

    @Test
    void formatsCsvCellsOfAllKinds() {
        assertThat(CsvWriter.cell("2026-06-30", true)).isEqualTo("2026-06-30");
        assertThat(CsvWriter.cell(null, true)).isEmpty();
        assertThat(CsvWriter.cell("line\nbreak", false)).isEqualTo("\"line\nbreak\"");
        assertThat(CsvWriter.cell("trailing ", false)).isEqualTo("\"trailing \"");
        assertThat(CsvWriter.text(1.0E21)).isEqualTo("1.0E21");
        assertThat(CsvWriter.text(-2.5)).isEqualTo("-2.5");
        assertThat(CsvWriter.text(7L)).isEqualTo("7");
    }
}

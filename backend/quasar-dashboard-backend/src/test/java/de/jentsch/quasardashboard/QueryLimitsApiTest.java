package de.jentsch.quasardashboard;

import static org.assertj.core.api.Assertions.assertThat;

import de.jentsch.quasardashboard.metadata.DatasetRepository;
import de.jentsch.quasardashboard.metadata.DatasetRepository.ColumnDefinition;
import de.jentsch.quasardashboard.metadata.DatasetRepository.DatasetDefinition;
import de.jentsch.quasardashboard.metadata.DatasetRepository.MetricDefinition;
import de.jentsch.quasardashboard.model.Models;
import de.jentsch.quasardashboard.query.QueryExecutor;
import de.jentsch.quasardashboard.service.DatasetService;
import de.jentsch.quasardashboard.sql.SqlDialects;
import de.jentsch.quasardashboard.support.ApiTest;
import de.jentsch.quasardashboard.web.Responses;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DelegatingDataSource;
import org.springframework.test.context.TestPropertySource;
import tools.jackson.databind.json.JsonMapper;

/**
 * The configurable limits of chart data queries: row limit (also for a missing {@code row_limit}),
 * rows per cache entry, statement timeout (queries and column values) and the database error message.
 */
@TestPropertySource(properties = {
    "quasar-dashboard.query.max-row-limit=100",
    "quasar-dashboard.query.timeout=1s",
    "quasar-dashboard.cache.max-rows-per-entry=5",
    "quasar-dashboard.expose-database-errors=true"
})
class QueryLimitsApiTest extends ApiTest {

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    DatasetRepository datasets;

    @Autowired
    DataSource dataSource;

    @Autowired
    SqlDialects dialects;

    @Autowired
    @Qualifier("quasarDashboardJsonMapper")
    JsonMapper mapper;

    /** Records the query timeout of every statement created on the wrapped data source. */
    private static final class RecordingDataSource extends DelegatingDataSource {

        final List<Integer> timeouts = new CopyOnWriteArrayList<>();

        RecordingDataSource(DataSource target) {
            super(target);
        }

        @Override
        public Connection getConnection() throws SQLException {
            Connection target = super.getConnection();
            return (Connection) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[] {Connection.class}, (proxy, method, args) -> {
                Object result = call(method, target, args);
                return result instanceof Statement statement ? recording(statement) : result;
            });
        }

        private Statement recording(Statement target) {
            Class<?> type = target instanceof PreparedStatement ? PreparedStatement.class : Statement.class;
            return (Statement) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[] {type}, (proxy, method, args) -> {
                if ("setQueryTimeout".equals(method.getName())) timeouts.add((Integer) args[0]);
                return call(method, target, args);
            });
        }

        private static Object call(Method method, Object target, Object[] args) throws Throwable {
            try {
                return method.invoke(target, args);
            } catch (InvocationTargetException e) {
                throw e.getCause();
            }
        }
    }

    private static Map<String, Object> context(Map<String, Object> query) {
        return Map.of(
                "datasource", Map.of("id", 1, "type", "table"),
                "queries", List.of(query),
                "result_format", "json",
                "result_type", "full");
    }

    private static Map<String, Object> raw(Object rowLimit) {
        Map<String, Object> q = new HashMap<>(Map.of("columns", List.of("order_id"), "filters", List.of()));
        q.put("metrics", null);
        q.put("row_limit", rowLimit);
        return q;
    }

    private long registerDataset(String table, String metricExpression) {
        datasets.insert(new DatasetDefinition(null, 1, table, null, null, null,
                List.of(ColumnDefinition.of("n", "BIGINT", Models.NUMERIC)),
                List.of(new MetricDefinition("total", null, metricExpression, null, null)),
                Instant.parse("2026-01-01T00:00:00Z")));
        return get("/dataset/" + q(Map.of("order_column", "id", "order_direction", "desc"))).body().get("ids").get(0).longValue();
    }

    @Test
    void appliesTheMaximumRowLimitAlsoWithoutRowLimit() {
        Response missing = post("/chart/data", context(raw(null)));
        assertThat(missing.status()).isEqualTo(200);
        assertThat(missing.body().get("result").get(0).get("data")).hasSize(100);
        assertThat(missing.body().get("result").get(0).get("query").stringValue()).endsWith("LIMIT 100");
        Response tooHigh = post("/chart/data", context(raw(101)));
        assertThat(tooHigh.status()).isEqualTo(422);
        assertThat(tooHigh.body().get("message").stringValue()).isEqualTo("row_limit must be between 0 and 100");
    }

    @Test
    void cachesOnlySmallResults() {
        Map<String, Object> small = Map.of("columns", List.of("region"), "metrics", List.of("count"), "filters", List.of());
        post("/chart/data", context(small));
        assertThat(post("/chart/data", context(small)).body().get("result").get(0).get("is_cached").booleanValue()).isTrue();
        post("/chart/data", context(raw(10)));
        assertThat(post("/chart/data", context(raw(10))).body().get("result").get(0).get("is_cached").booleanValue()).isFalse();
    }

    @Test
    void exposesTheDatabaseMessageWhenConfigured() {
        long id = registerDataset("sales", "SUM(no_such_column)");
        Map<String, Object> ctx = new HashMap<>(context(Map.of("columns", List.of(), "metrics", List.of("total"), "filters", List.of())));
        ctx.put("datasource", Map.of("id", id, "type", "table"));
        Response res = post("/chart/data", ctx);
        assertThat(res.status()).isEqualTo(500);
        assertThat(res.body().get("message").stringValue()).startsWith("Database error: ").containsIgnoringCase("no_such_column");
    }

    @Test
    void cancelsQueriesThatExceedTheTimeout() {
        // billions of generated rows: far longer than the time limit of one second
        jdbc.execute("CREATE VIEW IF NOT EXISTS qd_slow AS SELECT \"X\" AS n FROM SYSTEM_RANGE(1, 4000000000)");
        try {
            long id = registerDataset("qd_slow", "SUM(n)");
            Map<String, Object> ctx = new HashMap<>(context(Map.of("columns", List.of(), "metrics", List.of("total"), "filters", List.of())));
            ctx.put("datasource", Map.of("id", id, "type", "table"));
            long started = System.nanoTime();
            Response res = post("/chart/data", ctx);
            assertThat(res.status()).isEqualTo(504);
            assertThat(res.body().get("errors").get(0).get("error_type").stringValue()).isEqualTo("BACKEND_TIMEOUT_ERROR");
            assertThat(res.body().get("message").stringValue()).startsWith("The query took too long and was cancelled");
            assertThat((System.nanoTime() - started) / 1_000_000).isLessThan(20_000);
        } finally {
            jdbc.execute("DROP VIEW IF EXISTS qd_slow");
        }
    }

    /**
     * The value list of a filter reads analytics data too and gets the same time limit. Proven on
     * the statements themselves: a query through HTTP would not tell on H2, where a time limit
     * stays on the connection once any statement has set it.
     */
    @Test
    void columnValuesRunWithTheTimeLimitOfTheExecutor() {
        RecordingDataSource recording = new RecordingDataSource(dataSource);
        DatasetService service = new DatasetService(datasets, database -> recording, dialects,
                new QueryExecutor(Duration.ofSeconds(7)), mapper, Clock.systemUTC());

        Responses.ColumnValues values = service.columnValues(1, "region", null, null, null);

        assertThat(values.result()).isNotEmpty();
        // the values and their count: two statements, both limited
        assertThat(recording.timeouts).containsExactly(7, 7);
    }

    /** Over HTTP: 504 with the error type of a time limit. */
    @Test
    void cancelsColumnValuesThatExceedTheTimeout() {
        jdbc.execute("CREATE VIEW IF NOT EXISTS qd_slow AS SELECT \"X\" AS n FROM SYSTEM_RANGE(1, 4000000000)");
        try {
            long id = registerDataset("qd_slow", "SUM(n)");
            long started = System.nanoTime();
            Response res = get("/dataset/" + id + "/column/n/values");
            assertThat(res.status()).isEqualTo(504);
            assertThat(res.body().get("errors").get(0).get("error_type").stringValue()).isEqualTo("BACKEND_TIMEOUT_ERROR");
            assertThat((System.nanoTime() - started) / 1_000_000).isLessThan(20_000);
        } finally {
            jdbc.execute("DROP VIEW IF EXISTS qd_slow");
        }
    }
}

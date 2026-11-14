package com.example.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import com.example.app.bi.BiCatalog;
import com.example.app.bi.OrderFactsExport;
import com.zaxxer.hikari.HikariDataSource;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.Map;
import javax.sql.DataSource;
import org.junit.AfterClass;
import org.junit.Before;
import org.junit.Test;
import org.springframework.context.ApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The seams between the application and the library, over HTTP against the real server: servlet
 * mapping, hand-wired beans, Liquibase schema, dataset registration, rights, the export and the
 * error format. Subclasses choose the reporting database.
 */
public abstract class AbstractDashboardApiTest {

    private static final String API = "/api/bi/v1";
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final HttpClient HTTP = HttpClient.newHttpClient();

    private static final String REVENUE_BY_REGION = """
            {"datasource": {"id": 1, "type": "table"},
             "queries": [{"columns": ["region"], "metrics": ["revenue", "order_lines"], "orderby": [["revenue", false]]}],
             "result_format": "json", "result_type": "full"}""";
    private static final String REVENUE_EMEA = """
            {"datasource": {"id": 1, "type": "table"},
             "queries": [{"columns": [], "metrics": ["revenue"], "filters": [{"col": "region", "op": "==", "val": "EMEA"}]}],
             "result_format": "json", "result_type": "full"}""";

    private static HostServer host;
    private static String base;

    private OrderService orders;
    private OrderFactsExport export;
    private JdbcTemplate bi;
    private long customer;
    private long firstEmeaLine;

    /** Starts the server; {@code dashboardProperties} override {@code dashboard.properties}. */
    protected static void startHost(Map<String, Object> dashboardProperties) throws Exception {
        host = new HostServer(0, dashboardProperties);
        base = "http://localhost:" + host.port();
    }

    @AfterClass
    public static void stopHost() {
        if (host != null) host.close();
        host = null;
    }

    /** Three live order lines (EMEA 10.50 and 20.25, AMER 5.00) and a cancelled one, exported. */
    @Before
    public void orders() {
        orders = host.application().getBean(OrderService.class);
        export = host.dashboard().getBean(OrderFactsExport.class);
        bi = new JdbcTemplate(host.dashboard().getBean(HikariDataSource.class));
        JdbcTemplate app = new JdbcTemplate(host.application().getBean(DataSource.class));
        app.update("DELETE FROM order_line");
        app.update("DELETE FROM customer");
        bi.update("DELETE FROM qd_dashboard_chart");
        bi.update("DELETE FROM qd_dashboard");
        bi.update("DELETE FROM qd_chart");

        customer = orders.addCustomer("B2B");
        firstEmeaLine = orders.addOrderLine(customer, LocalDateTime.parse("2026-03-01T10:00:00"), "EMEA", new BigDecimal("10.50"));
        orders.addOrderLine(customer, LocalDateTime.parse("2026-03-02T10:00:00"), "EMEA", new BigDecimal("20.25"));
        orders.cancel(orders.addOrderLine(customer, LocalDateTime.parse("2026-03-03T10:00:00"), "EMEA", new BigDecimal("99.00")));
        orders.addOrderLine(customer, LocalDateTime.parse("2026-03-04T10:00:00"), "AMER", new BigDecimal("5.00"));
        assertEquals(3, export.run());
    }

    // ---- helpers -------------------------------------------------------------------------------

    /** Sends a request as {@code user} (password = name, see {@code AppLogin}); {@code null} = anonymous. */
    private static HttpResponse<String> send(String method, String path, String user, String body) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(base + path))
                .method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body));
        if (body != null) request.header("Content-Type", "application/json");
        if (user != null) request.header("Authorization", basic(user, user));
        return HTTP.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static String basic(String user, String password) {
        return "Basic " + Base64.getEncoder().encodeToString((user + ":" + password).getBytes(StandardCharsets.UTF_8));
    }

    private static int status(String method, String path, String user, String body) throws Exception {
        return send(method, path, user, body).statusCode();
    }

    /** The first result of a chart data query, sent as a reader. */
    private static JsonNode query(String queryContext) throws Exception {
        HttpResponse<String> response = send("POST", API + "/chart/data", "viewer", queryContext);
        assertEquals(response.body(), 200, response.statusCode());
        return JSON.readTree(response.body()).get("result").get(0);
    }

    private static BigDecimal revenueEmea() throws Exception {
        return query(REVENUE_EMEA).get("data").get(0).get("revenue").decimalValue();
    }

    private static void assertAmount(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual));
    }

    // ---- servlet mapping and wiring ----------------------------------------------------------------

    @Test
    public void theApiOfTheApplicationKeepsWorking() throws Exception {
        HttpResponse<String> response = send("GET", "/api/orders", "clerk", null);
        assertEquals(200, response.statusCode());
        assertEquals("{\"api\":\"orders\",\"orderLines\":3}", response.body());
        assertEquals(401, status("GET", "/api/orders", null, null));
    }

    @Test
    public void servesTheDashboardApiBelowItsOwnMapping() throws Exception {
        JsonNode list = JSON.readTree(send("GET", API + "/dataset/", "viewer", null).body());
        assertEquals(1, list.get("count").intValue());
        assertEquals("order_facts", list.get("result").get(0).get("table_name").stringValue());
        assertEquals("reporting", list.get("result").get(0).get("database").get("database_name").stringValue());

        JsonNode dataset = JSON.readTree(send("GET", API + "/dataset/1", "viewer", null).body()).get("result");
        assertEquals("bi", dataset.get("schema").stringValue());
        assertEquals("order_date", dataset.get("main_dttm_col").stringValue());
        assertEquals(5, dataset.get("columns").size());
        assertEquals(2, dataset.get("metrics").size());

        // without the prefix of dashboard.properties there is nothing
        assertEquals(404, status("GET", "/api/bi/dataset/", "viewer", null));
        assertEquals(404, status("GET", "/api/bi/api/v1/dataset/", "viewer", null));
    }

    @Test
    public void nothingOfTheDashboardLeaksIntoTheApplicationContext() {
        ApplicationContext application = host.application();
        assertEquals(1, application.getBeanNamesForType(DataSource.class).length);
        assertEquals(1, application.getBeanNamesForType(PlatformTransactionManager.class).length);
        assertTrue(application.getBean(PlatformTransactionManager.class) instanceof JpaTransactionManager);
        assertEquals(0, application.getBeanNamesForType(Clock.class).length);
        assertEquals(0, application.getBeanNamesForType(JsonMapper.class).length);
        assertEquals(0, application.getBeanNamesForType(TransactionTemplate.class).length);
        assertEquals(0, application.getBeanNamesForType(OrderFactsExport.class).length);
    }

    @Test
    public void runsWithoutSpringBoot() {
        try {
            Class.forName("org.springframework.boot.SpringApplication");
            throw new AssertionError("Spring Boot is on the classpath: the exclude in build.gradle.kts is missing");
        } catch (ClassNotFoundException expected) {
            // as intended
        }
    }

    // ---- schema and registration -------------------------------------------------------------------

    @Test
    public void liquibaseManagesTheReportingDatabase() {
        assertEquals(Integer.valueOf(2), bi.queryForObject("SELECT COUNT(*) FROM databasechangelog", Integer.class));
        assertEquals(Integer.valueOf(7),
                bi.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_name LIKE 'qd\\_%' ESCAPE '\\'", Integer.class));
        assertEquals(Integer.valueOf(3), bi.queryForObject("SELECT COUNT(*) FROM bi.order_facts", Integer.class));
    }

    @Test
    public void registrationIsIdempotent() {
        host.dashboard().getBean(BiCatalog.class).afterPropertiesSet();
        assertEquals(Integer.valueOf(1), bi.queryForObject("SELECT COUNT(*) FROM qd_database", Integer.class));
        assertEquals(Integer.valueOf(1), bi.queryForObject("SELECT COUNT(*) FROM qd_dataset", Integer.class));
        assertEquals(Integer.valueOf(5), bi.queryForObject("SELECT COUNT(*) FROM qd_dataset_column", Integer.class));
        assertEquals(Integer.valueOf(2), bi.queryForObject("SELECT COUNT(*) FROM qd_dataset_metric", Integer.class));
    }

    // ---- rights ------------------------------------------------------------------------------------

    @Test
    public void whoIsNotLoggedInGetsNothing() throws Exception {
        assertEquals(401, status("GET", API + "/dataset/", null, null));
        assertEquals(401, status("POST", API + "/chart/data", null, REVENUE_BY_REGION));
        // wrong password: refused by the login filter of the application
        HttpRequest wrong = HttpRequest.newBuilder(URI.create(base + API + "/dataset/")).header("Authorization", basic("viewer", "nope")).build();
        assertEquals(401, HTTP.send(wrong, HttpResponse.BodyHandlers.ofString()).statusCode());
    }

    @Test
    public void aLoginWithoutDashboardRoleIsNotEnough() throws Exception {
        assertEquals(403, status("GET", API + "/dataset/", "clerk", null));
        assertEquals(403, status("POST", API + "/chart/data", "clerk", REVENUE_BY_REGION));
    }

    @Test
    public void readersReadAndQueryEditorsChange() throws Exception {
        String dashboard = "{\"dashboard_title\": \"Sales\"}";
        String chart = """
                {"slice_name": "Revenue by region", "viz_type": "bar", "datasource_id": 1, "datasource_type": "table",
                 "params": {"metrics": ["revenue"], "groupby": ["region"]}}""";

        assertEquals(200, status("GET", API + "/dashboard/", "viewer", null));
        assertEquals(200, status("POST", API + "/chart/data", "viewer", REVENUE_BY_REGION));
        assertEquals(403, status("POST", API + "/dashboard/", "viewer", dashboard));
        assertEquals(403, status("POST", API + "/chart/", "viewer", chart));

        HttpResponse<String> created = send("POST", API + "/dashboard/", "editor", dashboard);
        assertEquals(201, created.statusCode());
        long id = JSON.readTree(created.body()).get("id").longValue();
        assertEquals(201, status("POST", API + "/chart/", "editor", chart));

        String renamed = "{\"dashboard_title\": \"Sales 2026\"}";
        assertEquals(403, status("PUT", API + "/dashboard/" + id, "viewer", renamed));
        assertEquals(403, status("DELETE", API + "/dashboard/" + id, "viewer", null));
        assertEquals(200, status("PUT", API + "/dashboard/" + id, "editor", renamed));
        assertEquals("Sales 2026",
                JSON.readTree(send("GET", API + "/dashboard/" + id, "viewer", null).body()).get("result").get("dashboard_title").stringValue());
        assertEquals(200, status("DELETE", API + "/dashboard/" + id, "editor", null));
        assertEquals(404, status("GET", API + "/dashboard/" + id, "viewer", null));
    }

    @Test
    public void onlyTheQueryIsAReadingPost() throws Exception {
        // other spellings of the query path are no way around the editor role: refused, not found or
        // not allowed, but never executed
        for (String path : new String[] {"/chart/data/", "/chart//data", "/chart/data/x", "/chart/Data", "/chart/data;x=1/"}) {
            int status = status("POST", API + path, "viewer", REVENUE_BY_REGION);
            assertTrue("POST " + path + " -> " + status, status >= 400 && status < 500);
        }
        // a write that is addressed like the query stays a write
        assertEquals(403, status("PUT", API + "/chart/data", "viewer", REVENUE_BY_REGION));
    }

    // ---- data: from the entities to the chart --------------------------------------------------------

    @Test
    public void chartDataComesFromTheReportingTable() throws Exception {
        JsonNode result = query(REVENUE_BY_REGION);
        assertEquals(2, result.get("rowcount").intValue());
        JsonNode emea = result.get("data").get(0);
        assertEquals("EMEA", emea.get("region").stringValue());
        assertAmount("30.75", emea.get("revenue").decimalValue());
        assertEquals(2, emea.get("order_lines").intValue());
        JsonNode amer = result.get("data").get(1);
        assertEquals("AMER", amer.get("region").stringValue());
        assertAmount("5", amer.get("revenue").decimalValue());
        assertTrue(result.get("query").stringValue().contains("\"bi\".\"order_facts\""));
    }

    @Test
    public void theDashboardShowsWhatTheApplicationComputes() throws Exception {
        // the number of a QueryDSL query on the entities = the number of the dataset
        BigDecimal expected = orders.revenue("EMEA");
        assertAmount("30.75", expected);
        assertEquals(0, expected.compareTo(revenueEmea()));
    }

    @Test
    public void cancelledOrderLinesLeaveTheReportingTable() throws Exception {
        orders.cancel(firstEmeaLine);
        assertEquals(2, export.run());
        assertAmount("20.25", revenueEmea());
        assertEquals(0, orders.revenue("EMEA").compareTo(revenueEmea()));
    }

    @Test
    public void theExportClearsTheResultCache() throws Exception {
        assertFalse(query(REVENUE_EMEA).get("is_cached").booleanValue());
        assertTrue(query(REVENUE_EMEA).get("is_cached").booleanValue());

        // a new order line reaches the dashboard with the next export, not before
        orders.addOrderLine(customer, LocalDateTime.parse("2026-03-05T10:00:00"), "EMEA", new BigDecimal("4.25"));
        assertAmount("30.75", revenueEmea());

        assertEquals(4, export.run());
        JsonNode fresh = query(REVENUE_EMEA);
        assertFalse(fresh.get("is_cached").booleanValue());
        assertAmount("35", fresh.get("data").get(0).get("revenue").decimalValue());
    }

    @Test
    public void filterValuesAndTimeRanges() throws Exception {
        JsonNode values = JSON.readTree(send("GET", API + "/dataset/1/column/region/values", "viewer", null).body());
        assertEquals(2, values.get("count").intValue());
        assertEquals("AMER", values.get("result").get(0).stringValue());
        assertEquals("EMEA", values.get("result").get(1).stringValue());

        JsonNode march2 = query("""
                {"datasource": {"id": 1, "type": "table"},
                 "queries": [{"columns": ["order_date"], "metrics": ["revenue"], "time_grain": "P1D",
                              "time_range": "2026-03-02 : 2026-03-03"}],
                 "result_format": "json", "result_type": "full"}""");
        assertEquals(1, march2.get("rowcount").intValue());
        assertAmount("20.25", march2.get("data").get(0).get("revenue").decimalValue());
    }

    @Test
    public void csvExport() throws Exception {
        HttpResponse<String> csv = send("POST", API + "/chart/data", "viewer", REVENUE_BY_REGION.replace("\"json\"", "\"csv\""));
        assertEquals(200, csv.statusCode());
        assertTrue(csv.headers().firstValue("Content-Type").orElse("").startsWith("text/csv"));
        assertEquals("attachment; filename=\"order_facts.csv\"", csv.headers().firstValue("Content-Disposition").orElse(""));
        assertEquals("region,revenue,order_lines\r\nEMEA,30.75,2\r\nAMER,5,1\r\n", csv.body());
    }

    // ---- errors ------------------------------------------------------------------------------------

    @Test
    public void errorsKeepTheFormatOfTheLibrary() throws Exception {
        HttpResponse<String> unknownMetric = send("POST", API + "/chart/data", "viewer", REVENUE_EMEA.replace("revenue", "nope"));
        assertEquals(422, unknownMetric.statusCode());
        assertEquals("INVALID_METRIC_ERROR", JSON.readTree(unknownMetric.body()).get("errors").get(0).get("error_type").stringValue());

        HttpResponse<String> unknownChart = send("GET", API + "/chart/999", "viewer", null);
        assertEquals(404, unknownChart.statusCode());
        assertEquals("Chart not found", JSON.readTree(unknownChart.body()).get("message").stringValue());

        assertEquals(400, status("POST", API + "/chart/data", "viewer", "{not json"));
        assertEquals(400, status("POST", API + "/dashboard/", "editor", "{\"dashboard_title\": \"\"}"));
    }
}

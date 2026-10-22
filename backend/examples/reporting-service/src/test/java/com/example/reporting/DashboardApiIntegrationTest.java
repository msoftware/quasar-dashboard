package com.example.reporting;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import de.jentsch.quasardashboard.metadata.DatasetRepository;
import de.jentsch.quasardashboard.model.Models.Dataset;
import de.jentsch.quasardashboard.model.Models.DatasetMetric;
import de.jentsch.quasardashboard.query.QueryResult;
import de.jentsch.quasardashboard.service.ChartDataService;
import java.util.List;
import javax.sql.DataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.JwtRequestPostProcessor;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * The seams between the application and the library: Flyway schema, dataset registration, routing to
 * the warehouse, roles, CORS and dataset permissions. The library itself is tested in its own build.
 */
@SpringBootTest
@AutoConfigureMockMvc
class DashboardApiIntegrationTest {

    private static final String REVENUE_BY_REGION = """
            {"datasource": {"id": 1, "type": "table"},
             "queries": [{"columns": ["region"], "metrics": ["revenue"], "orderby": [["revenue", false]]}],
             "result_format": "json", "result_type": "full"}""";

    @Autowired
    MockMvc mvc;

    @Autowired
    DataSource dataSource;

    @Autowired
    @Qualifier("warehouse")
    DataSource warehouse;

    @BeforeEach
    void warehouseRows() {
        JdbcTemplate jdbc = new JdbcTemplate(warehouse);
        jdbc.execute("CREATE SCHEMA IF NOT EXISTS shop");
        jdbc.execute("CREATE TABLE IF NOT EXISTS shop.orders (order_date TIMESTAMP, region VARCHAR(20), customer_id BIGINT, amount NUMERIC(12,2))");
        jdbc.execute("DELETE FROM shop.orders");
        jdbc.update("INSERT INTO shop.orders VALUES (TIMESTAMP '2026-03-01 10:00:00', 'EMEA', 1, 100.50), "
                + "(TIMESTAMP '2026-03-02 11:00:00', 'EMEA', 2, 20.25), (TIMESTAMP '2026-03-03 12:00:00', 'AMER', 3, 300.00)");
    }

    private static JwtRequestPostProcessor viewer() {
        return jwt().authorities(new SimpleGrantedAuthority("ROLE_VIEWER"), new SimpleGrantedAuthority("dataset:1"),
                new SimpleGrantedAuthority("dataset:2"));
    }

    private static JwtRequestPostProcessor editor() {
        return jwt().authorities(new SimpleGrantedAuthority("ROLE_EDITOR"));
    }

    @Test
    void datasetPermissionsApplyToEveryDataRoute() throws Exception {
        JwtRequestPostProcessor ordersOnly = jwt().authorities(new SimpleGrantedAuthority("ROLE_VIEWER"), new SimpleGrantedAuthority("dataset:1"));
        String customers = REVENUE_BY_REGION.replace("\"id\": 1", "\"id\": 2");
        mvc.perform(post("/api/v1/chart/data").with(ordersOnly).contentType(MediaType.APPLICATION_JSON).content(REVENUE_BY_REGION))
                .andExpect(status().isOk());
        mvc.perform(post("/api/v1/chart/data").with(ordersOnly).contentType(MediaType.APPLICATION_JSON).content(customers))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("Access to dataset 2 denied"));
        mvc.perform(get("/api/v1/dataset/2").with(ordersOnly)).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/dataset/2/column/segment/values").with(ordersOnly)).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/dataset/1/column/region/values").with(ordersOnly)).andExpect(status().isOk());
        mvc.perform(get("/api/v1/dataset/").with(ordersOnly)).andExpect(status().isOk());
        String chart = """
                {"slice_name": "Customers", "viz_type": "big_number", "datasource_id": 2, "datasource_type": "table",
                 "params": {}, "query_context": {"datasource": {"id": 2, "type": "table"},
                 "queries": [{"columns": [], "metrics": ["customers"]}], "result_format": "json", "result_type": "full"}}""";
        String created = mvc.perform(post("/api/v1/chart/").with(editor()).contentType(MediaType.APPLICATION_JSON).content(chart))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        Number id = JsonPath.read(created, "$.id");
        mvc.perform(get("/api/v1/chart/" + id + "/data").with(ordersOnly)).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/chart/" + id).with(ordersOnly)).andExpect(status().isOk());
        // fail closed: without a recognizable dataset viewers are refused, editors get the API's own 400
        mvc.perform(post("/api/v1/chart/data").with(ordersOnly).contentType(MediaType.APPLICATION_JSON).content("{"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("Access denied: the query names no dataset"));
        mvc.perform(post("/api/v1/chart/data").with(ordersOnly).contentType(MediaType.APPLICATION_JSON)
                        .content(REVENUE_BY_REGION.replace("\"id\": 1", "\"id\": \"2\"")))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/chart/data").with(editor()).contentType(MediaType.APPLICATION_JSON).content("{"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void checksPermissionsBelowAServletContextPath() throws Exception {
        JwtRequestPostProcessor ordersOnly = jwt().authorities(new SimpleGrantedAuthority("ROLE_VIEWER"), new SimpleGrantedAuthority("dataset:1"));
        String customers = REVENUE_BY_REGION.replace("\"id\": 1", "\"id\": 2");
        mvc.perform(post("/app/api/v1/chart/data").contextPath("/app").with(ordersOnly).contentType(MediaType.APPLICATION_JSON)
                        .content(customers))
                .andExpect(status().isForbidden());
        mvc.perform(get("/app/api/v1/dataset/2").contextPath("/app").with(ordersOnly)).andExpect(status().isForbidden());
        mvc.perform(post("/app/api/v1/chart/data").contextPath("/app").with(ordersOnly).contentType(MediaType.APPLICATION_JSON)
                        .content(REVENUE_BY_REGION))
                .andExpect(status().isOk());
    }

    @Test
    void refusesOversizedQueryBodies() throws Exception {
        byte[] huge = new byte[DatasetAccessFilter.MAX_BODY_BYTES + 1];
        java.util.Arrays.fill(huge, (byte) ' ');
        mvc.perform(post("/api/v1/chart/data").with(viewer()).contentType(MediaType.APPLICATION_JSON).content(huge))
                .andExpect(status().is(413));
    }

    @Test
    void flywayCreatesTheMetadataInTheApplicationDatabase() {
        JdbcTemplate app = new JdbcTemplate(dataSource);
        assertThat(app.queryForObject("SELECT COUNT(*) FROM qd_dataset", Long.class)).isEqualTo(2);
        assertThat(app.queryForObject("SELECT COUNT(*) FROM \"flyway_schema_history\" WHERE \"version\" IN ('1', '2', '3') AND \"success\"", Long.class)).isEqualTo(3);
        // V3: optimistic locking columns of the library
        assertThat(app.queryForObject("SELECT COUNT(*) FROM information_schema.columns WHERE LOWER(table_name) IN ('qd_chart', 'qd_dashboard') "
                + "AND LOWER(column_name) = 'version'", Long.class)).isEqualTo(2);
        assertThat(new JdbcTemplate(warehouse).queryForObject(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'qd_dataset'", Long.class)).isZero();
    }

    @Test
    void viewersReadAndQueryTheWarehouse() throws Exception {
        mvc.perform(get("/api/v1/dataset/1").with(viewer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.database.database_name").value("warehouse"))
                .andExpect(jsonPath("$.result.columns[2].verbose_name").value("Customer"))
                .andExpect(jsonPath("$.result.metrics[1].metric_name").value("revenue"));
        mvc.perform(post("/api/v1/chart/data").with(viewer()).contentType(MediaType.APPLICATION_JSON).content(REVENUE_BY_REGION))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result[0].data[0].region").value("AMER"))
                .andExpect(jsonPath("$.result[0].data[0].revenue").value(300))
                .andExpect(jsonPath("$.result[0].data[1].revenue").value(120.75));
    }

    @Test
    void datasetsFromMigrationsAreServed() throws Exception {
        new JdbcTemplate(warehouse).execute("CREATE TABLE IF NOT EXISTS shop.customers (customer_id BIGINT, signup_date DATE, segment VARCHAR(10))");
        new JdbcTemplate(warehouse).execute("DELETE FROM shop.customers");
        new JdbcTemplate(warehouse).update("INSERT INTO shop.customers VALUES (1, DATE '2026-01-05', 'B2B'), (2, DATE '2026-02-01', 'B2C'), (3, DATE '2026-02-03', 'B2C')");
        String query = """
                {"datasource": {"id": 2, "type": "table"},
                 "queries": [{"columns": ["signup_date"], "metrics": ["customers"], "time_grain": "P1M", "time_range": "2026-01-01 : 2026-03-01"}],
                 "result_format": "json", "result_type": "full"}""";
        mvc.perform(post("/api/v1/chart/data").with(viewer()).contentType(MediaType.APPLICATION_JSON).content(query))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result[0].data[0].signup_date").value(1767225600000L))
                .andExpect(jsonPath("$.result[0].data[1].customers").value(2));
    }

    @Test
    void onlyEditorsChangeCharts() throws Exception {
        String chart = """
                {"slice_name": "Revenue by region", "viz_type": "bar", "datasource_id": 1, "datasource_type": "table",
                 "params": {"metrics": ["revenue"], "groupby": ["region"]}}""";
        mvc.perform(post("/api/v1/chart/").with(viewer()).contentType(MediaType.APPLICATION_JSON).content(chart))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/chart/").with(editor()).contentType(MediaType.APPLICATION_JSON).content(chart))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.result.params.viz_type").value("bar"));
    }

    @Test
    void theEngineRunsOutsideOfHttp(@Autowired RevenueReport report, @Autowired JsonMapper mapper) {
        assertThat(report.lastMonthCsv()).startsWith("region,revenue\r\n");
        List<QueryResult> rows = report.rows((ObjectNode) mapper.readTree(REVENUE_BY_REGION));
        assertThat(rows.getFirst().data()).extracting(r -> r.get("revenue")).containsExactly(300L, 120.75);
    }

    @Test
    void everySavedMetricRuns(@Autowired DatasetRepository datasets,
            @Autowired ChartDataService chartData,
            @Autowired JsonMapper mapper) {
        new JdbcTemplate(warehouse).execute("CREATE TABLE IF NOT EXISTS shop.customers (customer_id BIGINT, signup_date DATE, segment VARCHAR(10))");
        for (long id : List.of(1L, 2L)) {
            Dataset dataset = datasets.find(id).orElseThrow();
            for (DatasetMetric metric : dataset.metrics()) {
                ObjectNode context = mapper.createObjectNode();
                context.putObject("datasource").put("id", id).put("type", "table");
                context.putArray("queries").addObject().putArray("columns");
                ((ObjectNode) context.get("queries").get(0)).putArray("metrics").add(metric.metricName());
                context.put("result_format", "json").put("result_type", "full");
                assertThatCode(() -> chartData.run(context, null)).as(metric.metricName())
                        .doesNotThrowAnyException();
            }
        }
    }

    @Test
    void anonymousRequestsAreRejected() throws Exception {
        mvc.perform(get("/api/v1/dashboard/")).andExpect(status().isUnauthorized());
    }

    @Test
    void preflightRequestsNeedNoToken() throws Exception {
        mvc.perform(options("/api/v1/chart/data")
                        .header("Origin", "https://bi.example.com")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "Authorization, Content-Type"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://bi.example.com"));
    }

    @Test
    void registrationIsIdempotent(@Autowired DashboardCatalog catalog) {
        catalog.run(null);
        JdbcTemplate app = new JdbcTemplate(dataSource);
        assertThat(app.queryForObject("SELECT COUNT(*) FROM qd_database", Long.class)).isEqualTo(1);
        assertThat(app.queryForObject("SELECT COUNT(*) FROM qd_dataset_column", Long.class)).isEqualTo(7);
    }
}

package de.jentsch.quasardashboard.demo;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

/** The demo starts, loads the sample data and allows the Vite dev server as CORS origin. */
@SpringBootTest
@AutoConfigureMockMvc
class DemoApplicationTest {

    @Autowired
    MockMvc mvc;

    @Test
    void servesTheSampleDashboards() throws Exception {
        mvc.perform(get("/api/v1/dashboard/sales-overview"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.dashboard_title").value("Sales Overview"))
                .andExpect(jsonPath("$.result.charts.length()").value(8));
        mvc.perform(get("/api/v1/chart/4/data"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result[0].colnames[0]").value("order_date"));
    }

    @Test
    void allowsTheViteDevServer() throws Exception {
        mvc.perform(options("/api/v1/chart/data")
                        .header("Origin", "http://localhost:9000")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "Content-Type"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:9000"));
    }
}

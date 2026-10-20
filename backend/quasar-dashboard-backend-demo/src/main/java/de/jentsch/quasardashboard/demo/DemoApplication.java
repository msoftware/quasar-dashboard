package de.jentsch.quasardashboard.demo;

import de.jentsch.quasardashboard.metadata.ChartRepository;
import de.jentsch.quasardashboard.metadata.DashboardRepository;
import de.jentsch.quasardashboard.metadata.DatabaseRepository;
import de.jentsch.quasardashboard.metadata.DatasetRepository;
import de.jentsch.quasardashboard.metadata.MetadataStore;
import de.jentsch.quasardashboard.sampledata.SampleData;
import javax.sql.DataSource;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

/**
 * Demo backend for the Quasar demo app: the library's REST API with the sample data of the mock
 * backend. Start with {@code ./gradlew :quasar-dashboard-backend-demo:bootRun} and run the frontend
 * with {@code VITE_MOCK_API=false VITE_API_BASE_URL=http://localhost:8080}.
 */
@SpringBootApplication
public class DemoApplication {

    public static void main(String[] args) {
        SpringApplication.run(DemoApplication.class, args);
    }

    @Bean
    SampleData sampleData(DataSource dataSource, MetadataStore store, DatabaseRepository databases, DatasetRepository datasets,
            ChartRepository charts, DashboardRepository dashboards) {
        return new SampleData(dataSource, store, databases, datasets, charts, dashboards);
    }

    /** Loads the sample data on startup (fact tables if missing, metadata if empty). */
    @Bean
    ApplicationRunner installSampleData(SampleData sampleData) {
        return args -> sampleData.install();
    }
}

package de.jentsch.quasardashboard;

import de.jentsch.quasardashboard.metadata.ChartRepository;
import de.jentsch.quasardashboard.metadata.DashboardRepository;
import de.jentsch.quasardashboard.metadata.DatabaseRepository;
import de.jentsch.quasardashboard.metadata.DatasetRepository;
import de.jentsch.quasardashboard.metadata.MetadataStore;
import de.jentsch.quasardashboard.sampledata.SampleData;
import javax.sql.DataSource;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

/** Host application of the integration tests: the auto-configuration plus the sample data. */
@SpringBootApplication
public class TestApplication {

    @Bean
    SampleData sampleData(DataSource dataSource, MetadataStore store, DatabaseRepository databases, DatasetRepository datasets,
            ChartRepository charts, DashboardRepository dashboards) {
        return new SampleData(dataSource, store, databases, datasets, charts, dashboards);
    }
}

package com.example.reporting;

import com.zaxxer.hikari.HikariDataSource;
import de.jentsch.quasardashboard.datasource.AnalyticsDataSourceProvider;
import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.jdbc.DataSourceBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Analytic queries run on the warehouse, the metadata stays in the application database. */
@Configuration
class WarehouseConfiguration {

    /** Second connection pool; not a default candidate, so spring.datasource stays the primary one. */
    @Bean(defaultCandidate = false)
    @Qualifier("warehouse")
    @ConfigurationProperties("app.warehouse")
    HikariDataSource warehouseDataSource() {
        return DataSourceBuilder.create().type(HikariDataSource.class).build();
    }

    /** Logical database "warehouse" (qd_database.database_name) → warehouse pool, everything else → primary. */
    @Bean
    AnalyticsDataSourceProvider analyticsDataSources(DataSource dataSource, @Qualifier("warehouse") DataSource warehouse) {
        return database -> switch (database.databaseName()) {
            case "warehouse" -> warehouse;
            default -> dataSource;
        };
    }
}

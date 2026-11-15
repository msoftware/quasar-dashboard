package com.example.app.bi;

import com.querydsl.jpa.impl.JPAQueryFactory;
import com.zaxxer.hikari.HikariDataSource;
import de.jentsch.quasardashboard.autoconfigure.QuasarDashboardProperties;
import de.jentsch.quasardashboard.datasource.AnalyticsDataSourceProvider;
import de.jentsch.quasardashboard.metadata.ChartRepository;
import de.jentsch.quasardashboard.metadata.DashboardRepository;
import de.jentsch.quasardashboard.metadata.DatabaseRepository;
import de.jentsch.quasardashboard.metadata.DatasetRepository;
import de.jentsch.quasardashboard.metadata.MetadataStore;
import de.jentsch.quasardashboard.query.QueryCompiler;
import de.jentsch.quasardashboard.query.QueryExecutor;
import de.jentsch.quasardashboard.query.ResultCache;
import de.jentsch.quasardashboard.service.ChartDataService;
import de.jentsch.quasardashboard.service.ChartService;
import de.jentsch.quasardashboard.service.DashboardService;
import de.jentsch.quasardashboard.service.DatasetService;
import de.jentsch.quasardashboard.sql.H2Dialect;
import de.jentsch.quasardashboard.sql.PostgresDialect;
import de.jentsch.quasardashboard.sql.SqlDialects;
import de.jentsch.quasardashboard.web.ApiExceptionHandler;
import de.jentsch.quasardashboard.web.ChartController;
import de.jentsch.quasardashboard.web.DashboardController;
import de.jentsch.quasardashboard.web.DatabaseController;
import de.jentsch.quasardashboard.web.DatasetController;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import javax.sql.DataSource;
import liquibase.integration.spring.SpringLiquibase;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.DependsOn;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.PropertySource;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import tools.jackson.databind.json.JsonMapper;

/**
 * The dashboard REST API without Spring Boot: the beans of {@code QuasarDashboardAutoConfiguration},
 * wired by hand. This class is the configuration of an own {@code DispatcherServlet}; its beans
 * live in that servlet's context and are invisible to the application context (the parent).
 */
@Configuration
@EnableWebMvc
@PropertySource("classpath:dashboard.properties")
@Import({DatabaseController.class, DatasetController.class, ChartController.class, DashboardController.class, ApiExceptionHandler.class})
public class DashboardApiConfiguration implements WebMvcConfigurer {

    private final CallerRoles callerRoles;
    private final String apiPrefix;

    public DashboardApiConfiguration(CallerRoles callerRoles, @Value("${quasar-dashboard.api-prefix:/api/v1}") String apiPrefix) {
        this.callerRoles = callerRoles;
        this.apiPrefix = apiPrefix;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new DashboardAccessInterceptor(callerRoles, apiPrefix));
    }

    // ---- the reporting database: qd_* metadata and the tables of the datasets ----

    @Bean(destroyMethod = "close")
    HikariDataSource biDataSource(@Value("${bi.datasource.url}") String url, @Value("${bi.datasource.username}") String username,
            @Value("${bi.datasource.password}") String password) {
        HikariDataSource ds = new HikariDataSource();
        ds.setPoolName("bi");
        ds.setJdbcUrl(url);
        ds.setUsername(username);
        ds.setPassword(password);
        ds.setMaximumPoolSize(10);
        return ds;
    }

    /** qd_* tables and the reporting tables, versioned like the rest of the application. */
    @Bean
    SpringLiquibase biLiquibase(HikariDataSource biDataSource) {
        SpringLiquibase liquibase = new SpringLiquibase();
        liquibase.setDataSource(biDataSource);
        liquibase.setChangeLog("classpath:db/bi/changelog.xml");
        return liquibase;
    }

    // ---- the library ----

    @Bean
    QuasarDashboardProperties quasarDashboardProperties() {
        QuasarDashboardProperties properties = new QuasarDashboardProperties();
        properties.setApiPrefix(apiPrefix);
        return properties;
    }

    @Bean
    JsonMapper quasarDashboardJsonMapper() {
        return JsonMapper.builder().build();
    }

    @Bean
    SqlDialects quasarDashboardSqlDialects() {
        return new SqlDialects(List.of(new PostgresDialect(), new H2Dialect()));
    }

    @Bean
    MetadataStore quasarDashboardMetadataStore(HikariDataSource biDataSource, SqlDialects dialects, JsonMapper mapper) {
        return new MetadataStore(biDataSource, dialects, mapper);
    }

    @Bean
    DatabaseRepository quasarDashboardDatabaseRepository(MetadataStore store) {
        return new DatabaseRepository(store);
    }

    @Bean
    DatasetRepository quasarDashboardDatasetRepository(MetadataStore store) {
        return new DatasetRepository(store);
    }

    @Bean
    ChartRepository quasarDashboardChartRepository(MetadataStore store) {
        return new ChartRepository(store);
    }

    @Bean
    DashboardRepository quasarDashboardDashboardRepository(MetadataStore store) {
        return new DashboardRepository(store);
    }

    /** Every logical database is the reporting database. */
    @Bean
    AnalyticsDataSourceProvider quasarDashboardDataSourceProvider(HikariDataSource biDataSource) {
        return database -> biDataSource;
    }

    /** Own transaction manager for the reporting database, deliberately not a bean. */
    @Bean
    TransactionTemplate quasarDashboardTransactionTemplate(HikariDataSource biDataSource) {
        return new TransactionTemplate(new DataSourceTransactionManager(biDataSource));
    }

    @Bean
    ResultCache quasarDashboardResultCache() {
        return new ResultCache(Duration.ofMinutes(5), 500, 10_000, Clock.systemUTC());
    }

    @Bean
    QueryExecutor quasarDashboardQueryExecutor() {
        return new QueryExecutor(Duration.ofSeconds(30));
    }

    @Bean
    DatasetService quasarDashboardDatasetService(DatasetRepository datasets, AnalyticsDataSourceProvider dataSources, SqlDialects dialects,
            QueryExecutor executor, JsonMapper mapper) {
        return new DatasetService(datasets, dataSources, dialects, executor, mapper, Clock.systemUTC());
    }

    @Bean
    DashboardService quasarDashboardDashboardService(DashboardRepository dashboards, ChartRepository charts, TransactionTemplate tx) {
        return new DashboardService(dashboards, charts, tx, Clock.systemUTC());
    }

    @Bean
    ChartService quasarDashboardChartService(ChartRepository charts, DatasetRepository datasets, DashboardService dashboards,
            TransactionTemplate tx) {
        return new ChartService(charts, datasets, dashboards, tx, Clock.systemUTC());
    }

    @Bean
    ChartDataService quasarDashboardChartDataService(DatasetRepository datasets, AnalyticsDataSourceProvider dataSources,
            SqlDialects dialects, QueryExecutor executor, ResultCache cache) {
        return new ChartDataService(datasets, dataSources, dialects, executor, cache, Clock.systemUTC(), QueryCompiler.MAX_ROW_LIMIT, 100);
    }

    // ---- the application's part: which datasets exist and how their rows get there ----

    @Bean
    @DependsOn("biLiquibase")
    BiCatalog biCatalog(DatabaseRepository databases, DatasetRepository datasets, TransactionTemplate tx) {
        return new BiCatalog(databases, datasets, tx);
    }

    /** {@code JPAQueryFactory} comes from the application context (the parent). */
    @Bean
    OrderFactsExport orderFactsExport(JPAQueryFactory queryFactory, HikariDataSource biDataSource, ResultCache cache) {
        return new OrderFactsExport(queryFactory, biDataSource, cache);
    }
}

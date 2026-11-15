package de.jentsch.quasardashboard.autoconfigure;

import de.jentsch.quasardashboard.datasource.AnalyticsDataSourceProvider;
import de.jentsch.quasardashboard.metadata.ChartRepository;
import de.jentsch.quasardashboard.metadata.DashboardRepository;
import de.jentsch.quasardashboard.metadata.DatabaseRepository;
import de.jentsch.quasardashboard.metadata.DatasetRepository;
import de.jentsch.quasardashboard.metadata.MetadataSchemaInitializer;
import de.jentsch.quasardashboard.metadata.MetadataStore;
import de.jentsch.quasardashboard.query.QueryExecutor;
import de.jentsch.quasardashboard.query.ResultCache;
import de.jentsch.quasardashboard.service.ChartDataService;
import de.jentsch.quasardashboard.service.ChartService;
import de.jentsch.quasardashboard.service.DashboardService;
import de.jentsch.quasardashboard.service.DatasetService;
import de.jentsch.quasardashboard.sql.H2Dialect;
import de.jentsch.quasardashboard.sql.PostgresDialect;
import de.jentsch.quasardashboard.sql.SqlDialect;
import de.jentsch.quasardashboard.sql.SqlDialects;
import de.jentsch.quasardashboard.web.ApiExceptionHandler;
import de.jentsch.quasardashboard.web.ChartController;
import de.jentsch.quasardashboard.web.DashboardController;
import de.jentsch.quasardashboard.web.DatabaseController;
import de.jentsch.quasardashboard.web.DatasetController;
import java.time.Clock;
import java.time.ZoneOffset;
import javax.sql.DataSource;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.jackson.autoconfigure.JacksonAutoConfiguration;
import org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration;
import org.springframework.boot.jdbc.autoconfigure.DataSourceTransactionManagerAutoConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import tools.jackson.databind.json.JsonMapper;

/**
 * Auto-configuration of the dashboard backend: metadata store, SQL query engine and the REST API
 * under {@code quasar-dashboard.api-prefix}. Needs a {@link DataSource}; the metadata tables live in
 * it, analytic queries go to {@link AnalyticsDataSourceProvider} (default: the same data source).
 */
@AutoConfiguration(after = {
    DataSourceAutoConfiguration.class, DataSourceTransactionManagerAutoConfiguration.class, JacksonAutoConfiguration.class
})
@ConditionalOnClass({DataSource.class, WebMvcConfigurer.class})
@ConditionalOnBean(DataSource.class)
@ConditionalOnProperty(prefix = "quasar-dashboard", name = "enabled", matchIfMissing = true)
@EnableConfigurationProperties(QuasarDashboardProperties.class)
@Import({DatabaseController.class, DatasetController.class, ChartController.class, DashboardController.class, ApiExceptionHandler.class})
public class QuasarDashboardAutoConfiguration {

    /** Clock for relative time ranges ({@code quasar-dashboard.fixed-now} or system UTC). */
    @Bean
    @ConditionalOnMissingBean(name = "quasarDashboardClock")
    public Clock quasarDashboardClock(QuasarDashboardProperties properties) {
        return properties.getFixedNow() != null ? Clock.fixed(properties.getFixedNow(), ZoneOffset.UTC) : Clock.systemUTC();
    }

    @Bean
    public PostgresDialect quasarDashboardPostgresDialect() {
        return new PostgresDialect();
    }

    @Bean
    public H2Dialect quasarDashboardH2Dialect() {
        return new H2Dialect();
    }

    /** All {@link SqlDialect} beans; own beans with a higher {@code @Order} take precedence. */
    @Bean
    @ConditionalOnMissingBean
    public SqlDialects quasarDashboardSqlDialects(ObjectProvider<SqlDialect> dialects) {
        return new SqlDialects(dialects.orderedStream().toList());
    }

    /**
     * The host's {@link JsonMapper} (usually from Spring Boot's Jackson auto-configuration). Two
     * methods instead of an {@code ObjectProvider} fallback: without a host mapper, the provider
     * would only find this bean itself.
     */
    @Bean("quasarDashboardJsonMapper")
    @ConditionalOnMissingBean(name = "quasarDashboardJsonMapper")
    @ConditionalOnBean(JsonMapper.class)
    public JsonMapper quasarDashboardHostJsonMapper(JsonMapper mapper) {
        return mapper;
    }

    /** A plain {@link JsonMapper} when the host has none. */
    @Bean("quasarDashboardJsonMapper")
    @ConditionalOnMissingBean(JsonMapper.class)
    public JsonMapper quasarDashboardDefaultJsonMapper() {
        return JsonMapper.builder().build();
    }

    @Bean
    @ConditionalOnMissingBean
    public MetadataStore quasarDashboardMetadataStore(DataSource dataSource, SqlDialects dialects,
            @Qualifier("quasarDashboardJsonMapper") JsonMapper mapper) {
        return new MetadataStore(dataSource, dialects, mapper);
    }

    @Bean
    @ConditionalOnProperty(prefix = "quasar-dashboard.metadata", name = "initialize-schema", havingValue = "always", matchIfMissing = true)
    public MetadataSchemaInitializer quasarDashboardSchemaInitializer(DataSource dataSource) {
        return new MetadataSchemaInitializer(dataSource);
    }

    @Bean
    public DatabaseRepository quasarDashboardDatabaseRepository(MetadataStore store) {
        return new DatabaseRepository(store);
    }

    @Bean
    public DatasetRepository quasarDashboardDatasetRepository(MetadataStore store) {
        return new DatasetRepository(store);
    }

    @Bean
    public ChartRepository quasarDashboardChartRepository(MetadataStore store) {
        return new ChartRepository(store);
    }

    @Bean
    public DashboardRepository quasarDashboardDashboardRepository(MetadataStore store) {
        return new DashboardRepository(store);
    }

    /** Analytic queries run on the primary data source unless the host routes databases elsewhere. */
    @Bean
    @ConditionalOnMissingBean
    public AnalyticsDataSourceProvider quasarDashboardDataSourceProvider(DataSource dataSource) {
        return database -> dataSource;
    }

    @Bean
    public TransactionTemplate quasarDashboardTransactionTemplate(ObjectProvider<PlatformTransactionManager> transactionManager,
            DataSource dataSource) {
        return new TransactionTemplate(transactionManager.getIfAvailable(() -> new DataSourceTransactionManager(dataSource)));
    }

    /**
     * The time to live is real time: the cache runs on the system clock, not on
     * {@code quasarDashboardClock}, which stands still with {@code fixed-now}.
     */
    @Bean
    public ResultCache quasarDashboardResultCache(QuasarDashboardProperties properties) {
        return new ResultCache(properties.getCache().getTimeToLive(), properties.getCache().getMaxEntries(),
                properties.getCache().getMaxRowsPerEntry(), Clock.systemUTC());
    }

    @Bean
    public QueryExecutor quasarDashboardQueryExecutor(QuasarDashboardProperties properties) {
        return new QueryExecutor(properties.getQuery().getTimeout());
    }

    @Bean
    public DatasetService quasarDashboardDatasetService(DatasetRepository datasets, AnalyticsDataSourceProvider dataSources,
            SqlDialects dialects, QueryExecutor executor, @Qualifier("quasarDashboardJsonMapper") JsonMapper mapper,
            @Qualifier("quasarDashboardClock") Clock clock) {
        return new DatasetService(datasets, dataSources, dialects, executor, mapper, clock);
    }

    @Bean
    public DashboardService quasarDashboardDashboardService(DashboardRepository dashboards, ChartRepository charts,
            @Qualifier("quasarDashboardTransactionTemplate") TransactionTemplate tx, @Qualifier("quasarDashboardClock") Clock clock) {
        return new DashboardService(dashboards, charts, tx, clock);
    }

    @Bean
    public ChartService quasarDashboardChartService(ChartRepository charts, DatasetRepository datasets, DashboardService dashboards,
            @Qualifier("quasarDashboardTransactionTemplate") TransactionTemplate tx, @Qualifier("quasarDashboardClock") Clock clock) {
        return new ChartService(charts, datasets, dashboards, tx, clock);
    }

    @Bean
    public ChartDataService quasarDashboardChartDataService(DatasetRepository datasets, AnalyticsDataSourceProvider dataSources,
            SqlDialects dialects, QueryExecutor executor, ResultCache cache, @Qualifier("quasarDashboardClock") Clock clock,
            QuasarDashboardProperties properties) {
        return new ChartDataService(datasets, dataSources, dialects, executor, cache, clock, properties.getQuery().getMaxRowLimit(),
                properties.getQuery().getMaxQueriesPerRequest());
    }

    /** CORS for the API path when {@code quasar-dashboard.cors.allowed-origins} is set. */
    @Bean
    @ConditionalOnExpression("!'${quasar-dashboard.cors.allowed-origins:}'.isEmpty()")
    public WebMvcConfigurer quasarDashboardCors(QuasarDashboardProperties properties) {
        return new WebMvcConfigurer() {
            @Override
            public void addCorsMappings(CorsRegistry registry) {
                registry.addMapping(properties.getApiPrefix() + "/**")
                        .allowedOrigins(properties.getCors().getAllowedOrigins().toArray(String[]::new))
                        .allowedMethods("GET", "POST", "PUT", "DELETE", "OPTIONS")
                        .allowedHeaders(properties.getCors().getAllowedHeaders().toArray(String[]::new))
                        .exposedHeaders("Content-Disposition");
            }
        };
    }
}

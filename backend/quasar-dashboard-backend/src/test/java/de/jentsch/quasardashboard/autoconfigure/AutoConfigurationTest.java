package de.jentsch.quasardashboard.autoconfigure;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import de.jentsch.quasardashboard.datasource.AnalyticsDataSourceProvider;
import de.jentsch.quasardashboard.metadata.MetadataSchemaInitializer;
import de.jentsch.quasardashboard.query.QueryResult;
import de.jentsch.quasardashboard.query.ResultCache;
import de.jentsch.quasardashboard.service.ChartDataService;
import de.jentsch.quasardashboard.sql.H2Dialect;
import de.jentsch.quasardashboard.sql.SqlDialect;
import de.jentsch.quasardashboard.sql.SqlDialects;
import de.jentsch.quasardashboard.time.TimeGrain;
import de.jentsch.quasardashboard.web.ChartController;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.jackson.autoconfigure.JacksonAutoConfiguration;
import org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration;
import org.springframework.boot.jdbc.autoconfigure.DataSourceTransactionManagerAutoConfiguration;
import org.springframework.boot.test.context.runner.WebApplicationContextRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import tools.jackson.databind.json.JsonMapper;

/** Conditions and overrides of {@link QuasarDashboardAutoConfiguration}. */
class AutoConfigurationTest {

    private final WebApplicationContextRunner runner = new WebApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(DataSourceAutoConfiguration.class, DataSourceTransactionManagerAutoConfiguration.class,
                    JacksonAutoConfiguration.class, QuasarDashboardAutoConfiguration.class))
            .withPropertyValues("spring.datasource.url=jdbc:h2:mem:" + UUID.randomUUID() + ";DATABASE_TO_LOWER=TRUE");

    @Test
    void registersTheApiAndCreatesTheSchema() {
        runner.run(context -> {
            assertThat(context).hasSingleBean(ChartController.class).hasSingleBean(ChartDataService.class)
                    .hasSingleBean(MetadataSchemaInitializer.class).doesNotHaveBean("quasarDashboardCors");
            Integer tables = new JdbcTemplate(context.getBean(DataSource.class))
                    .queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_name LIKE 'qd_%'", Integer.class);
            assertThat(tables).isEqualTo(7);
            assertThat(context.getBean("quasarDashboardClock", Clock.class).getZone().getId()).isEqualTo("Z");
            assertThat(context.getBean(QuasarDashboardProperties.class).getApiPrefix()).isEqualTo("/api/v1");
        });
    }

    @Test
    void canBeSwitchedOff() {
        runner.withPropertyValues("quasar-dashboard.enabled=false")
                .run(context -> assertThat(context).doesNotHaveBean(ChartController.class).doesNotHaveBean(QuasarDashboardProperties.class));
    }

    @Test
    void appliesPropertiesFixedNowCacheAndCors() {
        runner.withPropertyValues("quasar-dashboard.fixed-now=2026-06-30T00:00:00Z", "quasar-dashboard.cache.time-to-live=0s",
                "quasar-dashboard.cache.max-entries=7", "quasar-dashboard.cors.allowed-origins=http://localhost:9000",
                "quasar-dashboard.metadata.initialize-schema=never", "quasar-dashboard.api-prefix=/bi")
                .run(context -> {
                    assertThat(context.getBean("quasarDashboardClock", Clock.class).instant()).isEqualTo(Instant.parse("2026-06-30T00:00:00Z"));
                    assertThat(context.getBean(ResultCache.class).enabled()).isFalse();
                    assertThat(context).hasBean("quasarDashboardCors").doesNotHaveBean(MetadataSchemaInitializer.class);
                    QuasarDashboardProperties properties = context.getBean(QuasarDashboardProperties.class);
                    assertThat(properties.getCache().getMaxEntries()).isEqualTo(7);
                    assertThat(properties.getCors().getAllowedOrigins()).containsExactly("http://localhost:9000");
                    assertThat(properties.getCors().getAllowedHeaders()).contains("Authorization");
                    assertThat(properties.getMetadata().getInitializeSchema()).isEqualTo(QuasarDashboardProperties.InitializeSchema.NEVER);
                    var registry = new org.springframework.web.servlet.config.annotation.CorsRegistry() {
                        java.util.Map<String, org.springframework.web.cors.CorsConfiguration> configs() {
                            return getCorsConfigurations();
                        }
                    };
                    context.getBean("quasarDashboardCors", WebMvcConfigurer.class).addCorsMappings(registry);
                    assertThat(registry.configs()).containsKey("/bi/**");
                    assertThat(registry.configs().get("/bi/**").getExposedHeaders()).containsExactly("Content-Disposition");
                });
    }

    @Test
    void bindsTheQueryLimitsAndRefusesARowLimitAboveTheContract() {
        runner.run(context -> {
            QuasarDashboardProperties properties = context.getBean(QuasarDashboardProperties.class);
            assertThat(properties.getQuery().getMaxRowLimit()).isEqualTo(50_000);
            assertThat(properties.getQuery().getMaxQueriesPerRequest()).isEqualTo(100);
            assertThat(properties.getQuery().getTimeout()).isEqualTo(java.time.Duration.ofSeconds(30));
            assertThat(properties.getCache().getMaxRowsPerEntry()).isEqualTo(10_000);
            assertThat(properties.isExposeDatabaseErrors()).isFalse();
        });
        runner.withPropertyValues("quasar-dashboard.query.max-row-limit=50001").run(context -> assertThat(context).hasFailed());
        runner.withPropertyValues("quasar-dashboard.query.max-row-limit=0").run(context -> assertThat(context).hasFailed());
    }

    @Test
    void cacheEntriesExpireAlthoughNowIsFixed() {
        runner.withPropertyValues("quasar-dashboard.fixed-now=2026-06-30T00:00:00Z", "quasar-dashboard.cache.time-to-live=100ms")
                .run(context -> {
                    ResultCache cache = context.getBean(ResultCache.class);
                    cache.put("key", new QueryResult(List.of(), List.of(), 0, List.of(), List.of(), List.of(), null, null, "", false,
                            "2026-06-30T00:00:00.000Z"));
                    assertThat(cache.get("key")).isNotNull();
                    Thread.sleep(300);
                    assertThat(cache.get("key")).isNull();
                });
    }

    @Test
    void bringsItsOwnTransactionManagerWhenTheHostHasNone() {
        new WebApplicationContextRunner()
                .withConfiguration(AutoConfigurations.of(DataSourceAutoConfiguration.class, JacksonAutoConfiguration.class,
                        QuasarDashboardAutoConfiguration.class))
                .withPropertyValues("spring.datasource.url=jdbc:h2:mem:" + UUID.randomUUID() + ";DATABASE_TO_LOWER=TRUE",
                        "quasar-dashboard.enabled=true", "quasar-dashboard.cors.allowed-headers=X-Tenant")
                .run(context -> {
                    assertThat(context).hasNotFailed().doesNotHaveBean(PlatformTransactionManager.class);
                    QuasarDashboardProperties properties = context.getBean(QuasarDashboardProperties.class);
                    assertThat(properties.isEnabled()).isTrue();
                    assertThat(properties.getCors().getAllowedHeaders()).containsExactly("X-Tenant");
                    TransactionTemplate tx = context.getBean("quasarDashboardTransactionTemplate", TransactionTemplate.class);
                    assertThat(tx.getTransactionManager()).isInstanceOf(DataSourceTransactionManager.class);
                });
    }

    @Test
    void usesTheJsonMapperOfTheHostOrItsOwn() {
        runner.run(context -> assertThat(context.getBeansOfType(JsonMapper.class).values())
                .hasSize(2)
                .allSatisfy(mapper -> assertThat(mapper).isSameAs(context.getBean("quasarDashboardJsonMapper"))));
        new WebApplicationContextRunner()
                .withConfiguration(AutoConfigurations.of(DataSourceAutoConfiguration.class,
                        DataSourceTransactionManagerAutoConfiguration.class, QuasarDashboardAutoConfiguration.class))
                .withPropertyValues("spring.datasource.url=jdbc:h2:mem:" + UUID.randomUUID() + ";DATABASE_TO_LOWER=TRUE")
                .run(context -> {
                    assertThat(context).hasNotFailed().hasSingleBean(JsonMapper.class).hasBean("quasarDashboardJsonMapper");
                    assertThat(context.getBean(ChartController.class)).isNotNull();
                });
        runner.withUserConfiguration(OwnJsonMapperConfiguration.class).run(context -> {
            assertThat(context).hasNotFailed();
            assertThat(context.getBean("quasarDashboardJsonMapper")).isSameAs(context.getBean(OwnJsonMapperConfiguration.class).mapper);
        });
    }

    @Configuration(proxyBeanMethods = false)
    static class OwnJsonMapperConfiguration {

        final JsonMapper mapper = JsonMapper.builder().build();

        @Bean
        JsonMapper quasarDashboardJsonMapper() {
            return mapper;
        }
    }

    @Test
    void usesOwnBeansOfTheHost() {
        runner.withUserConfiguration(HostConfiguration.class).run(context -> {
            assertThat(context.getBean(AnalyticsDataSourceProvider.class)).isSameAs(context.getBean(HostConfiguration.class).provider);
            assertThat(context.getBean("quasarDashboardClock", Clock.class).instant()).isEqualTo(Instant.EPOCH);
            SqlDialects dialects = context.getBean(SqlDialects.class);
            assertThat(dialects.forProductName("H2").name()).isEqualTo("custom-h2");
        });
    }

    @Test
    void failsClearlyForUnsupportedDatabases() {
        SqlDialects dialects = new SqlDialects(List.of(new H2Dialect()));
        assertThatThrownBy(() -> dialects.forProductName("Oracle"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("No SqlDialect for database \"Oracle\"");
        DataSource broken = new org.springframework.jdbc.datasource.DriverManagerDataSource("jdbc:h2:mem:x;IFEXISTS=TRUE");
        assertThatThrownBy(() -> dialects.forDataSource(broken)).isInstanceOf(RuntimeException.class);
    }

    @Configuration(proxyBeanMethods = false)
    static class HostConfiguration {

        final AnalyticsDataSourceProvider provider = database -> null;

        @Bean
        AnalyticsDataSourceProvider analyticsProvider() {
            return provider;
        }

        @Bean
        Clock quasarDashboardClock() {
            return Clock.fixed(Instant.EPOCH, java.time.ZoneOffset.UTC);
        }

        @Bean
        @Order(-1)
        SqlDialect customH2() {
            return new H2Dialect() {
                @Override
                public String name() {
                    return "custom-h2";
                }

                @Override
                public String timeGrain(String expression, TimeGrain grain) {
                    return super.timeGrain(expression, grain);
                }
            };
        }
    }
}

package com.example.app;

import com.example.app.bi.CallerRoles;
import com.querydsl.jpa.impl.JPAQueryFactory;
import com.zaxxer.hikari.HikariDataSource;
import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityManagerFactory;
import java.util.Properties;
import javax.sql.DataSource;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.orm.jpa.LocalContainerEntityManagerFactoryBean;
import org.springframework.orm.jpa.SharedEntityManagerCreator;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;

/**
 * Stands for the application context that exists today: plain Spring, JPA (Hibernate), QueryDSL,
 * one data source, one transaction manager. The only addition for the dashboards is the bean
 * {@link #callerRoles()}.
 */
@Configuration
@EnableTransactionManagement
public class AppConfig {

    /** The operational database (in the real application e.g. Oracle); H2 in memory here. */
    @Bean(destroyMethod = "close")
    DataSource dataSource() {
        HikariDataSource ds = new HikariDataSource();
        ds.setPoolName("app");
        ds.setJdbcUrl("jdbc:h2:mem:app;DB_CLOSE_DELAY=-1");
        ds.setUsername("sa");
        return ds;
    }

    @Bean
    LocalContainerEntityManagerFactoryBean entityManagerFactory(DataSource dataSource) {
        LocalContainerEntityManagerFactoryBean emf = new LocalContainerEntityManagerFactoryBean();
        emf.setDataSource(dataSource);
        emf.setPackagesToScan("com.example.app");
        emf.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
        Properties properties = new Properties();
        properties.setProperty("hibernate.hbm2ddl.auto", "create");
        emf.setJpaProperties(properties);
        return emf;
    }

    @Bean
    PlatformTransactionManager transactionManager(EntityManagerFactory emf) {
        return new JpaTransactionManager(emf);
    }

    /** Transaction-aware entity manager, as {@code @PersistenceContext} would inject it. */
    @Bean
    EntityManager entityManager(EntityManagerFactory emf) {
        return SharedEntityManagerCreator.createSharedEntityManager(emf);
    }

    @Bean
    JPAQueryFactory queryFactory(EntityManager entityManager) {
        return new JPAQueryFactory(entityManager);
    }

    @Bean
    OrderService orderService(EntityManager entityManager, JPAQueryFactory queryFactory) {
        return new OrderService(entityManager, queryFactory);
    }

    /** New: tells the dashboard API who is calling, from what {@link AppLogin} found out. */
    @Bean
    CallerRoles callerRoles() {
        return request -> {
            AppLogin.User user = AppLogin.current(request);
            return user == null ? null : user.roles();
        };
    }
}

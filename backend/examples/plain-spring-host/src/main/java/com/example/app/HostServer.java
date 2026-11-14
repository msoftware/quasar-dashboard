package com.example.app;

import com.example.app.bi.DashboardApiConfiguration;
import com.example.app.bi.OrderFactsExport;
import jakarta.servlet.DispatcherType;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.Map;
import org.eclipse.jetty.ee11.servlet.FilterHolder;
import org.eclipse.jetty.ee11.servlet.ServletContextHandler;
import org.eclipse.jetty.ee11.servlet.ServletHolder;
import org.eclipse.jetty.server.Server;
import org.eclipse.jetty.server.ServerConnector;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.DispatcherServlet;

/**
 * The application on embedded Jetty. What exists today: the application context, the login filter
 * and the REST API on {@code /api/*}. New: a second servlet, a Spring MVC {@code DispatcherServlet}
 * on {@code /api/bi/*}, whose own context holds everything of the dashboard API.
 */
public final class HostServer implements AutoCloseable {

    private static final Logger log = LoggerFactory.getLogger(HostServer.class);

    private final AnnotationConfigApplicationContext application;
    private final AnnotationConfigWebApplicationContext dashboard;
    private final Server server;

    /**
     * @param port {@code 0} = any free port
     * @param dashboardProperties overrides of {@code dashboard.properties}, e.g. another reporting database
     */
    public HostServer(int port, Map<String, Object> dashboardProperties) throws Exception {
        // ---- as before: the application context ----
        application = new AnnotationConfigApplicationContext(AppConfig.class);

        // ---- new: the context of the dashboard API, a child of the application context ----
        dashboard = new AnnotationConfigWebApplicationContext();
        dashboard.setParent(application);
        dashboard.getEnvironment().getPropertySources().addFirst(new MapPropertySource("overrides", dashboardProperties));
        dashboard.register(DashboardApiConfiguration.class);

        server = new Server(port);
        ServletContextHandler handler = new ServletContextHandler("/");
        // as before: the login and the REST API of the application
        handler.addFilter(new FilterHolder(new AppLogin()), "/api/*", EnumSet.of(DispatcherType.REQUEST));
        handler.addServlet(new ServletHolder("orders-api", new OrdersApiServlet(application.getBean(OrderService.class))), "/api/*");
        // new: the longer mapping wins, so /api/bi/* never reaches the servlet above
        ServletHolder dashboardApi = new ServletHolder("dashboard-api", new DispatcherServlet(dashboard));
        dashboardApi.setInitOrder(1); // start with the server: Liquibase and the dataset registration fail fast
        handler.addServlet(dashboardApi, "/api/bi/*");
        server.setHandler(handler);
        try {
            server.start();
        } catch (Exception e) {
            close();
            throw e;
        }
    }

    public int port() {
        return ((ServerConnector) server.getConnectors()[0]).getLocalPort();
    }

    /** The application context (parent). */
    public ApplicationContext application() {
        return application;
    }

    /** The context of the dashboard API (child). */
    public ApplicationContext dashboard() {
        return dashboard;
    }

    @Override
    public void close() {
        try {
            server.stop(); // destroys the DispatcherServlet and closes its context
        } catch (Exception e) {
            throw new IllegalStateException("Cannot stop Jetty", e);
        } finally {
            application.close();
        }
    }

    /** Starts the server with a few orders: {@code ./gradlew -p examples/plain-spring-host run}. */
    public static void main(String[] args) throws Exception {
        int port = args.length > 0 ? Integer.parseInt(args[0]) : 8080;
        try (HostServer host = new HostServer(port, Map.of())) {
            OrderService orders = host.application().getBean(OrderService.class);
            long b2b = orders.addCustomer("B2B");
            long b2c = orders.addCustomer("B2C");
            LocalDateTime day = LocalDateTime.parse("2026-03-01T10:00:00");
            orders.addOrderLine(b2b, day, "EMEA", new BigDecimal("1200.00"));
            orders.addOrderLine(b2b, day.plusDays(1), "AMER", new BigDecimal("830.50"));
            orders.addOrderLine(b2c, day.plusDays(2), "EMEA", new BigDecimal("59.90"));
            orders.cancel(orders.addOrderLine(b2c, day.plusDays(3), "APAC", new BigDecimal("15.00")));
            // in a real application a scheduler calls the export
            int rows = host.dashboard().getBean(OrderFactsExport.class).run();
            log.info("Dashboard API on http://localhost:{}/api/bi/v1 ({} rows in bi.order_facts), users: viewer, editor, clerk",
                    host.port(), rows);
            host.server.join();
        }
    }
}

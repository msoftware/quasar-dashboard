package com.example.app;

import com.example.app.bi.DashboardApiConfiguration;
import com.example.app.bi.OrderFactsExport;
import jakarta.servlet.DispatcherType;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.EnumSet;
import java.util.Map;
import org.eclipse.jetty.ee11.servlet.DefaultServlet;
import org.eclipse.jetty.ee11.servlet.FilterHolder;
import org.eclipse.jetty.ee11.servlet.ServletContextHandler;
import org.eclipse.jetty.ee11.servlet.ServletHolder;
import org.eclipse.jetty.http.HttpCookie;
import org.eclipse.jetty.server.Server;
import org.eclipse.jetty.server.ServerConnector;
import org.eclipse.jetty.util.resource.ResourceFactory;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.DispatcherServlet;

/**
 * The application on embedded Jetty. What exists today: the application context, the login filter,
 * the REST API on {@code /api/*} and the built frontend as static files. New: a second servlet, a
 * Spring MVC {@code DispatcherServlet} on {@code /api/bi/*}, whose own context holds everything of
 * the dashboard API.
 */
public final class HostServer implements AutoCloseable {

    private static final Logger log = LoggerFactory.getLogger(HostServer.class);

    /** The build output of {@code frontend/}, relative to the project directory. */
    private static final Path FRONTEND_BUILD = Path.of("frontend", "dist", "spa");

    private final AnnotationConfigApplicationContext application;
    private final AnnotationConfigWebApplicationContext dashboard;
    private final Server server;

    /** The APIs only, without a frontend. */
    public HostServer(int port, Map<String, Object> dashboardProperties) throws Exception {
        this(port, dashboardProperties, null);
    }

    /**
     * @param port {@code 0} = any free port
     * @param dashboardProperties overrides of {@code dashboard.properties}, e.g. another reporting database
     * @param frontend directory with the built single page application, {@code null} = none
     */
    public HostServer(int port, Map<String, Object> dashboardProperties, Path frontend) throws Exception {
        // ---- as before: the application context ----
        application = new AnnotationConfigApplicationContext(AppConfig.class);

        // ---- new: the context of the dashboard API, a child of the application context ----
        dashboard = new AnnotationConfigWebApplicationContext();
        dashboard.setParent(application);
        dashboard.getEnvironment().getPropertySources().addFirst(new MapPropertySource("overrides", dashboardProperties));
        dashboard.register(DashboardApiConfiguration.class);

        server = new Server(port);
        ServletContextHandler handler = new ServletContextHandler("/", ServletContextHandler.SESSIONS);
        // the session cookie of the login: not readable by scripts, never sent from foreign pages
        handler.getSessionHandler().setHttpOnly(true);
        handler.getSessionHandler().setSameSite(HttpCookie.SameSite.STRICT);
        // as before: the login and the REST API of the application
        handler.addFilter(new FilterHolder(new AppLogin()), "/api/*", EnumSet.of(DispatcherType.REQUEST));
        handler.addServlet(new ServletHolder("session-api", new SessionServlet()), "/api/session");
        handler.addServlet(new ServletHolder("orders-api", new OrdersApiServlet(application.getBean(OrderService.class))), "/api/*");
        // new: the longer mapping wins, so /api/bi/* never reaches the servlet above
        ServletHolder dashboardApi = new ServletHolder("dashboard-api", new DispatcherServlet(dashboard));
        dashboardApi.setInitOrder(1); // start with the server: Liquibase and the dataset registration fail fast
        handler.addServlet(dashboardApi, "/api/bi/*");
        // as before: the frontend, built by `pnpm build` in frontend/ (hash routing, so no fallback is needed)
        if (frontend != null) {
            handler.setBaseResource(ResourceFactory.of(handler).newResource(frontend));
            handler.setWelcomeFiles(new String[] {"index.html"});
            ServletHolder files = new ServletHolder("frontend", DefaultServlet.class);
            files.setInitParameter("dirAllowed", "false");
            handler.addServlet(files, "/");
        }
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

    /**
     * Starts the server with a few orders: {@code ./gradlew -p examples/plain-spring-host run}.
     * Arguments: {@code [port] [frontend directory]}; without a directory the build output of
     * {@code frontend/} is served if it exists.
     */
    public static void main(String[] args) throws Exception {
        int port = args.length > 0 ? Integer.parseInt(args[0]) : 8080;
        Path frontend = args.length > 1 ? Path.of(args[1]) : FRONTEND_BUILD;
        boolean hasFrontend = Files.isRegularFile(frontend.resolve("index.html"));
        try (HostServer host = new HostServer(port, Map.of(), hasFrontend ? frontend.toAbsolutePath() : null)) {
            DemoData.seed(host.application().getBean(OrderService.class));
            // in a real application a scheduler calls the export
            int rows = host.dashboard().getBean(OrderFactsExport.class).run();
            log.info("Dashboard API on http://localhost:{}/api/bi/v1 ({} rows in bi.order_facts), users: viewer, editor, clerk",
                    host.port(), rows);
            if (hasFrontend) log.info("Frontend on http://localhost:{}/ (from {})", host.port(), frontend.toAbsolutePath());
            else log.info("No frontend build in {}: run `pnpm build` in frontend/ or start its dev server", frontend.toAbsolutePath());
            host.server.join();
        }
    }
}

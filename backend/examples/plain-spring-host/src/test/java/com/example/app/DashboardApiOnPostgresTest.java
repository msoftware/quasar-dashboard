package com.example.app;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.io.IOException;
import java.util.Map;
import org.junit.AfterClass;
import org.junit.BeforeClass;

/**
 * The same tests with a real PostgreSQL as reporting database (embedded binaries, no Docker): the
 * database the guide recommends for production.
 */
public class DashboardApiOnPostgresTest extends AbstractDashboardApiTest {

    private static EmbeddedPostgres postgres;

    @BeforeClass
    public static void start() throws Exception {
        postgres = EmbeddedPostgres.builder().start();
        startHost(Map.of(
                "bi.datasource.url", postgres.getJdbcUrl("postgres", "postgres"),
                "bi.datasource.username", "postgres",
                "bi.datasource.password", ""));
    }

    @AfterClass
    public static void stopPostgres() throws IOException {
        if (postgres != null) postgres.close();
    }
}

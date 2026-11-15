package com.example.app;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.io.IOException;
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
        startHost(ReportingDatabases.of(postgres));
    }

    @AfterClass
    public static void stopPostgres() throws IOException {
        if (postgres != null) postgres.close();
    }
}

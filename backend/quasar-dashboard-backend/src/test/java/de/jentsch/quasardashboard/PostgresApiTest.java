package de.jentsch.quasardashboard;

import de.jentsch.quasardashboard.support.EmbeddedPostgresDatabase;
import org.junit.jupiter.api.Nested;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * The REST tests against a real PostgreSQL: metadata SQL (identities, generated keys, booleans,
 * text columns) and the query engine.
 */
class PostgresApiTest {

    @DynamicPropertySource
    static void postgres(DynamicPropertyRegistry registry) {
        EmbeddedPostgresDatabase.register(registry);
    }

    @Nested
    class Lists extends ListApiTest {}

    @Nested
    class Datasets extends DatasetApiTest {}

    @Nested
    class Charts extends ChartApiTest {}

    @Nested
    class Dashboards extends DashboardApiTest {}

    @Nested
    class ChartData extends ChartDataApiTest {}

    @Nested
    class DashboardSlugRace extends DashboardSlugRaceTest {}

    @Nested
    class Validation extends ValidationApiTest {}

    @Nested
    class WriteSafety extends WriteSafetyApiTest {}
}

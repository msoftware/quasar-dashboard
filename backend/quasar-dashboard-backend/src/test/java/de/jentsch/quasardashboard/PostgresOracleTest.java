package de.jentsch.quasardashboard;

import de.jentsch.quasardashboard.support.EmbeddedPostgresDatabase;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** The oracle cases against a real PostgreSQL (PostgreSQL dialect: date_trunc, date_bin, COLLATE "C"). */
class PostgresOracleTest extends OracleTest {

    @DynamicPropertySource
    static void postgres(DynamicPropertyRegistry registry) {
        EmbeddedPostgresDatabase.register(registry);
    }
}

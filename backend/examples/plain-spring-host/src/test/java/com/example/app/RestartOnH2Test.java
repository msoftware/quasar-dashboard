package com.example.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import com.example.app.bi.LowerCaseH2Database;
import java.sql.Connection;
import java.util.UUID;
import liquibase.CatalogAndSchema.CatalogAndSchemaCase;
import liquibase.database.Database;
import liquibase.database.DatabaseFactory;
import liquibase.database.jvm.JdbcConnection;
import liquibase.integration.spring.SpringLiquibase;
import org.junit.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

/**
 * A restart on the same H2 reporting database. Without {@link LowerCaseH2Database} the second start
 * fails: Liquibase assumes upper case names, does not find its table {@code databasechangelog} in
 * a database with {@code DATABASE_TO_LOWER} and tries to create it again.
 */
public class RestartOnH2Test {

    private static DriverManagerDataSource h2(String settings) {
        return new DriverManagerDataSource("jdbc:h2:mem:restart-" + UUID.randomUUID() + settings + ";DB_CLOSE_DELAY=-1", "sa", "");
    }

    private static void runChangelog(DriverManagerDataSource dataSource) throws Exception {
        SpringLiquibase liquibase = new SpringLiquibase();
        liquibase.setDataSource(dataSource);
        liquibase.setChangeLog("classpath:db/bi/changelog.xml");
        liquibase.afterPropertiesSet();
    }

    @Test
    public void aRestartKeepsSchemaDatasetsAndDashboards() throws Exception {
        // one database for both starts, kept by DB_CLOSE_DELAY
        RestartOnPostgresTest.restartKeepsSchemaDatasetsAndDashboards(ReportingDatabases.freshH2());
    }

    /** The class replaces Liquibase's own for every H2 connection, so it must not change plain H2. */
    @Test
    public void liquibaseStillWorksOnH2WithUpperCaseNames() throws Exception {
        DriverManagerDataSource upperCase = h2("");
        runChangelog(upperCase);
        runChangelog(upperCase);

        JdbcTemplate jdbc = new JdbcTemplate(upperCase);
        assertEquals(Integer.valueOf(2), jdbc.queryForObject("SELECT COUNT(*) FROM DATABASECHANGELOG", Integer.class));
        assertEquals(Integer.valueOf(1), jdbc.queryForObject(
                "SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = 'BI' AND TABLE_NAME = 'ORDER_FACTS'", Integer.class));
    }

    @Test
    public void asksTheDriverHowNamesAreStored() throws Exception {
        try (Connection lower = h2(";DATABASE_TO_LOWER=TRUE").getConnection();
                Connection upper = h2("").getConnection()) {
            Database forLower = DatabaseFactory.getInstance().findCorrectDatabaseImplementation(new JdbcConnection(lower));
            assertSame(LowerCaseH2Database.class, forLower.getClass());
            assertEquals("databasechangelog", forLower.correctObjectName("DATABASECHANGELOG", liquibase.structure.core.Table.class));
            assertEquals(CatalogAndSchemaCase.LOWER_CASE, forLower.getSchemaAndCatalogCase());

            Database forUpper = DatabaseFactory.getInstance().findCorrectDatabaseImplementation(new JdbcConnection(upper));
            assertSame(LowerCaseH2Database.class, forUpper.getClass());
            assertEquals("DATABASECHANGELOG", forUpper.correctObjectName("databasechangelog", liquibase.structure.core.Table.class));
            assertEquals(CatalogAndSchemaCase.UPPER_CASE, forUpper.getSchemaAndCatalogCase());

            assertTrue(lower.getMetaData().storesLowerCaseIdentifiers());
            assertFalse(upper.getMetaData().storesLowerCaseIdentifiers());
        }
    }
}

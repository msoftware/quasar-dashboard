package com.example.app.bi;

import java.sql.SQLException;
import liquibase.CatalogAndSchema;
import liquibase.database.DatabaseConnection;
import liquibase.database.core.H2Database;
import liquibase.database.jvm.JdbcConnection;
import liquibase.exception.DatabaseException;

/**
 * Liquibase on an H2 database that runs with {@code DATABASE_TO_LOWER=TRUE}, the setting the
 * dashboard library needs on H2.
 *
 * <p>Liquibase's {@link H2Database} assumes that H2 stores unquoted names in upper case. With
 * {@code DATABASE_TO_LOWER} they are stored in lower case, so on a second start Liquibase looks for
 * {@code DATABASECHANGELOG}, does not find its own table {@code databasechangelog}, tries to create
 * it again and fails with "Table databasechangelog already exists". This class asks the JDBC driver
 * how the database stores names instead of assuming it.
 *
 * <p>Liquibase finds the class through {@code META-INF/services/liquibase.database.Database} and
 * uses it for every H2 connection (it takes the implementation with the highest priority per
 * database type). On an H2 database without the setting it behaves like Liquibase's own class.
 *
 * <p>Only needed for H2. PostgreSQL, the reporting database in production, is not affected.
 */
public class LowerCaseH2Database extends H2Database {

    /** Above Liquibase's own H2 class. */
    @Override
    public int getPriority() {
        return PRIORITY_DATABASE;
    }

    @Override
    public void setConnection(DatabaseConnection conn) {
        this.unquotedObjectsAreUppercased = !storesLowerCase(conn);
        super.setConnection(conn);
    }

    /** Schema and catalog names follow the same rule as table names. */
    @Override
    public CatalogAndSchema.CatalogAndSchemaCase getSchemaAndCatalogCase() {
        return Boolean.FALSE.equals(unquotedObjectsAreUppercased)
                ? CatalogAndSchema.CatalogAndSchemaCase.LOWER_CASE
                : super.getSchemaAndCatalogCase();
    }

    /** {@code true} if the database stores unquoted names in lower case ({@code DATABASE_TO_LOWER}). */
    static boolean storesLowerCase(DatabaseConnection conn) {
        if (!(conn instanceof JdbcConnection jdbc)) return false; // offline: Liquibase's assumption
        try {
            return jdbc.getMetaData().storesLowerCaseIdentifiers();
        } catch (SQLException | DatabaseException e) {
            throw new IllegalStateException("Cannot read how the H2 database stores names", e);
        }
    }
}

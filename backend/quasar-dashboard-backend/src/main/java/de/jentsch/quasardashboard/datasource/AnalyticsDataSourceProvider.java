package de.jentsch.quasardashboard.datasource;

import de.jentsch.quasardashboard.model.Models.DatabaseRef;
import javax.sql.DataSource;

/**
 * Maps a logical database of the metadata ({@code qd_database}) to the JDBC {@link DataSource}
 * that holds its tables. The default implementation returns the application's primary data source
 * for every database; register an own bean to route databases to different connections.
 */
@FunctionalInterface
public interface AnalyticsDataSourceProvider {

    DataSource dataSource(DatabaseRef database);
}

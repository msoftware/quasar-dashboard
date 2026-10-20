package de.jentsch.quasardashboard.sql;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import javax.sql.DataSource;
import org.springframework.jdbc.datasource.DataSourceUtils;

/** Resolves the {@link SqlDialect} of a {@link DataSource} (by database product name, cached). */
public class SqlDialects {

    private final List<SqlDialect> dialects;
    private final Map<DataSource, SqlDialect> cache = new ConcurrentHashMap<>();

    public SqlDialects(List<SqlDialect> dialects) {
        this.dialects = List.copyOf(dialects);
    }

    public SqlDialect forDataSource(DataSource dataSource) {
        return cache.computeIfAbsent(dataSource, this::detect);
    }

    /** The dialect for a product name ({@code DatabaseMetaData.getDatabaseProductName()}). */
    public SqlDialect forProductName(String productName) {
        return dialects.stream()
                .filter(d -> d.supports(productName))
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("No SqlDialect for database \"" + productName
                        + "\" – register a de.jentsch.quasardashboard.sql.SqlDialect bean"));
    }

    private SqlDialect detect(DataSource dataSource) {
        Connection connection = DataSourceUtils.getConnection(dataSource);
        try {
            return forProductName(connection.getMetaData().getDatabaseProductName());
        } catch (SQLException e) {
            throw new IllegalStateException("Cannot determine the database product", e);
        } finally {
            DataSourceUtils.releaseConnection(connection, dataSource);
        }
    }
}

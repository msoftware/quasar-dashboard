package de.jentsch.quasardashboard.sql;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.List;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;

/** The readable SQL of the "Query" tab and the detection of the database dialect. */
class SqlTest {

    @Test
    void keepsQuotesInsideIdentifiersAndStringsLiteral() {
        Sql sql = new Sql("SELECT \"it's ?\", 'say \"?\"', ? FROM t WHERE a = ? AND b = ?", Arrays.asList(1, "x"));
        assertThat(sql.display()).isEqualTo("SELECT \"it's ?\", 'say \"?\"', 1 FROM t WHERE a = 'x' AND b = ?");
        assertThat(new Sql("SELECT 1", List.of()).display()).isEqualTo("SELECT 1");
    }

    @Test
    void reportsUnreadableDatabaseMetadata() throws SQLException {
        DataSource dataSource = mock(DataSource.class);
        Connection connection = mock(Connection.class);
        when(dataSource.getConnection()).thenReturn(connection);
        when(connection.getMetaData()).thenThrow(new SQLException("gone"));
        SqlDialects dialects = new SqlDialects(List.of(new H2Dialect()));
        assertThatThrownBy(() -> dialects.forDataSource(dataSource))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("Cannot determine the database product")
                .hasCauseInstanceOf(SQLException.class);
    }

    @Test
    void cachesTheDialectPerDataSource() throws SQLException {
        DataSource dataSource = mock(DataSource.class);
        Connection connection = mock(Connection.class);
        DatabaseMetaData metaData = mock(DatabaseMetaData.class);
        when(dataSource.getConnection()).thenReturn(connection);
        when(connection.getMetaData()).thenReturn(metaData);
        when(metaData.getDatabaseProductName()).thenReturn("PostgreSQL");
        SqlDialects dialects = new SqlDialects(List.of(new H2Dialect(), new PostgresDialect()));
        assertThat(dialects.forDataSource(dataSource).name()).isEqualTo("postgresql");
        assertThat(dialects.forDataSource(dataSource)).isSameAs(dialects.forDataSource(dataSource));
        verify(dataSource, times(1)).getConnection();
    }
}

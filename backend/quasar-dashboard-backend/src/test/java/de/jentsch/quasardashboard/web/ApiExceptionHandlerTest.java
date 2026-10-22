package de.jentsch.quasardashboard.web;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.SQLException;
import java.sql.SQLTimeoutException;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.jdbc.UncategorizedSQLException;

/** Which database errors count as timeouts (504 {@code BACKEND_TIMEOUT_ERROR}). */
class ApiExceptionHandlerTest {

    @Test
    void recognizesTimeoutsByTypeAndSqlState() {
        assertThat(ApiExceptionHandler.isTimeout(new QueryTimeoutException("slow"))).isTrue();
        // PostgreSQL: statement_timeout or Statement.setQueryTimeout → SQLSTATE 57014
        assertThat(ApiExceptionHandler.isTimeout(new UncategorizedSQLException("q", "SELECT 1",
                new SQLException("canceling statement due to statement timeout", "57014")))).isTrue();
        assertThat(ApiExceptionHandler.isTimeout(new DataAccessResourceFailureException("x", new SQLTimeoutException("t")))).isTrue();
        assertThat(ApiExceptionHandler.isTimeout(new UncategorizedSQLException("q", "SELECT 1",
                new SQLException("syntax error", "42601")))).isFalse();
        assertThat(ApiExceptionHandler.isTimeout(new DataAccessResourceFailureException("no cause"))).isFalse();
    }
}

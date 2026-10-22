package de.jentsch.quasardashboard.web;

import de.jentsch.quasardashboard.error.ApiException;
import de.jentsch.quasardashboard.error.QueryValidationException;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import de.jentsch.quasardashboard.autoconfigure.QuasarDashboardProperties;
import java.sql.SQLException;
import java.sql.SQLTimeoutException;
import java.util.UUID;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * Superset-like error bodies for the controllers of this library (and only these, so the host's
 * own error handling stays untouched).
 */
@RestControllerAdvice(assignableTypes = {
    DatabaseController.class, DatasetController.class, ChartController.class, DashboardController.class
})
@Order(Ordered.HIGHEST_PRECEDENCE)
public class ApiExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    private final QuasarDashboardProperties properties;

    public ApiExceptionHandler(QuasarDashboardProperties properties) {
        this.properties = properties;
    }

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<Responses.Error> api(ApiException e) {
        return ResponseEntity.status(e.status()).body(new Responses.Error(e.body(), null));
    }

    /** 422 with an {@code errors[]} entry ({@code error_type}, {@code extra}). */
    @ExceptionHandler(QueryValidationException.class)
    public ResponseEntity<Responses.Error> query(QueryValidationException e) {
        Responses.ErrorItem item = new Responses.ErrorItem(e.getMessage(), e.errorType(), "error", e.extra());
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_CONTENT).body(new Responses.Error(e.getMessage(), List.of(item)));
    }

    /** SQL failed in the database (e.g. an invalid saved metric expression). */
    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<Responses.Error> database(DataAccessException e) {
        String reference = UUID.randomUUID().toString().substring(0, 8);
        if (isTimeout(e)) {
            log.warn("Query timed out [{}]", reference, e);
            String message = "The query took too long and was cancelled (reference " + reference + ").";
            return ResponseEntity.status(HttpStatus.GATEWAY_TIMEOUT)
                    .body(new Responses.Error(message, List.of(new Responses.ErrorItem(message, "BACKEND_TIMEOUT_ERROR", "error", Map.of()))));
        }
        log.warn("Query failed [{}]", reference, e);
        // the database's message names tables, columns and SQL: only for development
        String message = properties.isExposeDatabaseErrors()
                ? "Database error: " + e.getMostSpecificCause().getMessage()
                : "Database error (reference " + reference + ")";
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(new Responses.Error(message, List.of(new Responses.ErrorItem(message, "GENERIC_DB_ENGINE_ERROR", "error", Map.of()))));
    }

    /** A statement cancelled by its time limit (SQLSTATE 57014 or a {@link SQLTimeoutException}). */
    static boolean isTimeout(DataAccessException e) {
        if (e instanceof QueryTimeoutException) return true;
        for (Throwable t = e; t != null; t = t.getCause()) {
            if (t instanceof SQLTimeoutException) return true;
            if (t instanceof SQLException sql && "57014".equals(sql.getSQLState())) return true;
        }
        return false;
    }

    @ExceptionHandler(RuntimeException.class)
    public ResponseEntity<Responses.Error> unexpected(RuntimeException e) {
        log.error("Unexpected error", e);
        String message = "Internal server error";
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(new Responses.Error(message, List.of(new Responses.ErrorItem(message, "GENERIC_BACKEND_ERROR", "error", Map.of()))));
    }
}

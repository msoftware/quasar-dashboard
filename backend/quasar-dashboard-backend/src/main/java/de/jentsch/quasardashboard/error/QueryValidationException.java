package de.jentsch.quasardashboard.error;

import java.util.Map;

/**
 * Semantically invalid query (unknown column or metric, wrong operator, invalid time range …).
 * Answered with HTTP 422 and an {@code errors[]} entry carrying {@link #errorType()}.
 */
public class QueryValidationException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    public static final String INVALID_QUERY = "INVALID_QUERY_ERROR";
    public static final String INVALID_COLUMN = "INVALID_COLUMN_ERROR";
    public static final String INVALID_METRIC = "INVALID_METRIC_ERROR";
    public static final String INVALID_OPERATOR = "INVALID_OPERATOR_ERROR";
    public static final String INVALID_TIME_GRAIN = "INVALID_TIME_GRAIN_ERROR";
    public static final String INVALID_TIME_RANGE = "INVALID_TIME_RANGE_ERROR";
    public static final String INVALID_ORDERBY = "INVALID_ORDERBY_ERROR";
    public static final String DUPLICATE_METRIC_LABEL = "DUPLICATE_METRIC_LABEL_ERROR";

    private final String errorType;
    private final transient Map<String, Object> extra;

    public QueryValidationException(String message) {
        this(message, INVALID_QUERY, Map.of());
    }

    public QueryValidationException(String message, String errorType) {
        this(message, errorType, Map.of());
    }

    public QueryValidationException(String message, String errorType, Map<String, Object> extra) {
        super(message);
        this.errorType = errorType;
        this.extra = Map.copyOf(extra);
    }

    public String errorType() {
        return errorType;
    }

    public Map<String, Object> extra() {
        return extra;
    }
}

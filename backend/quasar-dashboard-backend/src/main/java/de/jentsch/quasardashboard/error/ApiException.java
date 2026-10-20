package de.jentsch.quasardashboard.error;

import java.util.List;
import java.util.Map;

/**
 * An error with an HTTP status and a Superset-like body. {@code message} is either a text or a map
 * of field errors ({@code {"slug": ["Slug already exists."]}}).
 */
public class ApiException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    private final int status;
    private final transient Object body;

    public ApiException(int status, Object body) {
        super(body instanceof String text ? text : "Validation error");
        this.status = status;
        this.body = body;
    }

    public int status() {
        return status;
    }

    /** The value of the {@code message} property of the error body. */
    public Object body() {
        return body;
    }

    /** 400 with a text message. */
    public static ApiException badRequest(String message) {
        return new ApiException(400, message);
    }

    /** 400 with field errors. */
    public static ApiException badRequest(Map<String, List<String>> fieldErrors) {
        return new ApiException(400, fieldErrors);
    }

    /** 400 with one field error. */
    public static ApiException badRequest(String field, String error) {
        return new ApiException(400, Map.of(field, List.of(error)));
    }

    /** 404 "{@code <what>} not found". */
    public static ApiException notFound(String what) {
        return new ApiException(404, what + " not found");
    }

    /** 409 with field errors. */
    public static ApiException conflict(String field, String error) {
        return new ApiException(409, Map.of(field, List.of(error)));
    }
}

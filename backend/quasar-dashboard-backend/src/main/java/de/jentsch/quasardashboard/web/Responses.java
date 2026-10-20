package de.jentsch.quasardashboard.web;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import java.util.Map;

/** Response envelopes of the REST API. */
public final class Responses {

    private Responses() {}

    /** {@code { "id": 1, "result": { … } }} */
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record Single<T>(long id, T result) {}

    /** {@code { "count": 42, "ids": [ … ], "result": [ … ] }} – {@code count} is before pagination. */
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record Page<T>(long count, List<Long> ids, List<T> result) {}

    /** {@code { "result": … }} */
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record Result<T>(T result) {}

    /** {@code { "result": [values], "count": n }} of the column values endpoint. */
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record ColumnValues(List<Object> result, long count) {}

    /** {@code { "message": "OK" }} */
    public record Message(String message) {
        public static final Message OK = new Message("OK");
    }

    /** Superset-like error body; {@code message} is a text or field errors. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Error(Object message, List<ErrorItem> errors) {}

    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record ErrorItem(
            String message,
            @com.fasterxml.jackson.annotation.JsonProperty("error_type") String errorType,
            String level,
            Map<String, Object> extra) {}
}

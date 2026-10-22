package de.jentsch.quasardashboard.web;

import de.jentsch.quasardashboard.error.ApiException;
import de.jentsch.quasardashboard.metadata.MetadataStore;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.function.ToLongFunction;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Request parsing and response helpers shared by the controllers. */
final class RequestSupport {

    private RequestSupport() {}

    /** Path id: a positive integer, otherwise 404 "{@code <what>} not found" (as the reference). */
    static long id(String raw, String what) {
        try {
            long id = Long.parseLong(raw);
            if (id > 0) return id;
        } catch (NumberFormatException e) {
            // fall through
        }
        throw ApiException.notFound(what);
    }

    /** The request body as JSON (any content type), 400 if it is missing or invalid. */
    static JsonNode body(JsonMapper mapper, String body) {
        if (body == null || body.isBlank()) throw ApiException.badRequest("Request body must be valid JSON");
        try {
            return mapper.readTree(body);
        } catch (JacksonException e) {
            throw ApiException.badRequest("Request body must be valid JSON");
        }
    }

    static <T> Responses.Page<T> page(MetadataStore.PageResult<T> page, ToLongFunction<T> id) {
        List<Long> ids = page.items().stream().map(id::applyAsLong).toList();
        return new Responses.Page<>(page.count(), ids, page.items());
    }

    /** {@code text/csv; charset=utf-8} with {@code Content-Disposition: attachment; filename="…"}. */
    static ResponseEntity<byte[]> csv(String rawFilename, String content) {
        // the chart name comes from users: no control characters (header injection), quotes or backslashes
        String filename = rawFilename.replaceAll("[\\p{Cntrl}\"\\\\]", "");
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.CONTENT_TYPE, "text/csv; charset=utf-8");
        boolean ascii = StandardCharsets.US_ASCII.newEncoder().canEncode(filename);
        headers.set(HttpHeaders.CONTENT_DISPOSITION, ascii
                ? "attachment; filename=\"" + filename + "\""
                : ContentDisposition.attachment().filename(filename, StandardCharsets.UTF_8).build().toString());
        return ResponseEntity.ok().headers(headers).body(content.getBytes(StandardCharsets.UTF_8));
    }
}

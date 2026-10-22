package de.jentsch.quasardashboard.service;

import de.jentsch.quasardashboard.error.ApiException;
import de.jentsch.quasardashboard.json.JsonNodes;
import tools.jackson.databind.JsonNode;

/**
 * Optimistic locking of charts and dashboards: a {@code PUT} body may carry the {@code version} it
 * is based on. If someone else changed the resource in between, the write is refused with 409.
 * Without {@code version} the write is not checked.
 */
final class Versions {

    private Versions() {}

    /**
     * The expected version of the body, {@code null} if absent.
     *
     * @throws ApiException 400 if {@code version} is not an integer
     */
    static Long expected(JsonNode body) {
        JsonNode version = JsonNodes.prop(body, "version");
        if (JsonNodes.isNullish(version)) return null;
        return JsonNodes.longValue(version).orElseThrow(() -> ApiException.badRequest("version", "Must be an integer."));
    }

    /** Refuses the write if the stored version differs from the expected one. */
    static void check(Long expected, long current, String what) {
        if (expected != null && expected != current) throw stale(what);
    }

    /** 409 {@code {"version": ["<what> was changed by someone else. Reload and try again."]}}. */
    static ApiException stale(String what) {
        return ApiException.conflict("version", what + " was changed by someone else. Reload and try again.");
    }
}

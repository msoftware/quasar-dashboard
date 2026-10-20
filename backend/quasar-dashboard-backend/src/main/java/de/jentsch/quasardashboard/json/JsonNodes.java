package de.jentsch.quasardashboard.json;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import tools.jackson.databind.JsonNode;

/**
 * Null- and type-safe accessors for request JSON. Jackson 3 throws on {@code stringValue()} of
 * non-string nodes; these helpers return {@link Optional#empty()} instead, so validation code can
 * produce its own error messages.
 */
public final class JsonNodes {

    private JsonNodes() {}

    /** The property or {@code null} if it is missing (a JSON {@code null} is returned as node). */
    public static JsonNode prop(JsonNode node, String name) {
        if (node == null || !node.isObject()) return null;
        JsonNode value = node.get(name);
        return value == null || value.isMissingNode() ? null : value;
    }

    /** {@code true} if the property exists (also when it is JSON {@code null}). */
    public static boolean has(JsonNode node, String name) {
        return prop(node, name) != null;
    }

    /** {@code true} for a missing property or JSON {@code null}. */
    public static boolean isNullish(JsonNode node) {
        return node == null || node.isNull() || node.isMissingNode();
    }

    public static Optional<String> string(JsonNode node) {
        return node != null && node.isString() ? Optional.of(node.stringValue()) : Optional.empty();
    }

    public static Optional<String> string(JsonNode node, String name) {
        return string(prop(node, name));
    }

    /** An integral number that fits an {@code int}. */
    public static Optional<Integer> integer(JsonNode node) {
        if (node == null || !node.isIntegralNumber() || !node.canConvertToInt()) return Optional.empty();
        return Optional.of(node.intValue());
    }

    public static Optional<Integer> integer(JsonNode node, String name) {
        return integer(prop(node, name));
    }

    /** An integral number that fits a {@code long}. */
    public static Optional<Long> longValue(JsonNode node) {
        if (node == null || !node.isIntegralNumber() || !node.canConvertToLong()) return Optional.empty();
        return Optional.of(node.longValue());
    }

    public static Optional<Boolean> bool(JsonNode node) {
        return node != null && node.isBoolean() ? Optional.of(node.booleanValue()) : Optional.empty();
    }

    /** The elements of an array node (empty for other nodes). */
    public static List<JsonNode> elements(JsonNode node) {
        List<JsonNode> out = new ArrayList<>();
        if (node != null && node.isArray()) node.values().forEach(out::add);
        return out;
    }

    /**
     * JavaScript's {@code String(value)} for scalars: strings as is, numbers in their JSON text,
     * booleans as {@code true}/{@code false}, {@code null} as {@code "null"}.
     */
    public static String scalarText(JsonNode node) {
        if (node == null || node.isNull()) return "null";
        if (node.isString()) return node.stringValue();
        if (node.isNumber()) return numberText(node);
        if (node.isBoolean()) return Boolean.toString(node.booleanValue());
        return node.toString();
    }

    /** JSON number as JavaScript prints it ({@code 1.0 → "1"}, {@code 1.50 → "1.5"}). */
    public static String numberText(JsonNode node) {
        if (node.isIntegralNumber()) return node.bigIntegerValue().toString();
        java.math.BigDecimal value = node.decimalValue().stripTrailingZeros();
        return value.scale() <= 0 ? value.toBigInteger().toString() : value.toPlainString();
    }
}

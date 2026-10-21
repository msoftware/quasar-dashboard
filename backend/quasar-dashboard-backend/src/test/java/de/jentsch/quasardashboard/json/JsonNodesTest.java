package de.jentsch.quasardashboard.json;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.MissingNode;

/** Null- and type-safe accessors for request JSON. */
class JsonNodesTest {

    private static final JsonMapper MAPPER = JsonMapper.builder().build();

    private static JsonNode json(String text) {
        return MAPPER.readTree(text);
    }

    @Test
    void readsPropertiesOfObjectsOnly() {
        JsonNode node = json("{\"a\":1,\"n\":null}");
        assertThat(JsonNodes.prop(node, "a").intValue()).isEqualTo(1);
        assertThat(JsonNodes.prop(node, "n").isNull()).isTrue();
        assertThat(JsonNodes.prop(node, "missing")).isNull();
        assertThat(JsonNodes.prop(json("[1]"), "a")).isNull();
        assertThat(JsonNodes.prop(null, "a")).isNull();
        assertThat(JsonNodes.has(node, "n")).isTrue();
        assertThat(JsonNodes.has(node, "missing")).isFalse();
        assertThat(JsonNodes.isNullish(null)).isTrue();
        assertThat(JsonNodes.isNullish(MissingNode.getInstance())).isTrue();
        assertThat(JsonNodes.isNullish(JsonNodes.prop(node, "n"))).isTrue();
        assertThat(JsonNodes.isNullish(JsonNodes.prop(node, "a"))).isFalse();
    }

    @Test
    void returnsTypedValuesOnlyForMatchingNodes() {
        JsonNode node = json("""
                {"s":"x","i":7,"big":4294967296,"huge":123456789012345678901234567890,"d":1.5,"b":true}""");
        assertThat(JsonNodes.string(node, "s")).contains("x");
        assertThat(JsonNodes.string(node, "i")).isEmpty();
        assertThat(JsonNodes.string(null)).isEmpty();
        assertThat(JsonNodes.integer(node, "i")).contains(7);
        assertThat(JsonNodes.integer(node, "big")).isEmpty();
        assertThat(JsonNodes.integer(node, "d")).isEmpty();
        assertThat(JsonNodes.integer(node, "missing")).isEmpty();
        assertThat(JsonNodes.longValue(node.get("big"))).contains(4294967296L);
        assertThat(JsonNodes.longValue(node.get("huge"))).isEmpty();
        assertThat(JsonNodes.longValue(node.get("d"))).isEmpty();
        assertThat(JsonNodes.longValue(null)).isEmpty();
        assertThat(JsonNodes.bool(node.get("b"))).contains(true);
        assertThat(JsonNodes.bool(node.get("s"))).isEmpty();
        assertThat(JsonNodes.bool(null)).isEmpty();
    }

    @Test
    void listsElementsOfArraysOnly() {
        assertThat(JsonNodes.elements(json("[1,\"a\",null]"))).hasSize(3);
        assertThat(JsonNodes.elements(json("{\"a\":1}"))).isEmpty();
        assertThat(JsonNodes.elements(null)).isEmpty();
    }

    @Test
    void printsScalarsLikeJavaScriptsString() {
        assertThat(JsonNodes.scalarText(null)).isEqualTo("null");
        assertThat(JsonNodes.scalarText(json("null"))).isEqualTo("null");
        assertThat(JsonNodes.scalarText(json("\"a b\""))).isEqualTo("a b");
        assertThat(JsonNodes.scalarText(json("false"))).isEqualTo("false");
        assertThat(JsonNodes.scalarText(json("1.0"))).isEqualTo("1");
        assertThat(JsonNodes.scalarText(json("1.50"))).isEqualTo("1.5");
        assertThat(JsonNodes.scalarText(json("-0.25"))).isEqualTo("-0.25");
        assertThat(JsonNodes.scalarText(json("1e3"))).isEqualTo("1000");
        assertThat(JsonNodes.scalarText(json("123456789012345678901234567890"))).isEqualTo("123456789012345678901234567890");
        assertThat(JsonNodes.scalarText(json("[1,2]"))).isEqualTo("[1,2]");
        assertThat(JsonNodes.scalarText(json("{\"a\":1}"))).isEqualTo("{\"a\":1}");
    }
}

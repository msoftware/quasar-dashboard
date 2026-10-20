package de.jentsch.quasardashboard.support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.fail;

import java.util.ArrayList;
import java.util.List;
import tools.jackson.databind.JsonNode;

/** Compares query results with the reference engine (numbers with a relative tolerance). */
public final class ResultAssertions {

    private static final double TOLERANCE = 1e-9;

    private ResultAssertions() {}

    /**
     * @param ordered compare rows in order; otherwise as multiset
     */
    public static void assertSameResult(String name, JsonNode expected, JsonNode actual, boolean ordered) {
        for (String field : List.of("colnames", "coltypes", "rowcount", "applied_filters", "rejected_filters", "from_dttm", "to_dttm")) {
            assertThat(actual.get(field)).as("%s: %s", name, field).isEqualTo(expected.get(field));
        }
        List<JsonNode> exp = new ArrayList<>(expected.get("data").values());
        List<JsonNode> act = new ArrayList<>(actual.get("data").values());
        assertThat(act).as("%s: number of rows", name).hasSize(exp.size());
        if (ordered) {
            for (int i = 0; i < exp.size(); i++) {
                if (!sameRow(exp.get(i), act.get(i))) {
                    fail("%s: row %d differs%n expected %s%n actual   %s", name, i, exp.get(i), act.get(i));
                }
            }
            return;
        }
        for (JsonNode row : exp) {
            int match = -1;
            for (int i = 0; i < act.size(); i++) {
                if (sameRow(row, act.get(i))) {
                    match = i;
                    break;
                }
            }
            if (match < 0) fail("%s: expected row %s not found in %s", name, row, act);
            act.remove(match);
        }
    }

    public static boolean sameRow(JsonNode expected, JsonNode actual) {
        if (expected.size() != actual.size()) return false;
        for (var entry : expected.properties()) {
            JsonNode a = actual.get(entry.getKey());
            if (a == null || !sameValue(entry.getValue(), a)) return false;
        }
        return true;
    }

    public static boolean sameValue(JsonNode expected, JsonNode actual) {
        if (expected.isNumber() && actual.isNumber()) {
            double e = expected.doubleValue();
            double a = actual.doubleValue();
            return Math.abs(e - a) <= TOLERANCE * Math.max(1, Math.max(Math.abs(e), Math.abs(a)));
        }
        return expected.equals(actual);
    }
}

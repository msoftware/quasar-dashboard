package de.jentsch.quasardashboard.list;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import de.jentsch.quasardashboard.error.ApiException;
import de.jentsch.quasardashboard.sql.H2Dialect;
import de.jentsch.quasardashboard.sql.Sql;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Parsing of {@code q} and its translation into SQL without a database. */
class ListQueryTest {

    private static final JsonMapper MAPPER = JsonMapper.builder().build();

    private static final ListSpec SPEC = new ListSpec("t", "t.id",
            Map.of("name", ListSpec.string("t.name"), "n", ListSpec.number("t.n"), "b", ListSpec.bool("t.b"),
                    "at", ListSpec.timestamp("t.at")),
            Map.of("name", ListSpec.string("t.name"), "n", ListSpec.number("t.n")),
            "n", "desc");

    private static ListQuery parse(String q) {
        return ListQuery.parse(q, MAPPER);
    }

    private static Sql where(String col, String opr, String value) {
        JsonNode node = value == null ? null : MAPPER.readTree(value);
        return SPEC.where(new ListQuery(List.of(new ListQuery.Filter(col, opr, node)), null, null, 0, 25), new H2Dialect());
    }

    private static void assertBadRequest(Runnable action, String body) {
        assertThatThrownBy(action::run)
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.status()).isEqualTo(400);
                    assertThat(String.valueOf(e.body())).isEqualTo(body);
                });
    }

    @Test
    void parsesMissingAndNullValuesAsDefaults() {
        assertThat(parse(null)).isEqualTo(ListQuery.empty());
        assertThat(parse("")).isEqualTo(ListQuery.empty());
        assertThat(parse("{\"page\":null,\"page_size\":null,\"order_column\":null,\"order_direction\":null,\"filters\":null}"))
                .isEqualTo(ListQuery.empty());
        ListQuery q = parse("{\"page\":3,\"page_size\":100,\"order_column\":\"name\",\"order_direction\":\"asc\","
                + "\"filters\":[{\"col\":\"name\",\"opr\":\"ct\"}]}");
        assertThat(q.page()).isEqualTo(3);
        assertThat(q.pageSize()).isEqualTo(100);
        assertThat(q.filters()).containsExactly(new ListQuery.Filter("name", "ct", null));
    }

    @Test
    void rejectsInvalidValues() {
        assertBadRequest(() -> parse("null"), "Invalid \"q\" parameter");
        assertBadRequest(() -> parse("{\"page\":\"1\"}"), "{page=[Must be an integer >= 0]}");
        assertBadRequest(() -> parse("{\"page_size\":0}"), "{page_size=[Must be between 1 and 100]}");
        assertBadRequest(() -> parse("{\"order_direction\":1}"), "{order_direction=[Must be \"asc\" or \"desc\"]}");
        assertBadRequest(() -> parse("{\"filters\":[{\"opr\":\"eq\"}]}"), "{filters=[Invalid filter]}");
        assertBadRequest(() -> parse("{\"filters\":[{\"col\":\"name\"}]}"), "{filters=[Invalid filter]}");
        assertBadRequest(() -> parse("{\"filters\":[3]}"), "{filters=[Invalid filter]}");
    }

    @Test
    void combinesFiltersWithAnd() {
        ListQuery q = parse("{\"filters\":[{\"col\":\"name\",\"opr\":\"sw\",\"value\":\"A_\"},{\"col\":\"n\",\"opr\":\"gt\",\"value\":2}]}");
        Sql sql = SPEC.where(q, new H2Dialect());
        assertThat(sql.text()).isEqualTo(" WHERE LOWER(CAST(t.name AS VARCHAR)) LIKE ? ESCAPE '\\' AND t.n > ?");
        assertThat(sql.params()).containsExactly("a\\_%", new BigDecimal("2"));
        assertThat(SPEC.where(ListQuery.empty(), new H2Dialect()).text()).isEmpty();
    }

    @Test
    void coercesValuesToTheFieldType() {
        assertThat(where("n", "eq", "\" 4.5 \"").params()).containsExactly(new BigDecimal("4.5"));
        assertThat(where("n", "eq", "true").text()).isEqualTo(" WHERE 1=0");
        assertThat(where("n", "eq", "\"x\"").text()).isEqualTo(" WHERE 1=0");
        assertThat(where("n", "eq", "null").text()).isEqualTo(" WHERE 1=0");
        assertThat(where("n", "eq", null).text()).isEqualTo(" WHERE 1=0");
        assertThat(where("name", "eq", "{\"a\":1}").text()).isEqualTo(" WHERE 1=0");
        assertThat(where("b", "eq", "\"false\"").params()).containsExactly(false);
        assertThat(where("b", "eq", "\"maybe\"").text()).isEqualTo(" WHERE 1=0");
        assertThat(where("at", "eq", "\"2026-06-30T00:00:00.000Z\"").params()).containsExactly("2026-06-30T00:00:00.000Z");
        assertThat(where("name", "eq", "12").params()).containsExactly("12");
    }

    @Test
    void translatesNeqGtLtAndIn() {
        assertThat(where("name", "neq", "\"x\"").text()).isEqualTo(" WHERE (t.name IS NULL OR NOT (t.name = ?))");
        assertThat(where("name", "neq", "null").text()).isEqualTo(" WHERE 1=1");
        assertThat(where("n", "lt", "null").text()).isEqualTo(" WHERE 1=0");
        assertThat(where("n", "gt", null).text()).isEqualTo(" WHERE 1=0");
        assertThat(where("name", "lt", "\"m\"").text()).isEqualTo(" WHERE CAST(t.name AS VARCHAR) < ?");
        Sql in = where("n", "in", "[1, null, \"2\", \"x\", [3], {}]");
        assertThat(in.text()).isEqualTo(" WHERE t.n IN (?, ?)");
        assertThat(in.params()).containsExactly(new BigDecimal("1"), new BigDecimal("2"));
        assertThat(where("n", "in", "5").text()).isEqualTo(" WHERE 1=0");
        assertThat(where("name", "ct", "null").params()).containsExactly("%null%");
    }

    @Test
    void rejectsUnknownColumnsAndOperators() {
        assertBadRequest(() -> where("secret", "eq", "1"), "{filters=[Column \"secret\" is not filterable]}");
        assertBadRequest(() -> where("name", "between", "1"), "{filters=[Invalid filter]}");
        assertBadRequest(() -> SPEC.orderBy(parse("{\"order_column\":\"b\"}")), "{order_column=[Column \"b\" is not sortable]}");
    }

    @Test
    void ordersByTheRequestedOrDefaultColumnWithIdAsTieBreaker() {
        assertThat(SPEC.orderBy(ListQuery.empty())).isEqualTo(" ORDER BY t.n DESC NULLS LAST, t.id ASC");
        assertThat(SPEC.orderBy(parse("{\"order_column\":\"n\"}"))).isEqualTo(" ORDER BY t.n ASC NULLS LAST, t.id ASC");
        assertThat(SPEC.orderBy(parse("{\"order_column\":\"name\",\"order_direction\":\"desc\"}")))
                .isEqualTo(" ORDER BY LOWER(t.name) DESC NULLS LAST, t.id ASC");
        assertThat(SPEC.orderBy(parse("{\"order_direction\":\"asc\"}"))).isEqualTo(" ORDER BY t.n ASC NULLS LAST, t.id ASC");
    }
}

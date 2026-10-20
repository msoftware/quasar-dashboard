package de.jentsch.quasardashboard.list;

import de.jentsch.quasardashboard.error.ApiException;
import de.jentsch.quasardashboard.json.JsonNodes;
import de.jentsch.quasardashboard.sql.Sql;
import de.jentsch.quasardashboard.sql.SqlDialect;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import tools.jackson.databind.JsonNode;

/**
 * Whitelist of filterable and sortable fields of a resource list and the translation of a
 * {@link ListQuery} into SQL. Semantics follow the mock backend: {@code ct}/{@code sw} are case
 * insensitive, {@code neq} also matches {@code NULL}, strings sort case insensitively, {@code NULL}
 * sorts last and ties are ordered by id.
 *
 * @param from {@code FROM …} clause (without the keyword)
 * @param idColumn qualified id column (tie breaker)
 */
public record ListSpec(
        String from,
        String idColumn,
        Map<String, Field> filterable,
        Map<String, Field> sortable,
        String defaultColumn,
        String defaultDirection) {

    public enum Type {
        STRING,
        NUMBER,
        BOOLEAN,
        TIMESTAMP
    }

    /** A SQL expression and its type. */
    public record Field(String sql, Type type) {}

    public static Field string(String sql) {
        return new Field(sql, Type.STRING);
    }

    public static Field number(String sql) {
        return new Field(sql, Type.NUMBER);
    }

    public static Field bool(String sql) {
        return new Field(sql, Type.BOOLEAN);
    }

    public static Field timestamp(String sql) {
        return new Field(sql, Type.TIMESTAMP);
    }

    /** {@code WHERE …} (with leading space) or an empty string. */
    public Sql where(ListQuery query, SqlDialect dialect) {
        List<Sql> conditions = new ArrayList<>();
        for (ListQuery.Filter f : query.filters()) {
            Field field = filterable.get(f.col());
            if (field == null) throw ApiException.badRequest("filters", "Column \"" + f.col() + "\" is not filterable");
            conditions.add(condition(field, f, dialect));
        }
        Sql.Builder sql = new Sql.Builder();
        for (int i = 0; i < conditions.size(); i++) sql.append(i == 0 ? " WHERE " : " AND ").append(conditions.get(i));
        return sql.build();
    }

    /** {@code ORDER BY …} (with leading space). */
    public String orderBy(ListQuery query) {
        String column = query.orderColumn() != null ? query.orderColumn() : defaultColumn;
        Field field = sortable.get(column);
        if (field == null) throw ApiException.badRequest("order_column", "Column \"" + column + "\" is not sortable");
        String direction = query.orderDirection() != null
                ? query.orderDirection()
                : query.orderColumn() != null ? "asc" : defaultDirection;
        String expr = field.type() == Type.STRING ? "LOWER(" + field.sql() + ")" : field.sql();
        return " ORDER BY " + expr + " " + direction.toUpperCase(Locale.ROOT) + " NULLS LAST, " + idColumn + " ASC";
    }

    private static Sql condition(Field field, ListQuery.Filter f, SqlDialect dialect) {
        String expr = field.sql();
        JsonNode value = f.value();
        return switch (f.opr()) {
            case "eq" -> equality(field, value);
            case "neq" -> {
                Sql eq = equality(field, value);
                yield eq.text().equals("1=0")
                        ? new Sql("1=1", List.of())
                        : new Sql("(" + expr + " IS NULL OR NOT (" + eq.text() + "))", eq.params());
            }
            case "ct", "sw" -> {
                String text = JsonNodes.scalarText(value).toLowerCase(Locale.ROOT);
                String pattern = (f.opr().equals("ct") ? "%" : "") + Sql.escapeLike(text) + "%";
                yield new Sql("LOWER(" + dialect.toText(expr) + ") LIKE ? ESCAPE '\\'", List.of(pattern));
            }
            case "gt", "lt" -> {
                String op = f.opr().equals("gt") ? ">" : "<";
                if (field.type() == Type.NUMBER) {
                    BigDecimal number = number(value);
                    yield number == null ? new Sql("1=0", List.of()) : new Sql(expr + " " + op + " ?", List.of(number));
                }
                yield new Sql(dialect.binaryCollation(dialect.toText(expr)) + " " + op + " ?", List.of(JsonNodes.scalarText(value)));
            }
            case "in" -> {
                List<Object> values = new ArrayList<>();
                for (JsonNode v : JsonNodes.elements(value)) {
                    Object coerced = coerce(field, v);
                    if (coerced != null) values.add(coerced);
                }
                if (values.isEmpty()) yield new Sql("1=0", List.of());
                yield new Sql(expr + " IN (" + String.join(", ", java.util.Collections.nCopies(values.size(), "?")) + ")", values);
            }
            default -> throw ApiException.badRequest("filters", "Invalid filter");
        };
    }

    private static Sql equality(Field field, JsonNode value) {
        Object coerced = coerce(field, value);
        return coerced == null ? new Sql("1=0", List.of()) : new Sql(field.sql() + " = ?", List.of(coerced));
    }

    /** Value in the field's type, {@code null} if it can never match (JavaScript {@code String(a) === String(b)}). */
    private static Object coerce(Field field, JsonNode value) {
        if (value == null || value.isNull() || value.isContainer()) return null;
        return switch (field.type()) {
            case NUMBER -> number(value);
            case BOOLEAN -> {
                String text = JsonNodes.scalarText(value);
                yield text.equals("true") ? Boolean.TRUE : text.equals("false") ? Boolean.FALSE : null;
            }
            case STRING, TIMESTAMP -> JsonNodes.scalarText(value);
        };
    }

    private static BigDecimal number(JsonNode value) {
        if (value == null || value.isNull()) return null;
        if (value.isNumber()) return value.decimalValue();
        if (!value.isString()) return null;
        try {
            return new BigDecimal(value.stringValue().trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }
}

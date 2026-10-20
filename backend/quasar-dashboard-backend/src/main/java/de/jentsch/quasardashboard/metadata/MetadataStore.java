package de.jentsch.quasardashboard.metadata;

import de.jentsch.quasardashboard.list.ListQuery;
import de.jentsch.quasardashboard.list.ListSpec;
import de.jentsch.quasardashboard.sql.Sql;
import de.jentsch.quasardashboard.sql.SqlDialect;
import de.jentsch.quasardashboard.sql.SqlDialects;
import java.util.List;
import javax.sql.DataSource;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Access to the metadata tables ({@code qd_*}) shared by the repositories. */
public class MetadataStore {

    /** One page of a resource list; {@code count} is the total before pagination. */
    public record PageResult<T>(long count, List<T> items) {}

    private final DataSource dataSource;
    private final JdbcClient jdbc;
    private final SqlDialects dialects;
    private final JsonMapper mapper;

    public MetadataStore(DataSource dataSource, SqlDialects dialects, JsonMapper mapper) {
        this.dataSource = dataSource;
        this.jdbc = JdbcClient.create(dataSource);
        this.dialects = dialects;
        this.mapper = mapper;
    }

    public JdbcClient jdbc() {
        return jdbc;
    }

    public JsonMapper mapper() {
        return mapper;
    }

    public DataSource dataSource() {
        return dataSource;
    }

    public SqlDialect dialect() {
        return dialects.forDataSource(dataSource);
    }

    /** Filtered, sorted, paginated list according to {@code spec}. */
    public <T> PageResult<T> page(ListSpec spec, ListQuery query, String select, RowMapper<T> rowMapper) {
        SqlDialect dialect = dialect();
        Sql where = spec.where(query, dialect);
        String orderBy = spec.orderBy(query);
        long count = jdbc.sql("SELECT COUNT(*) FROM " + spec.from() + where.text())
                .params(where.params())
                .query(Long.class)
                .single();
        List<T> items = jdbc.sql("SELECT " + select + " FROM " + spec.from() + where.text() + orderBy
                        + dialect.limitOffset(query.pageSize(), query.page() * query.pageSize()))
                .params(where.params())
                .query(rowMapper)
                .list();
        return new PageResult<>(count, items);
    }

    /**
     * Inserts a row into {@code table}. With an explicit id the identity is continued afterwards,
     * otherwise the generated id is returned.
     */
    public long insert(String table, Long explicitId, List<String> columns, List<Object> values) {
        List<String> cols = new java.util.ArrayList<>(columns);
        List<Object> params = new java.util.ArrayList<>(values);
        if (explicitId != null) {
            cols.addFirst("id");
            params.addFirst(explicitId);
        }
        String sql = "INSERT INTO " + table + " (" + String.join(", ", cols) + ") VALUES ("
                + String.join(", ", java.util.Collections.nCopies(cols.size(), "?")) + ")";
        if (explicitId == null) return insert(sql, params);
        jdbc.sql(sql).params(params).update();
        restartIdentity(table);
        return explicitId;
    }

    /** Executes an insert and returns the generated id. */
    public long insert(String sql, List<Object> params) {
        KeyHolder keys = new GeneratedKeyHolder();
        jdbc.sql(sql).params(params).update(keys, "id");
        Number key = keys.getKey();
        if (key == null) throw new IllegalStateException("No generated id for: " + sql);
        return key.longValue();
    }

    /** Continues the identity of {@code table.id} after inserts with explicit ids. */
    public void restartIdentity(String table) {
        long next = jdbc.sql("SELECT COALESCE(MAX(id), 0) + 1 FROM " + table).query(Long.class).single();
        jdbc.sql(dialect().restartIdentity(table, "id", next)).update();
    }

    public String writeJson(JsonNode node) {
        return node == null || node.isNull() ? null : mapper.writeValueAsString(node);
    }

    public JsonNode readJson(String text) {
        return text == null ? null : mapper.readTree(text);
    }
}

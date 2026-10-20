package de.jentsch.quasardashboard.metadata;

import static de.jentsch.quasardashboard.list.ListSpec.number;
import static de.jentsch.quasardashboard.list.ListSpec.string;

import de.jentsch.quasardashboard.list.ListQuery;
import de.jentsch.quasardashboard.list.ListSpec;
import de.jentsch.quasardashboard.model.Models.Database;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.RowMapper;

/** Logical databases (connections) of the datasets. Read-only in the REST API. */
public class DatabaseRepository {

    static final ListSpec LIST = new ListSpec(
            "qd_database d",
            "d.id",
            Map.of("database_name", string("d.database_name"), "backend", string("d.backend"), "id", number("d.id")),
            Map.of("database_name", string("d.database_name"), "id", number("d.id")),
            "database_name",
            "asc");

    private static final RowMapper<Database> ROW =
            (rs, i) -> new Database(rs.getLong("id"), rs.getString("database_name"), rs.getString("backend"));

    private final MetadataStore store;

    public DatabaseRepository(MetadataStore store) {
        this.store = store;
    }

    public MetadataStore.PageResult<Database> list(ListQuery query) {
        return store.page(LIST, query, "d.id, d.database_name, d.backend", ROW);
    }

    public Optional<Database> find(long id) {
        return store.jdbc().sql("SELECT id, database_name, backend FROM qd_database WHERE id = ?")
                .param(id)
                .query(ROW)
                .optional();
    }

    /** Inserts a database; {@code id == null} generates one. */
    public Database insert(Long id, String databaseName, String backend) {
        long newId = store.insert("qd_database", id, List.of("database_name", "backend"), List.of(databaseName, backend));
        return new Database(newId, databaseName, backend);
    }
}

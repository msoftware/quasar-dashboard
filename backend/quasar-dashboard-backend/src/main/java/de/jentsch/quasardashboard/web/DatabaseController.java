package de.jentsch.quasardashboard.web;

import de.jentsch.quasardashboard.error.ApiException;
import de.jentsch.quasardashboard.list.ListQuery;
import de.jentsch.quasardashboard.metadata.DatabaseRepository;
import de.jentsch.quasardashboard.model.Models.Database;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.json.JsonMapper;

/** {@code /database/}: logical databases (read-only). */
@RestController
@RequestMapping("${quasar-dashboard.api-prefix:/api/v1}")
public class DatabaseController {

    private final DatabaseRepository databases;
    private final JsonMapper mapper;

    public DatabaseController(DatabaseRepository databases, JsonMapper mapper) {
        this.databases = databases;
        this.mapper = mapper;
    }

    @GetMapping({"/database/", "/database"})
    public Responses.Page<Database> list(@RequestParam(required = false) String q) {
        return RequestSupport.page(databases.list(ListQuery.parse(q, mapper)), Database::id);
    }

    @GetMapping("/database/{id}")
    public Responses.Single<Database> get(@PathVariable String id) {
        long databaseId = RequestSupport.id(id, "Database");
        return new Responses.Single<>(databaseId, databases.find(databaseId).orElseThrow(() -> ApiException.notFound("Database")));
    }
}

package de.jentsch.quasardashboard.web;

import de.jentsch.quasardashboard.list.ListQuery;
import de.jentsch.quasardashboard.model.Models.Dataset;
import de.jentsch.quasardashboard.model.Models.DatasetListItem;
import de.jentsch.quasardashboard.service.DatasetService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.json.JsonMapper;

/** {@code /dataset/}: datasets with columns and metrics, distinct column values. */
@RestController
@RequestMapping("${quasar-dashboard.api-prefix:/api/v1}")
public class DatasetController {

    private final DatasetService datasets;
    private final JsonMapper mapper;

    public DatasetController(DatasetService datasets, JsonMapper mapper) {
        this.datasets = datasets;
        this.mapper = mapper;
    }

    @GetMapping({"/dataset/", "/dataset"})
    public Responses.Page<DatasetListItem> list(@RequestParam(required = false) String q) {
        return RequestSupport.page(datasets.list(ListQuery.parse(q, mapper)), DatasetListItem::id);
    }

    @GetMapping("/dataset/{id}")
    public Responses.Single<Dataset> get(@PathVariable String id) {
        long datasetId = RequestSupport.id(id, "Dataset");
        return new Responses.Single<>(datasetId, datasets.get(datasetId));
    }

    @GetMapping("/dataset/{id}/column/{column}/values")
    public Responses.ColumnValues columnValues(
            @PathVariable String id,
            @PathVariable String column,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String limit,
            @RequestParam(required = false) String filters) {
        return datasets.columnValues(RequestSupport.id(id, "Dataset"), column, search, limit, filters);
    }
}

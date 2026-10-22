package de.jentsch.quasardashboard.web;

import de.jentsch.quasardashboard.error.ApiException;
import de.jentsch.quasardashboard.list.ListQuery;
import de.jentsch.quasardashboard.model.Models.Chart;
import de.jentsch.quasardashboard.service.ChartDataService;
import de.jentsch.quasardashboard.service.ChartService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/** {@code /chart/}: saved charts and {@code POST /chart/data}. */
@RestController
@RequestMapping("${quasar-dashboard.api-prefix:/api/v1}")
public class ChartController {

    private final ChartService charts;
    private final ChartDataService chartData;
    private final JsonMapper mapper;

    public ChartController(ChartService charts, ChartDataService chartData, JsonMapper mapper) {
        this.charts = charts;
        this.chartData = chartData;
        this.mapper = mapper;
    }

    @GetMapping({"/chart/", "/chart"})
    public Responses.Page<Chart> list(@RequestParam(required = false) String q) {
        return RequestSupport.page(charts.list(ListQuery.parse(q, mapper)), Chart::id);
    }

    @GetMapping("/chart/{id}")
    public Responses.Single<Chart> get(@PathVariable String id) {
        long chartId = RequestSupport.id(id, "Chart");
        return new Responses.Single<>(chartId, charts.get(chartId));
    }

    @PostMapping({"/chart/", "/chart"})
    public ResponseEntity<Responses.Single<Chart>> create(@RequestBody(required = false) String body) {
        Chart chart = charts.create(RequestSupport.body(mapper, body));
        return ResponseEntity.status(HttpStatus.CREATED).body(new Responses.Single<>(chart.id(), chart));
    }

    @PutMapping("/chart/{id}")
    public Responses.Single<Chart> update(@PathVariable String id, @RequestBody(required = false) String body) {
        long chartId = RequestSupport.id(id, "Chart");
        return new Responses.Single<>(chartId, charts.update(chartId, RequestSupport.body(mapper, body)));
    }

    @DeleteMapping("/chart/{id}")
    public Responses.Message delete(@PathVariable String id) {
        charts.delete(RequestSupport.id(id, "Chart"));
        return Responses.Message.OK;
    }

    @PostMapping("/chart/data")
    public ResponseEntity<?> data(@RequestBody(required = false) String body) {
        return respond(chartData.run(RequestSupport.body(mapper, body), null));
    }

    /** Data of a saved chart (its stored {@code query_context}); CSV file name = chart name. */
    @GetMapping("/chart/{id}/data")
    public ResponseEntity<?> savedData(@PathVariable String id, @RequestParam(required = false) String format) {
        Chart chart = charts.get(RequestSupport.id(id, "Chart"));
        if (chart.queryContext() == null || !chart.queryContext().isObject()) {
            throw ApiException.badRequest("Chart has no saved query context");
        }
        String resultFormat = format == null ? "json" : format;
        if (!resultFormat.equals("json") && !resultFormat.equals("csv")) {
            throw ApiException.badRequest("format", "Must be \"json\" or \"csv\"");
        }
        ObjectNode context = ((ObjectNode) chart.queryContext()).deepCopy();
        // the chart's own dataset, whatever the stored context says (dataset permissions check datasource_id)
        context.putObject("datasource").put("id", chart.datasourceId()).put("type", "table");
        context.put("result_format", resultFormat);
        if (!context.has("result_type")) context.put("result_type", "full");
        return respond(chartData.run(context, chart.sliceName()));
    }

    private static ResponseEntity<?> respond(ChartDataService.Outcome outcome) {
        return switch (outcome) {
            case ChartDataService.CsvOutcome csv -> RequestSupport.csv(csv.filename(), csv.content());
            case ChartDataService.JsonOutcome json -> ResponseEntity.ok(new Responses.Result<>(json.result()));
        };
    }

}

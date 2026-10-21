package com.example.reporting;

import de.jentsch.quasardashboard.query.QueryResult;
import de.jentsch.quasardashboard.service.ChartDataService;
import de.jentsch.quasardashboard.service.ChartDataService.CsvOutcome;
import de.jentsch.quasardashboard.service.ChartDataService.JsonOutcome;
import java.util.List;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/** Uses the query engine outside of HTTP, e.g. for a scheduled e-mail report. */
@Service
class RevenueReport {

    private final ChartDataService chartData;
    private final JsonMapper mapper;

    RevenueReport(ChartDataService chartData, JsonMapper mapper) {
        this.chartData = chartData;
        this.mapper = mapper;
    }

    /** Revenue per region of the last month as CSV file content. */
    String lastMonthCsv() {
        ObjectNode context = (ObjectNode) mapper.readTree("""
                {"datasource": {"id": 1, "type": "table"},
                 "queries": [{"columns": ["region"], "metrics": ["revenue"], "time_range": "Last month",
                              "orderby": [["revenue", false]]}],
                 "result_format": "csv", "result_type": "full", "force": true}""");
        return switch (chartData.run(context, "revenue-last-month")) {
            case CsvOutcome csv -> csv.content();
            case JsonOutcome json -> throw new IllegalStateException("CSV expected");
        };
    }

    /** The same query as rows. */
    List<QueryResult> rows(ObjectNode context) {
        context.put("result_format", "json");
        return ((JsonOutcome) chartData.run(context, null)).result();
    }
}

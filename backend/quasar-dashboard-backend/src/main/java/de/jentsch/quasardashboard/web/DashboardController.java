package de.jentsch.quasardashboard.web;

import de.jentsch.quasardashboard.list.ListQuery;
import de.jentsch.quasardashboard.model.Models.Chart;
import de.jentsch.quasardashboard.model.Models.Dashboard;
import de.jentsch.quasardashboard.model.Models.DashboardListItem;
import de.jentsch.quasardashboard.service.DashboardService;
import java.util.List;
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

/** {@code /dashboard/}: dashboards, their charts and native filters. */
@RestController
@RequestMapping("${quasar-dashboard.api-prefix:/api/v1}")
public class DashboardController {

    private final DashboardService dashboards;
    private final JsonMapper mapper;

    public DashboardController(DashboardService dashboards, JsonMapper mapper) {
        this.dashboards = dashboards;
        this.mapper = mapper;
    }

    @GetMapping({"/dashboard/", "/dashboard"})
    public Responses.Page<DashboardListItem> list(@RequestParam(required = false) String q) {
        var page = dashboards.list(ListQuery.parse(q, mapper));
        List<DashboardListItem> items = page.items().stream().map(Dashboard::toListItem).toList();
        return new Responses.Page<>(page.count(), items.stream().map(DashboardListItem::id).toList(), items);
    }

    @GetMapping("/dashboard/{idOrSlug}")
    public Responses.Single<Dashboard> get(@PathVariable String idOrSlug) {
        Dashboard d = dashboards.get(idOrSlug);
        return new Responses.Single<>(d.id(), d);
    }

    @GetMapping("/dashboard/{idOrSlug}/charts")
    public Responses.Result<List<Chart>> charts(@PathVariable String idOrSlug) {
        return new Responses.Result<>(dashboards.charts(idOrSlug));
    }

    @PostMapping({"/dashboard/", "/dashboard"})
    public ResponseEntity<Responses.Single<Dashboard>> create(@RequestBody(required = false) String body) {
        Dashboard d = dashboards.create(RequestSupport.body(mapper, body));
        return ResponseEntity.status(HttpStatus.CREATED).body(new Responses.Single<>(d.id(), d));
    }

    @PutMapping("/dashboard/{id}")
    public Responses.Single<Dashboard> update(@PathVariable String id, @RequestBody(required = false) String body) {
        long dashboardId = RequestSupport.id(id, "Dashboard");
        return new Responses.Single<>(dashboardId, dashboards.update(dashboardId, RequestSupport.body(mapper, body)));
    }

    @PutMapping("/dashboard/{id}/filters")
    public Responses.Single<Dashboard> updateFilters(@PathVariable String id, @RequestBody(required = false) String body) {
        long dashboardId = RequestSupport.id(id, "Dashboard");
        return new Responses.Single<>(dashboardId, dashboards.updateFilters(dashboardId, RequestSupport.body(mapper, body)));
    }

    @DeleteMapping("/dashboard/{id}")
    public Responses.Message delete(@PathVariable String id) {
        dashboards.delete(RequestSupport.id(id, "Dashboard"));
        return Responses.Message.OK;
    }
}

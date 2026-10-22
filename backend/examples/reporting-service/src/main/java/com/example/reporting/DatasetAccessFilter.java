package com.example.reporting;

import de.jentsch.quasardashboard.metadata.ChartRepository;
import de.jentsch.quasardashboard.model.Models.Chart;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Optional;
import org.springframework.http.server.PathContainer;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Dataset permissions: editors may query every dataset, everybody else needs the authority
 * {@code dataset:<id>}. Covers every route that reads rows of a dataset.
 *
 * <ul>
 *   <li>Paths are matched below the servlet context path and under the configured API prefix
 *       ({@code quasar-dashboard.api-prefix}), so a context path or another prefix cannot bypass
 *       the check.
 *   <li>Fail closed: if the dataset of a query cannot be determined, viewers are refused (403);
 *       editors get the API's own answer (e.g. 400 for an invalid body).
 *   <li>Query bodies are read into memory only up to {@link #MAX_BODY_BYTES} (413 above).
 * </ul>
 */
class DatasetAccessFilter extends OncePerRequestFilter {

    /** Upper bound of a {@code POST /chart/data} body (a QueryContext is a few kilobytes). */
    static final int MAX_BODY_BYTES = 1024 * 1024;

    private static final String EDITOR = "ROLE_EDITOR";

    private final ChartRepository charts;
    private final JsonMapper mapper;
    private final PathPattern query;
    private final PathPattern savedChartData;
    private final PathPattern dataset;

    DatasetAccessFilter(ChartRepository charts, JsonMapper mapper, String apiPrefix) {
        this.charts = charts;
        this.mapper = mapper;
        PathPatternParser parser = PathPatternParser.defaultInstance;
        this.query = parser.parse(apiPrefix + "/chart/data");
        this.savedChartData = parser.parse(apiPrefix + "/chart/{id}/data");
        this.dataset = parser.parse(apiPrefix + "/dataset/{id}/**");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        // below the context path, still URL-encoded (PathContainer decodes per segment, like Spring MVC)
        PathContainer path = PathContainer.parsePath(request.getRequestURI().substring(request.getContextPath().length()));
        HttpServletRequest next = request;
        Optional<Long> datasetId = Optional.empty();
        boolean needsDataset = false;
        if ("POST".equals(request.getMethod()) && query.matches(path)) {
            byte[] body = request.getInputStream().readNBytes(MAX_BODY_BYTES + 1);
            if (body.length > MAX_BODY_BYTES) {
                deny(response, HttpServletResponse.SC_REQUEST_ENTITY_TOO_LARGE, "Request body too large");
                return;
            }
            next = new CachedBodyRequest(request, body);
            datasetId = datasetOfQuery(body);
            needsDataset = true;
        } else if ("GET".equals(request.getMethod())) {
            PathPattern.PathMatchInfo chart = savedChartData.matchAndExtract(path);
            PathPattern.PathMatchInfo ds = dataset.matchAndExtract(path);
            if (chart != null) {
                // the library runs saved chart data on the chart's datasource_id
                datasetId = number(chart.getUriVariables().get("id")).flatMap(charts::find).map(Chart::datasourceId);
            } else if (ds != null) {
                datasetId = number(ds.getUriVariables().get("id"));
            }
        }
        if (datasetId.isPresent() && !mayQuery(datasetId.get())) {
            deny(response, HttpServletResponse.SC_FORBIDDEN, "Access to dataset " + datasetId.get() + " denied");
            return;
        }
        if (needsDataset && datasetId.isEmpty() && !isEditor()) {
            deny(response, HttpServletResponse.SC_FORBIDDEN, "Access denied: the query names no dataset");
            return;
        }
        chain.doFilter(next, response);
    }

    private static void deny(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.getWriter().write("{\"message\":\"" + message + "\"}");
    }

    private static boolean isEditor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals(EDITOR));
    }

    private static boolean mayQuery(long datasetId) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals(EDITOR) || a.getAuthority().equals("dataset:" + datasetId));
    }

    /** {@code datasource.id} of a QueryContext; empty for invalid bodies. */
    private Optional<Long> datasetOfQuery(byte[] body) {
        try {
            JsonNode id = mapper.readTree(body).path("datasource").path("id");
            return id.isIntegralNumber() && id.canConvertToLong() ? Optional.of(id.longValue()) : Optional.empty();
        } catch (JacksonException e) {
            return Optional.empty();
        }
    }

    private static Optional<Long> number(String raw) {
        try {
            return Optional.of(Long.parseLong(raw));
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }

    /** Hands the already read body to the controller. */
    private static final class CachedBodyRequest extends HttpServletRequestWrapper {

        final byte[] body;

        CachedBodyRequest(HttpServletRequest request, byte[] body) {
            super(request);
            this.body = body;
        }

        @Override
        public ServletInputStream getInputStream() {
            ByteArrayInputStream in = new ByteArrayInputStream(body);
            return new ServletInputStream() {
                @Override
                public int read() {
                    return in.read();
                }

                @Override
                public boolean isFinished() {
                    return in.available() == 0;
                }

                @Override
                public boolean isReady() {
                    return true;
                }

                @Override
                public void setReadListener(ReadListener listener) {
                    throw new UnsupportedOperationException();
                }
            };
        }

        @Override
        public BufferedReader getReader() {
            return new BufferedReader(new InputStreamReader(getInputStream(), StandardCharsets.UTF_8));
        }
    }
}

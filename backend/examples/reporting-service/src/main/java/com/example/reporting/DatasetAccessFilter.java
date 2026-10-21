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
 */
class DatasetAccessFilter extends OncePerRequestFilter {

    private static final PathPattern QUERY = PathPatternParser.defaultInstance.parse("/api/v1/chart/data");
    private static final PathPattern SAVED_CHART_DATA = PathPatternParser.defaultInstance.parse("/api/v1/chart/{id}/data");
    private static final PathPattern DATASET = PathPatternParser.defaultInstance.parse("/api/v1/dataset/{id}/**");

    private final ChartRepository charts;
    private final JsonMapper mapper;

    DatasetAccessFilter(ChartRepository charts, JsonMapper mapper) {
        this.charts = charts;
        this.mapper = mapper;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        PathContainer path = PathContainer.parsePath(request.getRequestURI());
        HttpServletRequest next = request;
        Optional<Long> datasetId = Optional.empty();
        if ("POST".equals(request.getMethod()) && QUERY.matches(path)) {
            CachedBodyRequest cached = new CachedBodyRequest(request);
            next = cached;
            datasetId = datasetOfQuery(cached.body);
        } else if ("GET".equals(request.getMethod())) {
            PathPattern.PathMatchInfo chart = SAVED_CHART_DATA.matchAndExtract(path);
            PathPattern.PathMatchInfo dataset = DATASET.matchAndExtract(path);
            if (chart != null) {
                datasetId = number(chart.getUriVariables().get("id")).flatMap(charts::find).map(Chart::datasourceId);
            } else if (dataset != null) {
                datasetId = number(dataset.getUriVariables().get("id"));
            }
        }
        if (datasetId.isPresent() && !mayQuery(datasetId.get())) {
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            response.setContentType("application/json");
            response.getWriter().write("{\"message\":\"Access to dataset " + datasetId.get() + " denied\"}");
            return;
        }
        chain.doFilter(next, response);
    }

    private static boolean mayQuery(long datasetId) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_EDITOR") || a.getAuthority().equals("dataset:" + datasetId));
    }

    /** {@code datasource.id} of a QueryContext; invalid bodies are left to the API (400). */
    private Optional<Long> datasetOfQuery(byte[] body) {
        try {
            JsonNode id = mapper.readTree(body).path("datasource").path("id");
            return id.isIntegralNumber() ? Optional.of(id.longValue()) : Optional.empty();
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

    /** Reads the body once so that the filter and the controller can both see it. */
    private static final class CachedBodyRequest extends HttpServletRequestWrapper {

        final byte[] body;

        CachedBodyRequest(HttpServletRequest request) throws IOException {
            super(request);
            this.body = request.getInputStream().readAllBytes();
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

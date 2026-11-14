package com.example.app.bi;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Set;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;

/**
 * Rights of the dashboard API: readers ({@code BI_VIEWER}) may read and query, editors
 * ({@code BI_EDITOR}) may also change charts and dashboards. {@code POST …/chart/data} is a read:
 * the query travels in the body.
 *
 * <p>Fails closed: whatever is not recognized as a read needs the editor role. The read is
 * recognized by the mapping Spring MVC matched, not by comparing URL strings, so no spelling of a
 * URL can make a write look like the query.
 */
public class DashboardAccessInterceptor implements HandlerInterceptor {

    public static final String VIEWER = "BI_VIEWER";
    public static final String EDITOR = "BI_EDITOR";

    private final CallerRoles callerRoles;
    private final String queryMapping;

    public DashboardAccessInterceptor(CallerRoles callerRoles, String apiPrefix) {
        this.callerRoles = callerRoles;
        this.queryMapping = apiPrefix + "/chart/data";
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws IOException {
        String method = request.getMethod();
        if ("OPTIONS".equals(method)) return true; // CORS preflight carries no login
        Set<String> roles = callerRoles.of(request);
        if (roles == null) return refuse(response, HttpServletResponse.SC_UNAUTHORIZED, "Not logged in");
        boolean read = "GET".equals(method) || "HEAD".equals(method) || ("POST".equals(method) && isQuery(request));
        boolean allowed = roles.contains(EDITOR) || (read && roles.contains(VIEWER));
        return allowed || refuse(response, HttpServletResponse.SC_FORBIDDEN, "Access denied");
    }

    /** {@code true} if Spring MVC routed the request to {@code POST {api-prefix}/chart/data}. */
    private boolean isQuery(HttpServletRequest request) {
        return queryMapping.equals(request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE));
    }

    private static boolean refuse(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.getWriter().write("{\"message\":\"" + message + "\"}");
        return false;
    }
}

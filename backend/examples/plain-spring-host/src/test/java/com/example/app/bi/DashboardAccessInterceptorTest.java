package com.example.app.bi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.io.IOException;
import java.util.Set;
import org.junit.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.servlet.HandlerMapping;

/** The rights of the dashboard API, without a server: who may call which mapping. */
public class DashboardAccessInterceptorTest {

    private static final String QUERY = "/v1/chart/data";
    private static final Set<String> ANONYMOUS = null;
    private static final Set<String> VIEWER = Set.of(DashboardAccessInterceptor.VIEWER);
    private static final Set<String> EDITOR = Set.of(DashboardAccessInterceptor.EDITOR);
    private static final Set<String> OTHER = Set.of("ORDERS");

    /** HTTP status of a request Spring MVC routed to {@code mapping}; 200 = the interceptor lets it pass. */
    private static int status(Set<String> roles, String method, String mapping) throws IOException {
        DashboardAccessInterceptor interceptor = new DashboardAccessInterceptor(request -> roles, "/v1");
        MockHttpServletRequest request = new MockHttpServletRequest(method, "/api/bi" + (mapping == null ? "/v1/unknown" : mapping));
        if (mapping != null) request.setAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE, mapping);
        MockHttpServletResponse response = new MockHttpServletResponse();
        boolean passed = interceptor.preHandle(request, response, new Object());
        assertEquals("a refused request has an error status", passed, response.getStatus() == 200);
        return response.getStatus();
    }

    @Test
    public void anonymousCallersAreRefused() throws IOException {
        assertEquals(401, status(ANONYMOUS, "GET", "/v1/dashboard/"));
        assertEquals(401, status(ANONYMOUS, "POST", QUERY));
        assertEquals(401, status(ANONYMOUS, "DELETE", "/v1/chart/{id}"));
    }

    @Test
    public void preflightRequestsNeedNoLogin() throws IOException {
        assertEquals(200, status(ANONYMOUS, "OPTIONS", QUERY));
    }

    @Test
    public void readersReadAndQuery() throws IOException {
        assertEquals(200, status(VIEWER, "GET", "/v1/dataset/"));
        assertEquals(200, status(VIEWER, "HEAD", "/v1/dataset/{id}"));
        assertEquals(200, status(VIEWER, "GET", "/v1/chart/{id}/data"));
        assertEquals(200, status(VIEWER, "POST", QUERY));
    }

    @Test
    public void readersChangeNothing() throws IOException {
        assertEquals(403, status(VIEWER, "POST", "/v1/chart/"));
        assertEquals(403, status(VIEWER, "POST", "/v1/dashboard/"));
        assertEquals(403, status(VIEWER, "PUT", "/v1/dashboard/{id}"));
        assertEquals(403, status(VIEWER, "PUT", "/v1/dashboard/{id}/filters"));
        assertEquals(403, status(VIEWER, "DELETE", "/v1/chart/{id}"));
        assertEquals(403, status(VIEWER, "PATCH", "/v1/chart/{id}"));
    }

    @Test
    public void onlyTheQueryMappingIsAReadingPost() throws IOException {
        // fail closed: a POST is a write unless Spring MVC matched exactly the query mapping
        assertEquals(403, status(VIEWER, "POST", null));
        assertEquals(403, status(VIEWER, "POST", "/v1/chart/data/"));
        assertEquals(403, status(VIEWER, "POST", "/chart/data"));
        assertEquals(403, status(VIEWER, "POST", "/v1/chart/{id}/data"));
    }

    @Test
    public void editorsMayDoEverything() throws IOException {
        assertEquals(200, status(EDITOR, "GET", "/v1/dashboard/"));
        assertEquals(200, status(EDITOR, "POST", QUERY));
        assertEquals(200, status(EDITOR, "POST", "/v1/dashboard/"));
        assertEquals(200, status(EDITOR, "PUT", "/v1/chart/{id}"));
        assertEquals(200, status(EDITOR, "DELETE", "/v1/dashboard/{id}"));
    }

    @Test
    public void aLoginWithoutDashboardRoleIsNotEnough() throws IOException {
        assertEquals(403, status(OTHER, "GET", "/v1/dataset/"));
        assertEquals(403, status(OTHER, "POST", QUERY));
    }

    @Test
    public void theQueryMappingFollowsTheApiPrefix() throws IOException {
        DashboardAccessInterceptor interceptor = new DashboardAccessInterceptor(request -> VIEWER, "/api/v1");
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/v1/chart/data");
        request.setAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE, "/api/v1/chart/data");
        assertTrue(interceptor.preHandle(request, new MockHttpServletResponse(), new Object()));
        request.setAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE, QUERY);
        assertFalse(interceptor.preHandle(request, new MockHttpServletResponse(), new Object()));
    }

    @Test
    public void refusalsAreJson() throws IOException {
        DashboardAccessInterceptor interceptor = new DashboardAccessInterceptor(request -> ANONYMOUS, "/v1");
        MockHttpServletResponse response = new MockHttpServletResponse();
        assertFalse(interceptor.preHandle(new MockHttpServletRequest("GET", "/api/bi/v1/dataset/"), response, new Object()));
        assertEquals("application/json", response.getContentType());
        assertEquals("{\"message\":\"Not logged in\"}", response.getContentAsString());
    }
}

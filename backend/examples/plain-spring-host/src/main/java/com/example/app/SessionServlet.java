package com.example.app;

import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.TreeSet;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Stands for the login endpoint of the existing application, {@code /api/session}: {@code POST}
 * logs in and sets the session cookie, {@code GET} tells who is logged in, {@code DELETE} logs out.
 * The frontend needs {@code GET} to know the roles of the user (which menu entries to show).
 */
public class SessionServlet extends HttpServlet {

    private static final long serialVersionUID = 1L;
    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response) throws IOException {
        AppLogin.User user = AppLogin.current(request);
        if (user == null) {
            AppLogin.refuse(response, HttpServletResponse.SC_UNAUTHORIZED, "Not logged in");
            return;
        }
        write(response, user);
    }

    @Override
    protected void doPost(HttpServletRequest request, HttpServletResponse response) throws IOException {
        // also the login itself: no foreign page may log a visitor in
        if (request.getHeader(AppLogin.CSRF_HEADER) == null) {
            AppLogin.refuse(response, HttpServletResponse.SC_FORBIDDEN, "Missing " + AppLogin.CSRF_HEADER + " header");
            return;
        }
        AppLogin.User user;
        try {
            JsonNode body = JSON.readTree(request.getInputStream());
            user = AppLogin.authenticate(text(body, "username"), text(body, "password"));
        } catch (JacksonException e) {
            user = null;
        }
        if (user == null) {
            AppLogin.refuse(response, HttpServletResponse.SC_UNAUTHORIZED, "Invalid credentials");
            return;
        }
        AppLogin.login(request, user);
        write(response, user);
    }

    @Override
    protected void doDelete(HttpServletRequest request, HttpServletResponse response) {
        AppLogin.logout(request);
        response.setStatus(HttpServletResponse.SC_NO_CONTENT);
    }

    private static String text(JsonNode body, String name) {
        JsonNode value = body == null ? null : body.get(name);
        return value != null && value.isString() ? value.stringValue() : null;
    }

    private static void write(HttpServletResponse response, AppLogin.User user) throws IOException {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("name", user.name());
        body.put("roles", new TreeSet<>(user.roles()));
        response.setContentType("application/json");
        response.getWriter().write(JSON.writeValueAsString(body));
    }
}

package com.example.app;

import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;
import java.util.Set;

/**
 * Stands for the login of the existing application: a servlet filter on {@code /api/*} that knows
 * who is calling. Here it is HTTP Basic with three fixed demo users; a real application has its
 * session, its tokens and its own user store. The filter does not refuse anonymous requests, the
 * APIs behind it do.
 */
public class AppLogin implements Filter {

    /** The caller as the application knows it. */
    public record User(String name, Set<String> roles) {}

    private static final String ATTRIBUTE = AppLogin.class.getName() + ".user";

    /** Demo users, password = name. Never ship fixed credentials. */
    private static final Map<String, User> USERS = Map.of(
            "viewer", new User("viewer", Set.of("BI_VIEWER")),
            "editor", new User("editor", Set.of("BI_EDITOR")),
            "clerk", new User("clerk", Set.of("ORDERS")));

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain) throws IOException, ServletException {
        String header = ((HttpServletRequest) request).getHeader("Authorization");
        if (header != null && header.startsWith("Basic ")) {
            User user = authenticate(header.substring("Basic ".length()));
            if (user == null) {
                HttpServletResponse http = (HttpServletResponse) response;
                http.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                http.setContentType("application/json");
                http.getWriter().write("{\"message\":\"Invalid credentials\"}");
                return;
            }
            request.setAttribute(ATTRIBUTE, user);
        }
        chain.doFilter(request, response);
    }

    private static User authenticate(String encoded) {
        String[] credentials;
        try {
            credentials = new String(Base64.getDecoder().decode(encoded), StandardCharsets.UTF_8).split(":", 2);
        } catch (IllegalArgumentException e) {
            return null;
        }
        return credentials.length == 2 && credentials[0].equals(credentials[1]) ? USERS.get(credentials[0]) : null;
    }

    /** The logged-in user of the request, or {@code null}. */
    public static User current(HttpServletRequest request) {
        return (User) request.getAttribute(ATTRIBUTE);
    }
}

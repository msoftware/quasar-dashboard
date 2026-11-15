package com.example.app;

import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;
import java.util.Set;

/**
 * Stands for the login of the existing application: a servlet filter on {@code /api/*} that knows
 * who is calling. A real application has its own user store; here there are three fixed demo users.
 *
 * <ul>
 *   <li><b>Browser:</b> a session cookie, set by {@link SessionServlet} ({@code POST /api/session}).
 *       Writes of a session must carry the header {@code X-Requested-With}: a foreign page cannot
 *       send it without a CORS permission this server never gives (CSRF protection, in addition to
 *       the {@code SameSite=Strict} cookie).
 *   <li><b>Scripts:</b> HTTP Basic, e.g. {@code curl -u viewer:viewer}.
 * </ul>
 *
 * The filter does not refuse anonymous requests, the APIs behind it do.
 */
public class AppLogin implements Filter {

    /** The caller as the application knows it. */
    public record User(String name, Set<String> roles) {}

    /** Header every write of a browser session must carry. */
    public static final String CSRF_HEADER = "X-Requested-With";

    private static final String ATTRIBUTE = AppLogin.class.getName() + ".user";
    private static final Set<String> READS = Set.of("GET", "HEAD", "OPTIONS");

    /** Demo users, password = name. Never ship fixed credentials. */
    private static final Map<String, User> USERS = Map.of(
            "viewer", new User("viewer", Set.of("BI_VIEWER")),
            "editor", new User("editor", Set.of("BI_EDITOR")),
            "clerk", new User("clerk", Set.of("ORDERS")));

    @Override
    public void doFilter(ServletRequest servletRequest, ServletResponse servletResponse, FilterChain chain)
            throws IOException, ServletException {
        HttpServletRequest request = (HttpServletRequest) servletRequest;
        HttpServletResponse response = (HttpServletResponse) servletResponse;
        User user = null;
        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Basic ")) {
            user = basic(header.substring("Basic ".length()));
            if (user == null) {
                refuse(response, HttpServletResponse.SC_UNAUTHORIZED, "Invalid credentials");
                return;
            }
        } else {
            HttpSession session = request.getSession(false);
            if (session != null) user = (User) session.getAttribute(ATTRIBUTE);
            // the browser attaches the session cookie by itself, so a write needs the header
            if (user != null && !READS.contains(request.getMethod()) && request.getHeader(CSRF_HEADER) == null) {
                refuse(response, HttpServletResponse.SC_FORBIDDEN, "Missing " + CSRF_HEADER + " header");
                return;
            }
        }
        if (user != null) request.setAttribute(ATTRIBUTE, user);
        chain.doFilter(request, response);
    }

    /** The demo user with these credentials, or {@code null}. */
    static User authenticate(String name, String password) {
        return name != null && name.equals(password) ? USERS.get(name) : null;
    }

    private static User basic(String encoded) {
        String[] credentials;
        try {
            credentials = new String(Base64.getDecoder().decode(encoded), StandardCharsets.UTF_8).split(":", 2);
        } catch (IllegalArgumentException e) {
            return null;
        }
        return credentials.length == 2 ? authenticate(credentials[0], credentials[1]) : null;
    }

    /** Starts a session for the user; a new session id prevents session fixation. */
    static void login(HttpServletRequest request, User user) {
        HttpSession old = request.getSession(false);
        if (old != null) old.invalidate();
        request.getSession(true).setAttribute(ATTRIBUTE, user);
        request.setAttribute(ATTRIBUTE, user);
    }

    static void logout(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session != null) session.invalidate();
        request.removeAttribute(ATTRIBUTE);
    }

    /** The logged-in user of the request, or {@code null}. */
    public static User current(HttpServletRequest request) {
        return (User) request.getAttribute(ATTRIBUTE);
    }

    static void refuse(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.getWriter().write("{\"message\":\"" + message + "\"}");
    }
}

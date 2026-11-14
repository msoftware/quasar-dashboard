package com.example.app.bi;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Set;

/**
 * Who is calling: the bridge to the login of the application (session, token, Wicket session …).
 * The application provides it as a bean of its own context.
 */
@FunctionalInterface
public interface CallerRoles {

    /** The roles of the caller, or {@code null} if nobody is logged in. */
    Set<String> of(HttpServletRequest request);
}

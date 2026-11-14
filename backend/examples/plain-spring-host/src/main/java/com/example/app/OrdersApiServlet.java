package com.example.app;

import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;

/**
 * Stands for the REST API the application already has on {@code /api/*} (in the real application a
 * CXF servlet). It must keep working unchanged next to the dashboard API on {@code /api/bi/*}.
 */
public class OrdersApiServlet extends HttpServlet {

    private static final long serialVersionUID = 1L;

    private final transient OrderService orders;

    OrdersApiServlet(OrderService orders) {
        this.orders = orders;
    }

    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response) throws IOException {
        response.setContentType("application/json");
        if (AppLogin.current(request) == null) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.getWriter().write("{\"message\":\"Not logged in\"}");
            return;
        }
        response.getWriter().write("{\"api\":\"orders\",\"orderLines\":" + orders.countOrderLines() + "}");
    }
}

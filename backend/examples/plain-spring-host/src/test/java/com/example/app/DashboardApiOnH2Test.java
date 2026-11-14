package com.example.app;

import java.util.Map;
import org.junit.BeforeClass;

/** The reporting database of {@code dashboard.properties}: H2 in memory. */
public class DashboardApiOnH2Test extends AbstractDashboardApiTest {

    @BeforeClass
    public static void start() throws Exception {
        startHost(Map.of());
    }
}

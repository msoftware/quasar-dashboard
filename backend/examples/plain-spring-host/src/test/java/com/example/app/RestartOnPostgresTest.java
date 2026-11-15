package com.example.app;

import static org.junit.Assert.assertEquals;

import com.zaxxer.hikari.HikariDataSource;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;
import org.junit.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.json.JsonMapper;

/**
 * A restart of the application on the same reporting database, as in production: Liquibase finds
 * its changelog applied, the dataset registration adds nothing, and the work of the users is there.
 */
public class RestartOnPostgresTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final HttpClient HTTP = HttpClient.newHttpClient();

    private static HttpResponse<String> send(HostServer host, String method, String path, String body) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://localhost:" + host.port() + path))
                .method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body))
                .header("Authorization", "Basic " + Base64.getEncoder().encodeToString("editor:editor".getBytes(StandardCharsets.UTF_8)));
        if (body != null) request.header("Content-Type", "application/json");
        return HTTP.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    /** Starts the server twice on {@code reportingDatabase} and checks what the second start finds. */
    static void restartKeepsSchemaDatasetsAndDashboards(Map<String, Object> reportingDatabase) throws Exception {
        long dashboard;
        try (HostServer first = new HostServer(0, reportingDatabase)) {
            HttpResponse<String> created = send(first, "POST", "/api/bi/v1/dashboard/", "{\"dashboard_title\": \"Survives\", \"slug\": \"survives\"}");
            assertEquals(201, created.statusCode());
            dashboard = JSON.readTree(created.body()).get("id").longValue();
        }

        try (HostServer second = new HostServer(0, reportingDatabase)) {
            JdbcTemplate bi = new JdbcTemplate(second.dashboard().getBean(HikariDataSource.class));
            assertEquals(Integer.valueOf(2), bi.queryForObject("SELECT COUNT(*) FROM databasechangelog", Integer.class));
            assertEquals(Integer.valueOf(1), bi.queryForObject("SELECT COUNT(*) FROM qd_dataset", Integer.class));
            assertEquals(Integer.valueOf(5), bi.queryForObject("SELECT COUNT(*) FROM qd_dataset_column", Integer.class));

            HttpResponse<String> found = send(second, "GET", "/api/bi/v1/dashboard/survives", null);
            assertEquals(200, found.statusCode());
            assertEquals(dashboard, JSON.readTree(found.body()).get("id").longValue());
            assertEquals(1, JSON.readTree(send(second, "GET", "/api/bi/v1/dataset/", null).body()).get("count").intValue());
        }
    }

    @Test
    public void aRestartKeepsSchemaDatasetsAndDashboards() throws Exception {
        try (EmbeddedPostgres postgres = EmbeddedPostgres.builder().start()) {
            restartKeepsSchemaDatasetsAndDashboards(ReportingDatabases.of(postgres));
        }
    }
}

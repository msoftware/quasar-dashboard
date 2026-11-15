package com.example.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertTrue;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import org.junit.AfterClass;
import org.junit.BeforeClass;
import org.junit.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * What the browser frontend relies on: the session login with its cookie, the CSRF header for
 * writes, and the built frontend served next to the APIs.
 */
public class AppSessionTest {

    private static final String API = "/api/bi/v1";
    private static final String QUERY = """
            {"datasource": {"id": 1, "type": "table"},
             "queries": [{"columns": ["region"], "metrics": ["revenue"]}],
             "result_format": "json", "result_type": "full"}""";
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final HttpClient HTTP = HttpClient.newHttpClient();

    private static HostServer host;
    private static String base;

    @BeforeClass
    public static void start() throws Exception {
        Path frontend = Files.createTempDirectory("frontend");
        Files.writeString(frontend.resolve("index.html"), "<!doctype html><title>frontend</title>");
        Files.createDirectory(frontend.resolve("assets"));
        Files.writeString(frontend.resolve("assets").resolve("app.js"), "console.log('app')");
        // a file next to the frontend directory must stay unreachable
        Files.writeString(frontend.resolveSibling("secret-" + frontend.getFileName() + ".txt"), "secret");
        host = new HostServer(0, ReportingDatabases.freshH2(), frontend);
        base = "http://localhost:" + host.port();
    }

    @AfterClass
    public static void stop() {
        if (host != null) host.close();
    }

    // ---- helpers -------------------------------------------------------------------------------

    /** A request as a browser would send it: optional session cookie, optional CSRF header. */
    private static HttpResponse<String> send(String method, String path, String cookie, boolean csrfHeader, String body) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(base + path))
                .method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body));
        if (body != null) request.header("Content-Type", "application/json");
        if (cookie != null) request.header("Cookie", cookie);
        if (csrfHeader) request.header("X-Requested-With", "XMLHttpRequest");
        return HTTP.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static HttpResponse<String> login(String user, String password) throws Exception {
        return send("POST", "/api/session", null, true, "{\"username\": \"" + user + "\", \"password\": \"" + password + "\"}");
    }

    /** Logs in and returns the session cookie ({@code JSESSIONID=…}). */
    private static String sessionOf(String user) throws Exception {
        HttpResponse<String> response = login(user, user);
        assertEquals(200, response.statusCode());
        return cookie(response);
    }

    private static String cookie(HttpResponse<String> response) {
        return response.headers().firstValue("Set-Cookie").orElseThrow().split(";")[0];
    }

    // ---- login ---------------------------------------------------------------------------------

    @Test
    public void loginAnswersWhoIsLoggedInAndSetsAProtectedCookie() throws Exception {
        HttpResponse<String> response = login("viewer", "viewer");
        assertEquals(200, response.statusCode());
        JsonNode user = JSON.readTree(response.body());
        assertEquals("viewer", user.get("name").stringValue());
        assertEquals("BI_VIEWER", user.get("roles").get(0).stringValue());

        String setCookie = response.headers().firstValue("Set-Cookie").orElseThrow();
        assertTrue(setCookie, setCookie.startsWith("JSESSIONID="));
        assertTrue(setCookie, setCookie.contains("HttpOnly"));
        assertTrue(setCookie, setCookie.contains("SameSite=Strict"));

        JsonNode me = JSON.readTree(send("GET", "/api/session", cookie(response), false, null).body());
        assertEquals("viewer", me.get("name").stringValue());
    }

    @Test
    public void wrongCredentialsAreRefused() throws Exception {
        assertEquals(401, login("viewer", "nope").statusCode());
        assertEquals(401, login("nobody", "nobody").statusCode());
        assertEquals(401, send("POST", "/api/session", null, true, "{not json").statusCode());
        assertEquals(401, send("POST", "/api/session", null, true, "{\"username\": 1}").statusCode());
        assertTrue(login("viewer", "nope").headers().firstValue("Set-Cookie").isEmpty());
        assertEquals(401, send("GET", "/api/session", null, false, null).statusCode());
    }

    @Test
    public void aForeignPageCannotLogAVisitorIn() throws Exception {
        // no X-Requested-With header: what a form or a simple request of another site looks like
        HttpResponse<String> response = send("POST", "/api/session", null, false, "{\"username\": \"viewer\", \"password\": \"viewer\"}");
        assertEquals(403, response.statusCode());
        assertTrue(response.headers().firstValue("Set-Cookie").isEmpty());
    }

    @Test
    public void aNewLoginGetsANewSession() throws Exception {
        String first = sessionOf("viewer");
        HttpResponse<String> second = send("POST", "/api/session", first, true, "{\"username\": \"editor\", \"password\": \"editor\"}");
        assertEquals(200, second.statusCode());
        assertNotEquals(first, cookie(second));
        assertEquals("editor", JSON.readTree(send("GET", "/api/session", cookie(second), false, null).body()).get("name").stringValue());
        // the old session id is worthless
        assertEquals(401, send("GET", "/api/session", first, false, null).statusCode());
    }

    @Test
    public void logoutEndsTheSession() throws Exception {
        String session = sessionOf("viewer");
        assertEquals(200, send("GET", API + "/dataset/", session, false, null).statusCode());
        assertEquals(204, send("DELETE", "/api/session", session, true, null).statusCode());
        assertEquals(401, send("GET", "/api/session", session, false, null).statusCode());
        assertEquals(401, send("GET", API + "/dataset/", session, false, null).statusCode());
    }

    // ---- the session and the dashboard API -------------------------------------------------------

    @Test
    public void theSessionOpensTheDashboardApi() throws Exception {
        String viewer = sessionOf("viewer");
        assertEquals(200, send("GET", API + "/dataset/", viewer, false, null).statusCode());
        assertEquals(200, send("POST", API + "/chart/data", viewer, true, QUERY).statusCode());
        assertEquals(200, send("GET", "/api/orders", viewer, false, null).statusCode());
        // the roles of the session decide, as with every other login
        assertEquals(403, send("POST", API + "/dashboard/", viewer, true, "{\"dashboard_title\": \"x\"}").statusCode());
        assertEquals(403, send("GET", API + "/dataset/", sessionOf("clerk"), false, null).statusCode());
    }

    @Test
    public void writesOfASessionNeedTheCsrfHeader() throws Exception {
        String editor = sessionOf("editor");
        String dashboard = "{\"dashboard_title\": \"CSRF\"}";

        HttpResponse<String> forged = send("POST", API + "/dashboard/", editor, false, dashboard);
        assertEquals(403, forged.statusCode());
        assertEquals("{\"message\":\"Missing X-Requested-With header\"}", forged.body());
        assertEquals(403, send("POST", API + "/chart/data", editor, false, QUERY).statusCode());
        assertEquals(403, send("DELETE", "/api/session", editor, false, null).statusCode());

        HttpResponse<String> created = send("POST", API + "/dashboard/", editor, true, dashboard);
        assertEquals(201, created.statusCode());
        long id = JSON.readTree(created.body()).get("id").longValue();
        assertEquals(403, send("DELETE", API + "/dashboard/" + id, editor, false, null).statusCode());
        assertEquals(200, send("DELETE", API + "/dashboard/" + id, editor, true, null).statusCode());
        // reads need no header
        assertEquals(200, send("GET", API + "/dashboard/", editor, false, null).statusCode());
    }

    @Test
    public void scriptsWithBasicLoginNeedNoCsrfHeader() throws Exception {
        String basic = "Basic " + Base64.getEncoder().encodeToString("viewer:viewer".getBytes(StandardCharsets.UTF_8));
        HttpRequest request = HttpRequest.newBuilder(URI.create(base + API + "/chart/data"))
                .POST(HttpRequest.BodyPublishers.ofString(QUERY))
                .header("Content-Type", "application/json")
                .header("Authorization", basic)
                .build();
        assertEquals(200, HTTP.send(request, HttpResponse.BodyHandlers.ofString()).statusCode());
    }

    // ---- the frontend as static files ----------------------------------------------------------------

    @Test
    public void servesTheBuiltFrontendNextToTheApis() throws Exception {
        HttpResponse<String> index = send("GET", "/", null, false, null);
        assertEquals(200, index.statusCode());
        assertTrue(index.body().contains("<title>frontend</title>"));
        assertTrue(index.headers().firstValue("Content-Type").orElse("").startsWith("text/html"));
        assertEquals(index.body(), send("GET", "/index.html", null, false, null).body());
        assertEquals("console.log('app')", send("GET", "/assets/app.js", null, false, null).body());
        assertEquals(404, send("GET", "/assets/missing.js", null, false, null).statusCode());

        // the APIs are not shadowed by the files
        assertEquals(401, send("GET", "/api/orders", null, false, null).statusCode());
        assertEquals(401, send("GET", API + "/dataset/", null, false, null).statusCode());
    }

    @Test
    public void servesNothingOutsideTheFrontendDirectory() throws Exception {
        // no directory listing
        int listing = send("GET", "/assets/", null, false, null).statusCode();
        assertTrue("GET /assets/ -> " + listing, listing == 403 || listing == 404);
        // no way up
        for (String path : new String[] {"/../", "/..%2f", "/%2e%2e/", "/assets/../../", "/assets/..%2f..%2f"}) {
            HttpRequest request = HttpRequest.newBuilder(new URI("http", null, "localhost", host.port(), null, null, null).resolve(path)).build();
            HttpResponse<String> response = HTTP.send(request, HttpResponse.BodyHandlers.ofString());
            assertTrue("GET " + path + " -> " + response.statusCode(), response.statusCode() >= 400 || response.body().contains("<title>frontend</title>"));
            assertTrue("GET " + path + " leaks", !response.body().contains("secret"));
        }
    }

    @Test
    public void withoutAFrontendDirectoryThereAreOnlyTheApis() throws Exception {
        try (HostServer apisOnly = new HostServer(0, ReportingDatabases.freshH2())) {
            HttpClient client = HttpClient.newHttpClient();
            String url = "http://localhost:" + apisOnly.port();
            assertEquals(404, client.send(HttpRequest.newBuilder(URI.create(url + "/")).build(), HttpResponse.BodyHandlers.ofString()).statusCode());
            assertEquals(401,
                    client.send(HttpRequest.newBuilder(URI.create(url + "/api/orders")).build(), HttpResponse.BodyHandlers.ofString()).statusCode());
        }
    }
}

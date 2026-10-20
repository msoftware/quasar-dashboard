package de.jentsch.quasardashboard.support;

import de.jentsch.quasardashboard.TestApplication;
import de.jentsch.quasardashboard.query.ResultCache;
import de.jentsch.quasardashboard.sampledata.SampleData;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Base of the REST integration tests: the sample data of the mock backend in H2, restored before
 * every test, and MockMvc helpers.
 */
@SpringBootTest(classes = TestApplication.class)
@AutoConfigureMockMvc
public abstract class ApiTest {

    protected static final String API = "/api/v1";

    @Autowired
    protected MockMvc mvc;

    @Autowired
    protected JsonMapper mapper;

    @Autowired
    protected SampleData sampleData;

    @Autowired
    protected ResultCache cache;

    /** Status and JSON body (or {@code null}) of a response. */
    public record Response(int status, JsonNode body, MockHttpServletResponse raw) {}

    @BeforeEach
    void restoreSampleData() {
        sampleData.installFacts();
        sampleData.resetMetadata();
        cache.clear();
    }

    protected Response get(String path) {
        return perform(MockMvcRequestBuilders.get(URI.create(API + path)));
    }

    protected Response getRaw(String pathAndQuery) {
        return perform(MockMvcRequestBuilders.get(URI.create(API + pathAndQuery)));
    }

    protected Response post(String path, Object body) {
        return perform(MockMvcRequestBuilders.post(URI.create(API + path)).contentType(MediaType.APPLICATION_JSON).content(json(body)));
    }

    protected Response put(String path, Object body) {
        return perform(MockMvcRequestBuilders.put(URI.create(API + path)).contentType(MediaType.APPLICATION_JSON).content(json(body)));
    }

    protected Response delete(String path) {
        return perform(MockMvcRequestBuilders.delete(URI.create(API + path)));
    }

    protected Response perform(MockHttpServletRequestBuilder request) {
        try {
            MockHttpServletResponse res = mvc.perform(request).andReturn().getResponse();
            String text = res.getContentAsString(StandardCharsets.UTF_8);
            boolean isJson = res.getContentType() != null && res.getContentType().contains("json");
            return new Response(res.getStatus(), isJson && !text.isEmpty() ? mapper.readTree(text) : null, res);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** {@code ?q=<url encoded JSON>} */
    protected String q(Object query) {
        return "?q=" + URLEncoder.encode(json(query), StandardCharsets.UTF_8);
    }

    protected String json(Object value) {
        return value instanceof String s ? s : mapper.writeValueAsString(value);
    }

    protected JsonNode tree(String json) {
        return mapper.readTree(json);
    }
}

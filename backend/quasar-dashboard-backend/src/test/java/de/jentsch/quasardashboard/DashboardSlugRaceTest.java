package de.jentsch.quasardashboard;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.doThrow;

import de.jentsch.quasardashboard.metadata.DashboardRepository;
import de.jentsch.quasardashboard.support.ApiTest;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

/**
 * A concurrent request takes the slug between the validation and the write: the slug check sees it
 * free, the unique constraint rejects the write, and the client still gets the validation's 409.
 * A duplicate key that is not about a taken slug stays a database error (500).
 */
class DashboardSlugRaceTest extends ApiTest {

    @MockitoSpyBean
    DashboardRepository dashboards;

    @Test
    void createReportsTheConflict() {
        doReturn(false).doCallRealMethod().when(dashboards).slugTaken("sales-overview", null);
        Response res = post("/dashboard/", Map.of("dashboard_title", "Copy", "slug", "sales-overview"));
        assertThat(res.status()).isEqualTo(409);
        assertThat(res.body().get("message").get("slug").get(0).stringValue()).isEqualTo("Slug already exists.");
        assertThat(get("/dashboard/").body().get("count").intValue()).isEqualTo(3);
    }

    @Test
    void updateReportsTheConflict() {
        doReturn(false).doCallRealMethod().when(dashboards).slugTaken("sales-overview", 2L);
        Response res = put("/dashboard/2", Map.of("slug", "sales-overview", "dashboard_title", "Renamed"));
        assertThat(res.status()).isEqualTo(409);
        assertThat(res.body().get("message").get("slug").get(0).stringValue()).isEqualTo("Slug already exists.");
        // rolled back: neither the slug nor the title changed
        assertThat(get("/dashboard/2").body().get("result").get("dashboard_title").stringValue()).isEqualTo("Web Traffic");
    }

    @Test
    void otherDuplicateKeysRemainDatabaseErrors() {
        doThrow(new DuplicateKeyException("duplicate")).when(dashboards).insert(any(), any());
        Map<String, Object> withoutSlug = new HashMap<>();
        withoutSlug.put("dashboard_title", "Copy");
        withoutSlug.put("slug", null);
        for (Map<String, Object> body : List.<Map<String, Object>>of(withoutSlug, Map.of("dashboard_title", "Copy", "slug", "free-slug"))) {
            Response res = post("/dashboard/", body);
            assertThat(res.status()).as(body.toString()).isEqualTo(500);
            assertThat(res.body().get("errors").get(0).get("error_type").stringValue()).isEqualTo("GENERIC_DB_ENGINE_ERROR");
        }
        doThrow(new DuplicateKeyException("duplicate")).when(dashboards).update(anyLong(), any(), any());
        assertThat(put("/dashboard/2", Map.of("dashboard_title", "Renamed")).status()).isEqualTo(500);
    }
}

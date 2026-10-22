package de.jentsch.quasardashboard;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;

import de.jentsch.quasardashboard.metadata.ChartRepository;
import de.jentsch.quasardashboard.metadata.DashboardRepository;
import de.jentsch.quasardashboard.support.ApiTest;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

/**
 * A concurrent request writes between the version check and the conditional {@code UPDATE}: the
 * update finds another version, writes nothing, and the client gets the same 409 as for a stale
 * version.
 */
class ConcurrentVersionTest extends ApiTest {

    @MockitoSpyBean
    ChartRepository charts;

    @MockitoSpyBean
    DashboardRepository dashboards;

    @Test
    void chartWriteLosesTheRace() {
        doReturn(false).when(charts).update(eq(1L), any(), eq(1L));
        Response res = put("/chart/1", Map.of("slice_name", "Mine", "version", 1));
        assertThat(res.status()).isEqualTo(409);
        assertThat(res.body().get("message").get("version").get(0).stringValue())
                .isEqualTo("Chart was changed by someone else. Reload and try again.");
        assertThat(get("/chart/1").body().get("result").get("slice_name").stringValue()).isEqualTo("Revenue by Region");
    }

    @Test
    void dashboardWritesLoseTheRace() {
        doReturn(false).when(dashboards).update(eq(3L), any(), eq(1L));
        assertThat(put("/dashboard/3", Map.of("description", "mine", "version", 1)).status()).isEqualTo(409);
        assertThat(put("/dashboard/3/filters", Map.of("native_filter_configuration", List.of(), "version", 1)).status())
                .isEqualTo(409);
        assertThat(get("/dashboard/3").body().get("result").get("version").longValue()).isEqualTo(1);
    }
}

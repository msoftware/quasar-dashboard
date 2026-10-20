package de.jentsch.quasardashboard.time;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

/** Port of {@code mock-backend/test/time-range.test.ts} (U-01 … U-05) plus edge cases. */
class TimeRangeTest {

    private static final Instant NOW = Instant.parse("2026-06-30T13:45:10Z");

    private static List<String> range(String expression) {
        TimeRange.Bounds b = TimeRange.parse(expression, NOW);
        return Arrays.asList(b.since() == null ? null : b.since().toString(), b.until() == null ? null : b.until().toString());
    }

    @Test
    void returnsAnOpenIntervalForNoFilterEmptyAndNull() {
        for (String e : Arrays.asList("No filter", "no filter", "", "  ", null)) {
            assertThat(range(e)).containsExactly(null, null);
        }
        assertThat(TimeRange.Bounds.OPEN.isOpen()).isTrue();
        assertThat(TimeRange.parse("Last day", NOW).isOpen()).isFalse();
    }

    @ParameterizedTest
    @CsvSource({
        "Last day, 2026-06-29T00:00:00Z, 2026-06-30T00:00:00Z",
        "Last week, 2026-06-23T00:00:00Z, 2026-06-30T00:00:00Z",
        "Last month, 2026-05-30T00:00:00Z, 2026-06-30T00:00:00Z",
        "Last quarter, 2026-03-30T00:00:00Z, 2026-06-30T00:00:00Z",
        "Last year, 2025-06-30T00:00:00Z, 2026-06-30T00:00:00Z",
        "Last 3 days, 2026-06-27T00:00:00Z, 2026-06-30T00:00:00Z",
        "Last 2 hours, 2026-06-30T11:45:10Z, 2026-06-30T13:45:10Z",
        "Last 30 minutes, 2026-06-30T13:15:10Z, 2026-06-30T13:45:10Z",
        "Last 10 seconds, 2026-06-30T13:45:00Z, 2026-06-30T13:45:10Z",
        "Last 2 weeks, 2026-06-16T00:00:00Z, 2026-06-30T00:00:00Z",
        "Last 6 months, 2025-12-30T00:00:00Z, 2026-06-30T00:00:00Z",
        "Last 2 years, 2024-06-30T00:00:00Z, 2026-06-30T00:00:00Z",
        "Last 2 quarters, 2025-12-30T00:00:00Z, 2026-06-30T00:00:00Z",
        "Next 7 days, 2026-06-30T00:00:00Z, 2026-07-07T00:00:00Z",
        "next 1 hour, 2026-06-30T13:45:10Z, 2026-06-30T14:45:10Z",
        "LAST 1 d, 2026-06-29T00:00:00Z, 2026-06-30T00:00:00Z",
    })
    void resolvesRelativeRanges(String expression, String since, String until) {
        assertThat(range(expression)).containsExactly(since, until);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "2024-01-01 : 2024-06-30 | 2024-01-01T00:00:00Z | 2024-06-30T00:00:00Z",
        "2024-01-01T10:30:00 : now | 2024-01-01T10:30:00Z | 2026-06-30T13:45:10Z",
        "2024-01-01T10:30:00+02:00 : today | 2024-01-01T08:30:00Z | 2026-06-30T00:00:00Z",
        "2024-01-01T10:30-0130 : today | 2024-01-01T12:00:00Z | 2026-06-30T00:00:00Z",
        "2024-01-01 10:30:15.5 : 2024-01-02T00:00:00z | 2024-01-01T10:30:15.500Z | 2024-01-02T00:00:00Z",
        "7 days ago : today | 2026-06-23T00:00:00Z | 2026-06-30T00:00:00Z",
        "1 year ago : 1 month ago | 2025-06-30T00:00:00Z | 2026-05-30T00:00:00Z",
        "3 hours ago : now | 2026-06-30T10:45:10Z | 2026-06-30T13:45:10Z",
        "today : 2 days later | 2026-06-30T00:00:00Z | 2026-07-02T00:00:00Z",
    })
    void resolvesExplicitRanges(String expression, String since, String until) {
        assertThat(range(expression)).containsExactly(since, until);
    }

    @Test
    void supportsOpenSides() {
        assertThat(range("2025-01-01 : ")).containsExactly("2025-01-01T00:00:00Z", null);
        assertThat(range(" : 2025-01-01")).containsExactly(null, "2025-01-01T00:00:00Z");
        assertThat(range(":")).containsExactly(null, null);
    }

    @ParameterizedTest
    @ValueSource(strings = {"Yesterday", "Last 0 days", "Last 3 fortnights", "2024-13-45 : now", "now : 2020-01-01", "2024-01-01",
        "5 eons ago : now", "2024-02-30 : now", "Last 99999999999999999999 days", "x : now", "99999999999999999999 days ago : now"})
    void rejectsInvalidExpressions(String bad) {
        assertThatThrownBy(() -> TimeRange.parse(bad, NOW)).isInstanceOf(TimeRangeException.class).hasMessageContaining("Invalid time range");
        assertThat(TimeRange.isValid(bad, NOW)).isFalse();
    }

    @Test
    void clampsMonthArithmeticAndValidates() {
        assertThat(TimeRange.add(Instant.parse("2026-03-31T00:00:00Z"), -1, TimeRange.Unit.MONTH)).isEqualTo("2026-02-28T00:00:00Z");
        assertThat(TimeRange.add(Instant.parse("2024-02-29T00:00:00Z"), 1, TimeRange.Unit.YEAR)).isEqualTo("2025-02-28T00:00:00Z");
        assertThat(TimeRange.isValid("Last week", NOW)).isTrue();
        assertThat(TimeRange.startOfDay(NOW)).isEqualTo("2026-06-30T00:00:00Z");
        assertThat(TimeRange.parseIso("not a date")).isNull();
        assertThat(TimeRange.parseIso("2026-06-30T25:00")).isNull();
    }

    @Test
    void timeGrainsHaveIsoCodes() {
        assertThat(TimeGrain.fromCode("P1M")).contains(TimeGrain.MONTH);
        assertThat(TimeGrain.fromCode("P2D")).isEmpty();
        assertThat(TimeGrain.FIFTEEN_MINUTES.minuteBucket()).isEqualTo(15);
        assertThat(TimeGrain.WEEK.unit()).isEqualTo("week");
        assertThat(TimeGrain.YEAR.code()).isEqualTo("P1Y");
    }
}

package de.jentsch.quasardashboard.sampledata;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;

/** CSV parsing and type conversion of the fact files. */
class SampleDataTest {

    @Test
    void parsesQuotedCsvCells() {
        assertThat(SampleData.parseCsvLine("a,\"b,c\",\"say \"\"hi\"\"\",,d"))
                .containsExactly("a", "b,c", "say \"hi\"", "", "d");
        assertThat(SampleData.parseCsvLine("")).containsExactly("");
    }

    @Test
    void convertsCellsToColumnTypes() {
        assertThat(SampleData.value("TIMESTAMP", "2024-06-30T04:53:00.000Z")).isEqualTo(LocalDateTime.parse("2024-06-30T04:53"));
        assertThat(SampleData.value("DATE", "2015-01-27")).isEqualTo(LocalDate.parse("2015-01-27"));
        assertThat(SampleData.value("BOOLEAN", "true")).isEqualTo(true);
        assertThat(SampleData.value("BIGINT", "100001")).isEqualTo(100001L);
        assertThat(SampleData.value("INTEGER", "5")).isEqualTo(5L);
        assertThat(SampleData.value("NUMERIC(12,2)", "737.5")).isEqualTo(new BigDecimal("737.5"));
        assertThat(SampleData.value("DECIMAL(10,2)", "1.25")).isEqualTo(new BigDecimal("1.25"));
        assertThat(SampleData.value("DOUBLE PRECISION", "0.35")).isEqualTo(0.35);
        assertThat(SampleData.value("VARCHAR", "EMEA")).isEqualTo("EMEA");
        assertThat(SampleData.value("VARCHAR", "")).isNull();
        assertThat(SampleData.NOW).hasToString("2026-06-30T00:00:00Z");
    }
}

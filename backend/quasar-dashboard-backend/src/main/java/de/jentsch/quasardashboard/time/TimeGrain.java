package de.jentsch.quasardashboard.time;

import java.util.Arrays;
import java.util.Optional;

/** Time grains of {@code QueryObject.time_grain} (ISO-8601 durations as in Superset). */
public enum TimeGrain {
    SECOND("PT1S", "second", 0),
    MINUTE("PT1M", "minute", 0),
    FIVE_MINUTES("PT5M", "5 minutes", 5),
    FIFTEEN_MINUTES("PT15M", "15 minutes", 15),
    THIRTY_MINUTES("PT30M", "30 minutes", 30),
    HOUR("PT1H", "hour", 0),
    DAY("P1D", "day", 0),
    WEEK("P1W", "week", 0),
    MONTH("P1M", "month", 0),
    QUARTER("P3M", "quarter", 0),
    YEAR("P1Y", "year", 0);

    private final String code;
    private final String unit;
    private final int minuteBucket;

    TimeGrain(String code, String unit, int minuteBucket) {
        this.code = code;
        this.unit = unit;
        this.minuteBucket = minuteBucket;
    }

    /** The ISO code, e.g. {@code P1M}. */
    public String code() {
        return code;
    }

    /** Unit as used by {@code date_trunc} ({@code month}, {@code week} …). */
    public String unit() {
        return unit;
    }

    /** Bucket size in minutes for {@code PT5M}, {@code PT15M}, {@code PT30M}; {@code 0} otherwise. */
    public int minuteBucket() {
        return minuteBucket;
    }

    public static Optional<TimeGrain> fromCode(String code) {
        return Arrays.stream(values()).filter(g -> g.code.equals(code)).findFirst();
    }
}

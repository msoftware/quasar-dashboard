package de.jentsch.quasardashboard.query;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;
import java.util.Map;

/**
 * Result of one query ({@code QueryResult} of the contract). Temporal values are epoch
 * milliseconds (UTC).
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record QueryResult(
        List<String> colnames,
        List<Integer> coltypes,
        int rowcount,
        List<Map<String, Object>> data,
        @JsonProperty("applied_filters") List<Map<String, String>> appliedFilters,
        @JsonProperty("rejected_filters") List<Map<String, String>> rejectedFilters,
        @JsonProperty("from_dttm") Long fromDttm,
        @JsonProperty("to_dttm") Long toDttm,
        String query,
        @JsonProperty("is_cached") boolean isCached,
        @JsonProperty("queried_dttm") String queriedDttm) {

    /** The same result marked as served from the cache. */
    public QueryResult cached() {
        return new QueryResult(colnames, coltypes, rowcount, data, appliedFilters, rejectedFilters, fromDttm, toDttm, query, true,
                queriedDttm);
    }
}

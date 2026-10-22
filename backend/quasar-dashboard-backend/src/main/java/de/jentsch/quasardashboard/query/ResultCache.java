package de.jentsch.quasardashboard.query;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Small LRU cache of query results with a time to live. {@code force: true} bypasses it; a hit is
 * reported as {@code is_cached: true}. A TTL of zero disables caching. Results with more than
 * {@code maxRowsPerEntry} rows are not cached, so the memory stays bounded.
 */
public class ResultCache {

    private record Entry(QueryResult result, Instant expires) {}

    private final Duration ttl;
    private final int maxRowsPerEntry;
    private final Clock clock;
    private final Map<String, Entry> entries;

    /** Without a row limit per entry. */
    public ResultCache(Duration ttl, int maxEntries, Clock clock) {
        this(ttl, maxEntries, Integer.MAX_VALUE, clock);
    }

    public ResultCache(Duration ttl, int maxEntries, int maxRowsPerEntry, Clock clock) {
        this.ttl = ttl;
        this.maxRowsPerEntry = maxRowsPerEntry;
        this.clock = clock;
        this.entries = new LinkedHashMap<>(16, 0.75f, true) {
            private static final long serialVersionUID = 1L;

            @Override
            protected boolean removeEldestEntry(Map.Entry<String, Entry> eldest) {
                return size() > maxEntries;
            }
        };
    }

    public boolean enabled() {
        return !ttl.isZero() && !ttl.isNegative();
    }

    /** The cached result (marked as cached) or {@code null}. */
    public synchronized QueryResult get(String key) {
        if (!enabled()) return null;
        Entry e = entries.get(key);
        if (e == null) return null;
        if (!clock.instant().isBefore(e.expires())) {
            entries.remove(key);
            return null;
        }
        return e.result().cached();
    }

    public synchronized void put(String key, QueryResult result) {
        if (enabled() && result.data().size() <= maxRowsPerEntry) entries.put(key, new Entry(result, clock.instant().plus(ttl)));
    }

    public synchronized void clear() {
        entries.clear();
    }

    public synchronized int size() {
        return entries.size();
    }
}

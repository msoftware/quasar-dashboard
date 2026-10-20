package de.jentsch.quasardashboard.autoconfigure;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/** Configuration of the dashboard backend ({@code quasar-dashboard.*}). */
@ConfigurationProperties("quasar-dashboard")
public class QuasarDashboardProperties {

    /** Switches the whole auto-configuration off. */
    private boolean enabled = true;

    /** Path prefix of the REST API (the frontend's {@code apiPrefix}). */
    private String apiPrefix = "/api/v1";

    /**
     * Fixed "now" for relative time ranges (e.g. sample data that ends at a fixed date). Empty =
     * system clock (UTC).
     */
    private Instant fixedNow;

    private final Metadata metadata = new Metadata();
    private final Cache cache = new Cache();
    private final Cors cors = new Cors();

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public String getApiPrefix() {
        return apiPrefix;
    }

    public void setApiPrefix(String apiPrefix) {
        this.apiPrefix = apiPrefix;
    }

    public Instant getFixedNow() {
        return fixedNow;
    }

    public void setFixedNow(Instant fixedNow) {
        this.fixedNow = fixedNow;
    }

    public Metadata getMetadata() {
        return metadata;
    }

    public Cache getCache() {
        return cache;
    }

    public Cors getCors() {
        return cors;
    }

    /** When the metadata tables ({@code qd_*}) are created. */
    public enum InitializeSchema {
        /** On every start ({@code CREATE TABLE IF NOT EXISTS}, idempotent). */
        ALWAYS,
        /** Never: the host manages the schema (e.g. Flyway with the shipped {@code schema.sql}). */
        NEVER
    }

    public static class Metadata {

        private InitializeSchema initializeSchema = InitializeSchema.ALWAYS;

        public InitializeSchema getInitializeSchema() {
            return initializeSchema;
        }

        public void setInitializeSchema(InitializeSchema initializeSchema) {
            this.initializeSchema = initializeSchema;
        }
    }

    public static class Cache {

        /** Lifetime of cached query results; {@code 0} disables the cache. */
        private Duration timeToLive = Duration.ofMinutes(5);

        /** Maximum number of cached query results (LRU). */
        private int maxEntries = 500;

        public Duration getTimeToLive() {
            return timeToLive;
        }

        public void setTimeToLive(Duration timeToLive) {
            this.timeToLive = timeToLive;
        }

        public int getMaxEntries() {
            return maxEntries;
        }

        public void setMaxEntries(int maxEntries) {
            this.maxEntries = maxEntries;
        }
    }

    public static class Cors {

        /** Origins allowed to call the API (e.g. {@code http://localhost:9000}); empty = no CORS mapping. */
        private List<String> allowedOrigins = new ArrayList<>();

        /** Request headers allowed in CORS requests. */
        private List<String> allowedHeaders = new ArrayList<>(List.of("Content-Type", "Authorization", "Accept"));

        public List<String> getAllowedOrigins() {
            return allowedOrigins;
        }

        public void setAllowedOrigins(List<String> allowedOrigins) {
            this.allowedOrigins = allowedOrigins;
        }

        public List<String> getAllowedHeaders() {
            return allowedHeaders;
        }

        public void setAllowedHeaders(List<String> allowedHeaders) {
            this.allowedHeaders = allowedHeaders;
        }
    }
}

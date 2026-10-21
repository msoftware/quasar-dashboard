package com.example.reporting;

import de.jentsch.quasardashboard.metadata.ChartRepository;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import tools.jackson.databind.json.JsonMapper;

/** The dashboard API: bearer tokens, viewers read and query, editors change charts and dashboards. */
@Configuration
class SecurityConfiguration {

    @Bean
    SecurityFilterChain dashboardApi(HttpSecurity http, ChartRepository charts, JsonMapper mapper) throws Exception {
        return http
                .securityMatcher("/api/v1/**")
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.GET, "/api/v1/**").hasAnyRole("VIEWER", "EDITOR")
                        // POST, but read-only: chart data and CSV export
                        .requestMatchers(HttpMethod.POST, "/api/v1/chart/data").hasAnyRole("VIEWER", "EDITOR")
                        .anyRequest().hasRole("EDITOR"))
                .oauth2ResourceServer(oauth -> oauth.jwt(Customizer.withDefaults()))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                // no cookies, no CSRF: the frontend sends a bearer token
                .csrf(csrf -> csrf.disable())
                // preflight requests are answered by the CORS mapping of quasar-dashboard.cors.*
                .cors(Customizer.withDefaults())
                // dataset permissions, after authentication and the role checks
                .addFilterAfter(new DatasetAccessFilter(charts, mapper), AuthorizationFilter.class)
                .build();
    }
}

package com.example.reporting;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;

/** Security and dataset permissions follow {@code quasar-dashboard.api-prefix}. */
@SpringBootTest(properties = "quasar-dashboard.api-prefix=/bi")
@AutoConfigureMockMvc
class CustomApiPrefixTest {

    @Autowired
    MockMvc mvc;

    @Test
    void protectsTheConfiguredPrefix() throws Exception {
        var ordersOnly = jwt().authorities(new SimpleGrantedAuthority("ROLE_VIEWER"), new SimpleGrantedAuthority("dataset:1"));
        mvc.perform(get("/bi/dataset/1")).andExpect(status().isUnauthorized());
        mvc.perform(get("/bi/dataset/1").with(ordersOnly)).andExpect(status().isOk());
        mvc.perform(get("/bi/dataset/2").with(ordersOnly)).andExpect(status().isForbidden());
    }
}

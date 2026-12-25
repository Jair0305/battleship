package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.SessionUser;
import com.jair.battleship.battleshipbackend.services.RateLimits;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.env.Environment;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.PropertiesLoaderUtils;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class LimitTests extends GameTestSupport {

    private static final String TOO_MANY = "Demasiados intentos. Espera un minuto y vuelve a probar.";
    private static final String[] LIMITS = {"tables", "logins", "identities"};
    private static final String LOGIN = "{\"username\":\"nadie\",\"password\":\"secreto\"}";

    @Autowired
    private WebApplicationContext context;
    @Autowired
    private RateLimits limits;
    @Autowired
    private Environment environment;
    private final int[] configured = new int[LIMITS.length];
    private MockMvc mvc;

    @BeforeEach
    void allowThreeOfEach() {
        mvc = MockMvcBuilders.webAppContextSetup(context).build();
        for (int i = 0; i < LIMITS.length; i++) {
            configured[i] = (int) ReflectionTestUtils.getField(limits, LIMITS[i]);
            ReflectionTestUtils.setField(limits, LIMITS[i], 3);
        }
    }

    @AfterEach
    void restore() {
        for (int i = 0; i < LIMITS.length; i++) {
            ReflectionTestUtils.setField(limits, LIMITS[i], configured[i]);
        }
    }

    @Test
    void signInsAreLimitedByAddress() throws Exception {
        for (int i = 0; i < 3; i++) {
            request("/api/auth/login", LOGIN, "198.51.100.1", 401, "Usuario o contraseña incorrectos.");
        }
        request("/api/auth/login", LOGIN, "198.51.100.1", 429, TOO_MANY);
        request("/api/auth/login", LOGIN, "198.51.100.2", 401, "Usuario o contraseña incorrectos.");
    }

    @Test
    void guestsAndAccountsShareTheLimitOfNewIdentities() throws Exception {
        request("/api/session/guest", "{}", "198.51.100.3", 200, null);
        request("/api/session/guest", "{}", "198.51.100.3", 200, null);
        request("/api/auth/register", "{\"username\":\"ana\",\"password\":\"x\",\"passwordConfirm\":\"x\"}",
                "198.51.100.3", 200, null);
        request("/api/session/guest", "{}", "198.51.100.3", 429, TOO_MANY);
        request("/api/session/guest", "{}", "198.51.100.4", 200, null);
        assertThat(sesionRepository.count()).isEqualTo(4);
    }

    @Test
    void openingTablesIsLimitedBySession() {
        SessionUser ana = guest("Ana");
        SessionUser beto = guest("Beto");
        service.createTable(sala.getId(), ana.token(), "Una");
        service.createTable(sala.getId(), ana.token(), "Otra");
        service.quickMatch(ana.token());

        assertRejected(HttpStatus.TOO_MANY_REQUESTS, TOO_MANY, () -> service.quickMatch(ana.token()));
        assertRejected(HttpStatus.TOO_MANY_REQUESTS, TOO_MANY,
                () -> service.createTable(sala.getId(), ana.token(), "Tercera"));
        assertThat(service.quickMatch(beto.token()).mySeat()).isEqualTo("B");
    }

    @Test
    void theServerStartsWithTwentyOfEachUnlessToldOtherwise() throws Exception {
        var shipped = PropertiesLoaderUtils.loadProperties(new ClassPathResource("application.properties"));
        for (String name : new String[] {"tables", "logins", "identities"}) {
            assertThat(shipped.getProperty("app.limits." + name + "-per-minute"))
                    .isEqualTo("${APP_LIMITS_" + name.toUpperCase() + "_PER_MINUTE:20}");
            assertThat(environment.getProperty("app.limits." + name + "-per-minute", Integer.class))
                    .as("tests stay clear of them").isGreaterThan(1000);
        }
    }

    private void request(String path, String json, String address, int code, String message) throws Exception {
        var result = mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(json).with(request -> {
            request.setRemoteAddr(address);
            return request;
        })).andExpect(status().is(code));
        if (message != null) {
            result.andExpect(jsonPath("$.message").value(message));
        }
    }
}

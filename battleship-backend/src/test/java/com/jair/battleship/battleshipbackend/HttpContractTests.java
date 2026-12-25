package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.SessionUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** What clients see: routes, status codes and messages. */
class HttpContractTests extends GameTestSupport {

    @Autowired
    private WebApplicationContext context;
    private MockMvc mvc;

    @BeforeEach
    void configureMvc() {
        mvc = MockMvcBuilders.webAppContextSetup(context).build();
    }

    @Test
    void heartbeatAnswersNoContentAndMarksActivity() throws Exception {
        SessionUser ana = guest("Ana");
        lastSeen(ana, Duration.ofMinutes(5));

        send("/api/session/heartbeat", ana.token(), null)
                .andExpect(status().isNoContent())
                .andExpect(content().string(""));

        assertThat(service.lobby(null).onlinePlayers()).hasSize(1);
        send("/api/session/heartbeat", "token-inexistente", null).andExpect(status().isUnauthorized());
    }

    @Test
    void logoutAlwaysAnswersNoContent() throws Exception {
        SessionUser ana = guest("Ana");
        for (String token : new String[] {ana.token(), ana.token(), "token-inexistente", null}) {
            send("/api/session/logout", token, null)
                    .andExpect(status().isNoContent())
                    .andExpect(content().string(""));
        }
        send("/api/session/heartbeat", ana.token(), null).andExpect(status().isUnauthorized());
    }

    @Test
    void quickMatchAnswersWithTheTableAndTheSeat() throws Exception {
        send("/api/quick-match", guest("Ana").token(), null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mySeat").value("A"))
                .andExpect(jsonPath("$.nombre").value("Mesa 1"))
                .andExpect(jsonPath("$.seatA.displayName").value("Ana"))
                .andExpect(jsonPath("$.participants").isEmpty());
        send("/api/quick-match", "token-inexistente", null).andExpect(status().isUnauthorized());
    }

    private ResultActions send(String path, String token, String json) throws Exception {
        var request = post(path).contentType(MediaType.APPLICATION_JSON);
        if (token != null) {
            request.header("X-Session-Token", token);
        }
        if (json != null) {
            request.content(json);
        }
        return mvc.perform(request);
    }
}

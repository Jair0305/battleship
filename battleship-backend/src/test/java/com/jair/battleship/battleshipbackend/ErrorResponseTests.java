package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.controllers.ApiExceptionHandler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.WebApplicationContext;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ErrorResponseTests extends GameTestSupport {

    private static final String INVALID = "Los datos enviados no son válidos.";
    private static final String FAILED = "No se pudo completar la acción.";

    @Autowired
    private WebApplicationContext context;
    private MockMvc mvc;

    @BeforeEach
    void configureMvc() {
        mvc = MockMvcBuilders.webAppContextSetup(context).build();
    }

    @Test
    void withoutASessionPeopleAreAskedToSignIn() throws Exception {
        expect(post("/api/quick-match"), 401, "Inicia sesión para continuar.");
        expect(get("/api/session/me"), 401, "Inicia sesión para continuar.");
    }

    @Test
    void whatCannotBeUnderstoodIsABadRequest() throws Exception {
        String token = guest("Ana").token();
        expect(post("/api/auth/login").content("{\"username\":"), 400, INVALID);
        expect(post("/api/auth/login"), 400, INVALID);
        expect(post("/api/mesas/1/ships").header("X-Session-Token", token).content("[]"), 400, INVALID);
        expect(get("/api/mesas/abc"), 400, INVALID);
        expect(get("/api/salas/99999999999999999999"), 400, INVALID);
    }

    @Test
    void theCodesOfTheFrameworkAreKept() throws Exception {
        expect(get("/api/no-existe"), 404, FAILED);
        expect(get("/api/quick-match"), 405, FAILED).andExpect(header().string(HttpHeaders.ALLOW, "POST"));
    }

    @Test
    void internalDetailsNeverReachPeople() throws Exception {
        mvc = MockMvcBuilders.standaloneSetup(new Failing()).setControllerAdvice(new ApiExceptionHandler()).build();

        expect(get("/integrity"), 409, "Ese cambio choca con otro más reciente. Inténtalo de nuevo.");
        for (String path : new String[] {"/state", "/argument", "/null"}) {
            expect(get(path), 500, FAILED);
        }
    }

    private ResultActions expect(MockHttpServletRequestBuilder request, int code, String message) throws Exception {
        return mvc.perform(request.contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().is(code))
                .andExpect(jsonPath("$.status").value(code))
                .andExpect(jsonPath("$.message").value(message))
                .andExpect(jsonPath("$.timestamp").isNotEmpty())
                .andExpect(content().string(not(containsString("usuario"))));
    }

    @RestController
    static class Failing {
        private static final String SQL = "insert into usuario (username) values ('ana')";

        @GetMapping("/integrity")
        void integrity() {
            throw new DataIntegrityViolationException(SQL);
        }

        @GetMapping("/state")
        void state() {
            throw new IllegalStateException(SQL);
        }

        @GetMapping("/argument")
        void argument() {
            throw new IllegalArgumentException(SQL);
        }

        @GetMapping("/null")
        void nothing() {
            throw new NullPointerException(SQL);
        }
    }
}

package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.entities.Usuario;
import com.jair.battleship.battleshipbackend.services.AuthService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AccountTests extends GameTestSupport {

    private static final String WRONG = "Usuario o contraseña incorrectos.";
    private static final String TAKEN = "Ese usuario ya está ocupado.";

    @Autowired
    private WebApplicationContext context;
    @Autowired
    private AuthService authService;
    @Autowired
    private PasswordEncoder encoder;
    private MockMvc mvc;

    @BeforeEach
    void configureMvc() {
        mvc = MockMvcBuilders.webAppContextSetup(context).build();
    }

    @Test
    void spacesAroundTheNameDoNotMatter() throws Exception {
        accepted("register", " jair ", "secreto", "jair");
        assertThat(usuarioRepository.findAll()).extracting(Usuario::getUsername).containsExactly("jair");

        accepted("login", "  jair", "secreto", "jair");
        rejected("register", "jair ", "secreto", "secreto", 409, TAKEN);
    }

    @Test
    void namesThatOnlyDifferInCaseAreTheSameName() throws Exception {
        accepted("register", "Íñigo", "secreto", "Íñigo");

        rejected("register", "íñigo", "secreto", "secreto", 409, TAKEN);
        accepted("login", "ÍÑIGO", "secreto", "Íñigo");
    }

    @Test
    void olderAccountsThatOnlyDifferInCaseKeepWorking() throws Exception {
        existing("Jair", "primera");
        existing("jair", "segunda");

        accepted("login", "Jair", "primera", "Jair");
        accepted("login", "jair", "segunda", "jair");
        rejected("login", "JAIR", "primera", null, 401, WRONG);
        rejected("login", "Jair", "segunda", null, 401, WRONG);
    }

    @Test
    void everyMistakeHasItsCodeAndItsMessage() throws Exception {
        rejected("register", "  ", "secreto", "secreto", 400, "Escribe tu usuario.");
        rejected("register", null, "secreto", "secreto", 400, "Escribe tu usuario.");
        rejected("register", "ana", null, null, 400, "Escribe una contraseña.");
        rejected("register", "ana", "ñ".repeat(37), "ñ".repeat(37), 400, "La contraseña es demasiado larga.");
        rejected("register", "ana", "secreto", "otra", 400, "Las contraseñas no coinciden.");
        rejected("register", "ana", "secreto", null, 400, "Las contraseñas no coinciden.");
        rejected("register", "a".repeat(65), "secreto", "secreto", 400, "El usuario es demasiado largo.");
        rejected("login", null, "secreto", null, 400, "Escribe tu usuario.");
        rejected("login", "ana", "", null, 400, "Escribe una contraseña.");
        rejected("login", "ana", "secreto", null, 401, WRONG);
        accepted("register", "ana", "x", "ana");
        rejected("login", "ana", "x".repeat(80), null, 401, WRONG);
    }

    @Test
    void twoSpellingsOfOneNameCannotBeRegisteredAtOnce() throws Exception {
        List<String> spellings = List.of("ana", "Ana", "ANA", "anA");
        CyclicBarrier start = new CyclicBarrier(spellings.size());
        try (ExecutorService threads = Executors.newFixedThreadPool(spellings.size())) {
            for (Future<Usuario> request : spellings.stream().map(name -> threads.submit(() -> {
                start.await(10, TimeUnit.SECONDS);
                return authService.register(name, "secreto", "secreto");
            })).toList()) {
                try {
                    request.get(20, TimeUnit.SECONDS);
                } catch (ExecutionException rejected) {
                    assertThat(rejected.getCause()).hasMessageContaining(TAKEN);
                }
            }
        }
        assertThat(usuarioRepository.count()).isEqualTo(1);
    }

    private void existing(String username, String password) {
        Usuario usuario = new Usuario();
        usuario.setUsername(username);
        usuario.setPasswordHash(encoder.encode(password));
        usuarioRepository.save(usuario);
    }

    private void accepted(String action, String username, String password, String displayName) throws Exception {
        mvc.perform(post("/api/auth/" + action).contentType(MediaType.APPLICATION_JSON)
                        .content(json(username, password, password)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value(displayName))
                .andExpect(jsonPath("$.token").isNotEmpty());
    }

    private void rejected(String action, String username, String password, String confirm, int code, String message)
            throws Exception {
        mvc.perform(post("/api/auth/" + action).contentType(MediaType.APPLICATION_JSON)
                        .content(json(username, password, confirm)))
                .andExpect(status().is(code))
                .andExpect(jsonPath("$.message").value(message))
                .andExpect(jsonPath("$.status").value(code));
    }

    private static String json(String username, String password, String confirm) {
        return "{\"username\":%s,\"password\":%s,\"passwordConfirm\":%s}"
                .formatted(quoted(username), quoted(password), quoted(confirm));
    }

    private static String quoted(String value) {
        return value == null ? "null" : "\"" + value + "\"";
    }
}

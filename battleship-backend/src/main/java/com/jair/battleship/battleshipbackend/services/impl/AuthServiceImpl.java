package com.jair.battleship.battleshipbackend.services.impl;

import com.jair.battleship.battleshipbackend.models.entities.Usuario;
import com.jair.battleship.battleshipbackend.repositories.UsuarioRepository;
import com.jair.battleship.battleshipbackend.services.AuthService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Optional;

@Service
public class AuthServiceImpl implements AuthService {

    private static final int MAX_USERNAME_LENGTH = 64;
    /** BCrypt does not look at anything beyond this. */
    private static final int MAX_PASSWORD_BYTES = 72;

    @Autowired private UsuarioRepository usuarioRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    @Override
    public Usuario register(String username, String password, String passwordConfirm) {
        String name = requireCredentials(username, password);
        if (name.length() > MAX_USERNAME_LENGTH) {
            throw error(HttpStatus.BAD_REQUEST, "El usuario es demasiado largo.");
        }
        if (isTooLong(password)) {
            throw error(HttpStatus.BAD_REQUEST, "La contraseña es demasiado larga.");
        }
        if (!password.equals(passwordConfirm)) {
            throw error(HttpStatus.BAD_REQUEST, "Las contraseñas no coinciden.");
        }
        Usuario u = new Usuario();
        u.setUsername(name);
        u.setPasswordHash(passwordEncoder.encode(password));
        // The database only rejects identical names; one at a time, "Ana" and "ana" cannot slip in together.
        synchronized (this) {
            if (usuarioRepository.existsByUsernameIgnoreCase(name)) {
                throw error(HttpStatus.CONFLICT, "Ese usuario ya está ocupado.");
            }
            return usuarioRepository.save(u);
        }
    }

    @Override
    public Usuario login(String username, String password) {
        String name = requireCredentials(username, password);
        return find(name)
                .filter(u -> !isTooLong(password) && passwordEncoder.matches(password, u.getPasswordHash()))
                .orElseThrow(() -> error(HttpStatus.UNAUTHORIZED, "Usuario o contraseña incorrectos."));
    }

    /** The exact name goes first: some older accounts differ only in upper and lower case. */
    private Optional<Usuario> find(String name) {
        return usuarioRepository.findByUsername(name).or(() -> {
            List<Usuario> similar = usuarioRepository.findByUsernameIgnoreCase(name);
            return similar.size() == 1 ? Optional.of(similar.get(0)) : Optional.empty();
        });
    }

    private static String requireCredentials(String username, String password) {
        if (username == null || username.isBlank()) {
            throw error(HttpStatus.BAD_REQUEST, "Escribe tu usuario.");
        }
        if (password == null || password.isBlank()) {
            throw error(HttpStatus.BAD_REQUEST, "Escribe una contraseña.");
        }
        return username.trim();
    }

    private static boolean isTooLong(String password) {
        return password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES;
    }

    private static ResponseStatusException error(HttpStatus status, String message) {
        return new ResponseStatusException(status, message);
    }
}

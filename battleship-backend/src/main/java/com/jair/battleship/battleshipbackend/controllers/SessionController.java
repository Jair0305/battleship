package com.jair.battleship.battleshipbackend.controllers;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.SessionUser;
import com.jair.battleship.battleshipbackend.services.MultiplayerService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/session")
public class SessionController {

    @Autowired
    private MultiplayerService multiplayerService;

    @PostMapping("/guest")
    public SessionUser guest(@RequestBody(required = false) Map<String, String> body) {
        String displayName = body == null ? null : body.get("displayName");
        return multiplayerService.createGuest(displayName);
    }

    @GetMapping("/me")
    public SessionUser me(@RequestHeader("X-Session-Token") String token) {
        return multiplayerService.currentSession(token);
    }

    /** Keeps an open tab online while its player only waits or watches. */
    @PostMapping("/heartbeat")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void heartbeat(@RequestHeader("X-Session-Token") String token) {
        multiplayerService.heartbeat(token);
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(@RequestHeader(value = "X-Session-Token", required = false) String token) {
        multiplayerService.logout(token);
    }
}

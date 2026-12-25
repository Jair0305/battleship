package com.jair.battleship.battleshipbackend.controllers;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.TableSnapshot;
import com.jair.battleship.battleshipbackend.services.MultiplayerService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/quick-match")
public class QuickMatchController {

    @Autowired
    private MultiplayerService multiplayerService;

    @PostMapping
    public TableSnapshot quickMatch(@RequestHeader("X-Session-Token") String token) {
        return multiplayerService.quickMatch(token);
    }
}

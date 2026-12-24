package com.jair.battleship.battleshipbackend.models.dto.multiplayer;

/** Someone who plays or played the match on display, seated or not. */
public record MatchParticipant(
        String seat,
        Long jugadorId,
        String displayName) {
}

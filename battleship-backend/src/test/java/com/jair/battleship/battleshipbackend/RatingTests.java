package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.SessionUser;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.ShotRequest;
import com.jair.battleship.battleshipbackend.models.entities.Usuario;
import com.jair.battleship.battleshipbackend.models.enums.EstadoPartida;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class RatingTests extends GameTestSupport {

    @Test
    void playingAgainstYourselfIsAllowedButDoesNotCount() {
        SessionUser oneTab = account("jair");
        SessionUser otherTab = service.createSessionForUser(usuarioRepository.findByUsername("jair").orElseThrow());

        Table won = play(oneTab, otherTab);
        fleet().ships().stream().flatMap(ship -> ship.cells().stream())
                .forEach(cell -> service.shoot(won.mesaId(), oneTab.token(), new ShotRequest(cell)));
        assertThat(match(won).getEstado()).isEqualTo(EstadoPartida.FINISHED);
        assertThat(match(won).getGanador().getId()).isEqualTo(won.alphaJugadorId());
        assertNothingCounted();

        Table resigned = play(oneTab, otherTab);
        service.resign(resigned.mesaId(), oneTab.token());
        assertThat(match(resigned).getEstado()).isEqualTo(EstadoPartida.ABANDONED);
        assertNothingCounted();
    }

    private void assertNothingCounted() {
        assertThat(usuarioRepository.findByUsername("jair").orElseThrow())
                .extracting(Usuario::getRating, Usuario::getGamesPlayed, Usuario::getWins, Usuario::getLosses)
                .containsExactly(1200, 0, 0, 0);
        assertThat(puntuacionRepository.findAll()).isEmpty();
    }
}

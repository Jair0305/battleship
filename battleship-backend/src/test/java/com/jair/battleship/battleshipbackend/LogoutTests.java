package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.PublicPlayer;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.SessionUser;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.TableSnapshot;
import com.jair.battleship.battleshipbackend.models.entities.Usuario;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LogoutTests extends GameTestSupport {

    @Test
    void signingOutFreesTheSeatAndInvalidatesTheToken() {
        Table table = seat(guest("Ana"), guest("Beto"));

        service.logout(table.alpha().token());

        TableSnapshot after = service.table(table.mesaId(), table.bravo().token());
        assertThat(after.seatA().occupied()).isFalse();
        assertThat(after.seatB().occupied()).isTrue();
        assertThat(service.lobby(null).onlinePlayers()).extracting(PublicPlayer::displayName).containsExactly("Beto");
        assertThatThrownBy(() -> service.currentSession(table.alpha().token()))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("401");
        assertThatThrownBy(() -> service.quickMatch(table.alpha().token()))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("401");
    }

    @Test
    void signingOutInTheMiddleOfAMatchLosesIt() {
        Table table = play(account("ana"), account("beto"));

        service.logout(table.alpha().token());

        TableSnapshot after = service.table(table.mesaId(), table.bravo().token());
        assertThat(after.estado()).isEqualTo("ABANDONED");
        assertThat(after.ganadorId()).isEqualTo(table.bravoJugadorId());
        assertThat(after.seatA().occupied()).isFalse();
        assertThat(after.participants()).hasSize(2);
        assertThat(usuarioRepository.findByUsername("beto").orElseThrow().getRating()).isEqualTo(1220);
        assertThat(usuarioRepository.findByUsername("ana").orElseThrow().getRating()).isEqualTo(1180);
    }

    @Test
    void visitorsStopCountingAndOtherSessionsOfTheAccountGoOn() {
        Table table = seat(guest("Ana"), guest("Beto"));
        SessionUser phone = account("jair");
        Usuario usuario = usuarioRepository.findByUsername("jair").orElseThrow();
        SessionUser laptop = service.createSessionForUser(usuario);
        service.joinTable(table.mesaId(), phone.token());
        assertThat(service.joinTable(table.mesaId(), laptop.token()).spectators()).isEqualTo(2);

        service.logout(phone.token());

        assertThat(service.table(table.mesaId(), laptop.token()).spectators()).isEqualTo(1);
        assertThat(service.currentSession(laptop.token()).displayName()).isEqualTo("jair");
    }

    @Test
    void anUnknownTokenIsNotAnError() {
        SessionUser ana = guest("Ana");
        service.logout(ana.token());

        for (String token : new String[] {ana.token(), "token-inexistente", " ", null}) {
            assertThatCode(() -> service.logout(token)).doesNotThrowAnyException();
        }
    }
}

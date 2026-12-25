package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.ShotRequest;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.TableSnapshot;
import com.jair.battleship.battleshipbackend.models.entities.Disparo;
import com.jair.battleship.battleshipbackend.models.entities.Partida;
import com.jair.battleship.battleshipbackend.models.entities.Usuario;
import com.jair.battleship.battleshipbackend.models.enums.EstadoPartida;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

class MissedTurnsTests extends GameTestSupport {

    @Test
    void theThirdMissedTurnInARowLosesTheMatch() {
        Table table = play(account("ana"), account("beto"));

        letTurnRunOut(table, table.alphaJugadorId());
        letTurnRunOut(table, table.alphaJugadorId());
        assertThat(match(table).getEstado()).isEqualTo(EstadoPartida.IN_PROGRESS);
        assertThat(shots(table)).hasSize(2).allMatch(Disparo::isAutomatic);

        letTurnRunOut(table, table.alphaJugadorId());

        TableSnapshot result = service.table(table.mesaId(), table.bravo().token());
        assertThat(result.estado()).isEqualTo("ABANDONED");
        assertThat(result.ganadorId()).isEqualTo(table.bravoJugadorId());
        assertThat(shots(table)).as("nobody shoots for them a third time").hasSize(2);
        Usuario winner = usuarioRepository.findByUsername("beto").orElseThrow();
        Usuario loser = usuarioRepository.findByUsername("ana").orElseThrow();
        assertThat(winner.getWins()).isEqualTo(1);
        assertThat(loser.getLosses()).isEqualTo(1);
        assertThat(winner.getRating()).isEqualTo(1220);
        assertThat(loser.getRating()).isEqualTo(1180);
    }

    @Test
    void shootingInTimeStartsTheCountAgain() {
        Table table = play(guest("Ana"), guest("Beto"));
        letTurnRunOut(table, table.alphaJugadorId());
        letTurnRunOut(table, table.alphaJugadorId());

        shoot(table, table.alpha().token(), table.alphaJugadorId());
        letTurnRunOut(table, table.alphaJugadorId());
        letTurnRunOut(table, table.alphaJugadorId());
        assertThat(match(table).getEstado()).isEqualTo(EstadoPartida.IN_PROGRESS);

        letTurnRunOut(table, table.alphaJugadorId());
        assertThat(match(table).getEstado()).isEqualTo(EstadoPartida.ABANDONED);
    }

    @Test
    void eachPlayerHasTheirOwnCount() {
        Table table = play(guest("Ana"), guest("Beto"));
        letTurnRunOut(table, table.alphaJugadorId());
        letTurnRunOut(table, table.bravoJugadorId());
        letTurnRunOut(table, table.alphaJugadorId());
        shoot(table, table.bravo().token(), table.bravoJugadorId());
        assertThat(match(table).getEstado()).isEqualTo(EstadoPartida.IN_PROGRESS);

        // The rival's shots in between do not save whoever is away.
        letTurnRunOut(table, table.alphaJugadorId());

        assertThat(match(table).getEstado()).isEqualTo(EstadoPartida.ABANDONED);
        assertThat(match(table).getGanador().getId()).isEqualTo(table.bravoJugadorId());
    }

    private void letTurnRunOut(Table table, Long jugadorId) {
        Partida partida = match(table);
        partida.setTurnoActualJugadorId(jugadorId);
        partida.setTurnDeadlineAt(Instant.now().minusSeconds(1));
        partidaRepository.save(partida);
        service.processDueAutoActions();
    }

    private void shoot(Table table, String token, Long jugadorId) {
        Partida partida = match(table);
        partida.setTurnoActualJugadorId(jugadorId);
        partidaRepository.save(partida);
        Set<String> used = service.table(table.mesaId(), token).privateView().targetShots().keySet();
        String water = IntStream.rangeClosed(1, 10).mapToObj(column -> "J" + column)
                .filter(cell -> !used.contains(cell)).findFirst().orElseThrow();
        service.shoot(table.mesaId(), token, new ShotRequest(water));
    }

    private List<Disparo> shots(Table table) {
        return disparoRepository.findByPartidaIdOrderByTimestampAsc(match(table).getId());
    }
}

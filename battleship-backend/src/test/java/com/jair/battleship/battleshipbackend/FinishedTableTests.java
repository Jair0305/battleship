package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.MatchParticipant;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.SessionUser;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.ShotRequest;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.TableSnapshot;
import com.jair.battleship.battleshipbackend.models.entities.Mesa;
import com.jair.battleship.battleshipbackend.models.enums.EstadoPartida;
import org.junit.jupiter.api.Test;

import java.util.function.BiConsumer;

import static org.assertj.core.api.Assertions.assertThat;

class FinishedTableTests extends GameTestSupport {

    @Test
    void theRemainingPlayerKeepsTheWholeResultAfterTheRivalLeaves() {
        Table table = play(guest("Ana"), guest("Beto"));
        service.shoot(table.mesaId(), table.alpha().token(), new ShotRequest("A1"));
        service.resign(table.mesaId(), table.bravo().token());
        service.leaveTable(table.mesaId(), table.bravo().token());

        TableSnapshot result = service.table(table.mesaId(), table.alpha().token());

        assertThat(result.estado()).isEqualTo("ABANDONED");
        assertThat(result.ganadorId()).isEqualTo(table.alphaJugadorId());
        assertThat(result.seatA().occupied()).isTrue();
        assertThat(result.seatB().occupied()).isFalse();
        assertThat(result.privateView().ownShips()).hasSize(20);
        assertThat(result.privateView().opponentShipsPlaced()).isTrue();
        assertThat(result.privateView().targetShots()).containsEntry("A1", "HIT");
        assertThat(result.privateView().revealedShips().get(table.bravoJugadorId())).hasSize(20);
        assertThat(result.privateView().history()).hasSize(1);
        assertThat(result.participants()).containsExactly(
                new MatchParticipant("A", table.alphaJugadorId(), "Ana"),
                new MatchParticipant("B", table.bravoJugadorId(), "Beto"));
    }

    @Test
    void spectatorsKeepSeeingBothSidesOfTheResult() {
        Table table = play(guest("Ana"), guest("Beto"));
        SessionUser caro = guest("Caro");
        service.leaveTable(table.mesaId(), table.alpha().token());

        TableSnapshot result = service.joinTable(table.mesaId(), caro.token());

        assertThat(result.privateView()).isNull();
        assertThat(result.spectatorView().players())
                .containsEntry(table.alphaJugadorId(), "Ana")
                .containsEntry(table.bravoJugadorId(), "Beto");
        assertThat(result.spectatorView().revealedShips())
                .containsOnlyKeys(table.alphaJugadorId(), table.bravoJugadorId());
        assertThat(result.participants()).extracting(MatchParticipant::displayName).containsExactly("Ana", "Beto");
    }

    @Test
    void theTableStartsOverOnceBothPlayersAreGone() {
        Table table = play(guest("Ana"), guest("Beto"));
        SessionUser caro = guest("Caro");
        service.resign(table.mesaId(), table.bravo().token());
        service.leaveTable(table.mesaId(), table.bravo().token());

        TableSnapshot emptied = service.leaveTable(table.mesaId(), table.alpha().token());
        assertNoMatch(emptied, "WAITING_FOR_PLAYERS");
        assertNoMatch(service.joinTable(table.mesaId(), caro.token()), "WAITING_FOR_PLAYERS");

        TableSnapshot seated = service.sit(table.mesaId(), "A", caro.token());
        assertThat(seated.mySeat()).isEqualTo("A");
        assertNoMatch(seated, "WAITING_FOR_PLAYERS");
    }

    @Test
    void aNewcomerReplacesTheFinishedMatch() {
        Table table = play(guest("Ana"), guest("Beto"));
        SessionUser caro = guest("Caro");
        service.resign(table.mesaId(), table.bravo().token());
        service.leaveTable(table.mesaId(), table.bravo().token());

        assertNoMatch(service.sit(table.mesaId(), "B", caro.token()), "PLAYERS_SEATED");
        assertNoMatch(service.table(table.mesaId(), table.alpha().token()), "PLAYERS_SEATED");

        // The old result must not come back when the newcomer changes their mind.
        service.leaveTable(table.mesaId(), caro.token());
        assertNoMatch(service.table(table.mesaId(), table.alpha().token()), "WAITING_FOR_PLAYERS");

        service.sit(table.mesaId(), "B", caro.token());
        service.ready(table.mesaId(), table.alpha().token());
        TableSnapshot started = service.ready(table.mesaId(), caro.token());
        assertThat(started.estado()).isEqualTo("PLACING_SHIPS");
        assertThat(started.privateView().ownShipsPlaced()).isFalse();
    }

    @Test
    void aParticipantWhoComesBackStillFindsTheResult() {
        Table table = play(guest("Ana"), guest("Beto"));
        service.resign(table.mesaId(), table.bravo().token());
        service.stand(table.mesaId(), table.bravo().token());

        TableSnapshot back = service.sit(table.mesaId(), "B", table.bravo().token());

        assertThat(back.estado()).isEqualTo("ABANDONED");
        assertThat(back.ganadorId()).isEqualTo(table.alphaJugadorId());
        assertThat(back.privateView().revealedShips()).containsKeys(table.alphaJugadorId(), table.bravoJugadorId());
    }

    @Test
    void leavingInTheMiddleOfAMatchLosesItAndFreesTheSeat() {
        quitAndCheck((table, token) -> service.leaveTable(table.mesaId(), token));
        startWithOneEmptyRoom();
        quitAndCheck((table, token) -> service.stand(table.mesaId(), token));
    }

    private void quitAndCheck(BiConsumer<Table, String> quit) {
        Table table = play(guest("Ana"), guest("Beto"));

        quit.accept(table, table.alpha().token());

        TableSnapshot result = service.table(table.mesaId(), table.bravo().token());
        assertThat(result.estado()).isEqualTo("ABANDONED");
        assertThat(result.ganadorId()).isEqualTo(table.bravoJugadorId());
        assertThat(result.seatA().occupied()).isFalse();
        assertThat(result.seatB().occupied()).isTrue();
        assertThat(result.privateView().revealedShips().get(table.alphaJugadorId())).hasSize(20);
    }

    @Test
    void tablesAlreadyDeadInProductionRecoverOnTheirOwn() {
        // What production holds today: last match abandoned, both seats empty, state never reset.
        Table table = play(guest("Ana"), guest("Beto"));
        service.resign(table.mesaId(), table.bravo().token());
        Mesa mesa = mesaRepository.findById(table.mesaId()).orElseThrow();
        mesa.setSeatA(null);
        mesa.setSeatB(null);
        mesa.setEstado(EstadoPartida.ABANDONED);
        mesaRepository.save(mesa);
        SessionUser caro = guest("Caro");
        SessionUser dani = guest("Dani");

        assertThat(service.lobby(null).salas().get(0).mesas())
                .allSatisfy(listed -> assertNoMatch(listed, "WAITING_FOR_PLAYERS"));
        assertNoMatch(service.table(table.mesaId(), null), "WAITING_FOR_PLAYERS");
        assertNoMatch(service.joinTable(table.mesaId(), caro.token()), "WAITING_FOR_PLAYERS");
        assertNoMatch(service.sit(table.mesaId(), "A", caro.token()), "WAITING_FOR_PLAYERS");
        assertNoMatch(service.sit(table.mesaId(), "B", dani.token()), "PLAYERS_SEATED");
        service.ready(table.mesaId(), caro.token());
        assertThat(service.ready(table.mesaId(), dani.token()).estado()).isEqualTo("PLACING_SHIPS");
    }

    @Test
    void aMatchThatLostAPlayerIsCancelledInsteadOfClosingTheTable() {
        Table table = play(guest("Ana"), guest("Beto"));
        Mesa mesa = mesaRepository.findById(table.mesaId()).orElseThrow();
        mesa.setSeatB(null);
        mesaRepository.save(mesa);

        service.processDueAutoActions();

        assertThat(match(table).getEstado()).isEqualTo(EstadoPartida.CANCELLED);
        assertNoMatch(service.sit(table.mesaId(), "B", guest("Caro").token()), "PLAYERS_SEATED");
    }

    private static void assertNoMatch(TableSnapshot table, String estado) {
        assertThat(table.estado()).isEqualTo(estado);
        assertThat(table.partidaId()).isNull();
        assertThat(table.ganadorId()).isNull();
        assertThat(table.turnoActualJugadorId()).isNull();
        assertThat(table.privateView()).isNull();
        assertThat(table.spectatorView()).isNull();
        assertThat(table.participants()).isEmpty();
    }
}

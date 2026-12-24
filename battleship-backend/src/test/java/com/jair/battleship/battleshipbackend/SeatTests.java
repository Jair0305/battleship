package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.SessionUser;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.TableSnapshot;
import com.jair.battleship.battleshipbackend.models.enums.EstadoPartida;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;

class SeatTests extends GameTestSupport {

    @Test
    void aPlayerSilentForMoreThanTwoMinutesLosesTheSeat() {
        Table table = seat(guest("Ana"), guest("Beto"));
        lastSeen(table.alpha(), Duration.ofSeconds(115));
        lastSeen(table.bravo(), Duration.ofSeconds(125));

        service.releaseAbsentPlayers();

        TableSnapshot after = service.table(table.mesaId(), table.alpha().token());
        assertThat(after.seatA().displayName()).isEqualTo("Ana");
        assertThat(after.seatB().occupied()).isFalse();
        assertThat(after.estado()).isEqualTo("WAITING_FOR_PLAYERS");
    }

    @Test
    void bothGhostsAreRemovedAtOnce() {
        Table table = seat(guest("Ana"), guest("Beto"));
        lastSeen(table.alpha(), Duration.ofMinutes(10));
        sesionRepository.deleteById(table.bravo().id());

        service.releaseAbsentPlayers();

        TableSnapshot after = service.table(table.mesaId(), null);
        assertThat(after.seatA().occupied()).isFalse();
        assertThat(after.seatB().occupied()).isFalse();
    }

    @Test
    void aRunningMatchKeepsItsPlayersEvenIfTheyAreSilent() {
        Table table = play(guest("Ana"), guest("Beto"));
        lastSeen(table.bravo(), Duration.ofMinutes(10));

        service.releaseAbsentPlayers();

        TableSnapshot after = service.table(table.mesaId(), table.alpha().token());
        assertThat(after.estado()).isEqualTo("IN_PROGRESS");
        assertThat(after.seatB().occupied()).isTrue();
    }

    @Test
    void theOtherPlayerKeepsTheResultWhenTheRivalVanishesAfterTheMatch() {
        Table table = play(guest("Ana"), guest("Beto"));
        service.resign(table.mesaId(), table.bravo().token());
        lastSeen(table.bravo(), Duration.ofMinutes(3));

        service.releaseAbsentPlayers();

        TableSnapshot after = service.table(table.mesaId(), table.alpha().token());
        assertThat(after.seatB().occupied()).isFalse();
        assertThat(after.estado()).isEqualTo("ABANDONED");
        assertThat(after.ganadorId()).isEqualTo(table.alphaJugadorId());
        assertThat(after.participants()).hasSize(2);
    }

    @Test
    void sittingSomewhereElseFreesThePreviousSeat() {
        Table table = seat(guest("Ana"), guest("Beto"));
        Long otherTable = service.createTable(sala.getId(), table.alpha().token(), "Otra").id();

        TableSnapshot after = service.sit(otherTable, "B", table.alpha().token());

        assertThat(after.mySeat()).isEqualTo("B");
        TableSnapshot previous = service.table(table.mesaId(), table.bravo().token());
        assertThat(previous.seatA().occupied()).isFalse();
        assertThat(previous.seatB().displayName()).isEqualTo("Beto");
        assertThat(previous.estado()).isEqualTo("WAITING_FOR_PLAYERS");
    }

    @Test
    void aRunningMatchSomewhereElseMustEndFirst() {
        Table table = play(guest("Ana"), guest("Beto"));
        Long otherTable = service.createTable(sala.getId(), table.alpha().token(), "Otra").id();

        assertRejected(HttpStatus.CONFLICT, "Ya tienes una partida en curso en Mesa de prueba.",
                () -> service.sit(otherTable, "A", table.alpha().token()));

        assertThat(match(table).getEstado()).isEqualTo(EstadoPartida.IN_PROGRESS);
        assertThat(service.table(otherTable, table.alpha().token()).seatA().occupied()).isFalse();
    }

    @Test
    void aRejectedSeatDoesNotCostThePreviousOne() {
        Table table = seat(guest("Ana"), guest("Beto"));
        SessionUser caro = guest("Caro");
        Long otherTable = service.createTable(sala.getId(), caro.token(), "Otra").id();
        service.sit(otherTable, "A", caro.token());

        assertRejected(HttpStatus.CONFLICT, "El asiento A está ocupado.",
                () -> service.sit(otherTable, "A", table.alpha().token()));

        assertThat(service.table(table.mesaId(), table.alpha().token()).mySeat()).isEqualTo("A");
    }
}

package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.SessionUser;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.TableSnapshot;
import com.jair.battleship.battleshipbackend.models.entities.Mesa;
import com.jair.battleship.battleshipbackend.models.entities.Sala;
import com.jair.battleship.battleshipbackend.models.entities.Usuario;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

class QuickMatchTests extends GameTestSupport {

    @Autowired
    private TransactionTemplate transactions;
    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void twoPeopleEndUpFacingEachOther() {
        TableSnapshot ana = service.quickMatch(guest("Ana").token());
        TableSnapshot beto = service.quickMatch(guest("Beto").token());

        assertThat(ana.mySeat()).isEqualTo("A");
        assertThat(ana.estado()).isEqualTo("WAITING_FOR_PLAYERS");
        assertThat(beto.id()).isEqualTo(ana.id());
        assertThat(beto.mySeat()).isEqualTo("B");
        assertThat(beto.estado()).isEqualTo("PLAYERS_SEATED");
    }

    @Test
    void whoeverAlreadyHasASeatGoesBackToIt() {
        Table table = play(guest("Ana"), guest("Beto"));
        service.quickMatch(guest("Caro").token());

        TableSnapshot back = service.quickMatch(table.bravo().token());

        assertThat(back.id()).isEqualTo(table.mesaId());
        assertThat(back.mySeat()).isEqualTo("B");
        assertThat(back.estado()).isEqualTo("IN_PROGRESS");
    }

    @Test
    void fromAFinishedMatchItLooksForANewRivalAndFreesTheOldSeat() {
        Table table = play(guest("Ana"), guest("Beto"));
        service.resign(table.mesaId(), table.bravo().token());
        Long waiting = service.quickMatch(guest("Caro").token()).id();

        TableSnapshot found = service.quickMatch(table.alpha().token());

        assertThat(found.id()).isEqualTo(waiting);
        assertThat(found.estado()).isEqualTo("PLAYERS_SEATED");
        TableSnapshot result = service.table(table.mesaId(), table.bravo().token());
        assertThat(result.seatA().occupied()).isFalse();
        assertThat(result.estado()).isEqualTo("ABANDONED");
        // The one who stayed is looking at the result, not asking for somebody else.
        assertThat(service.quickMatch(guest("Dani").token()).id()).isNotEqualTo(table.mesaId());
    }

    @Test
    void whoeverStaysAtAFinishedMatchAloneCanAlsoAskForAnotherRival() {
        Table table = play(guest("Ana"), guest("Beto"));
        service.resign(table.mesaId(), table.bravo().token());
        service.leaveTable(table.mesaId(), table.bravo().token());

        TableSnapshot fresh = service.quickMatch(table.alpha().token());

        assertThat(fresh.mySeat()).isEqualTo("A");
        assertThat(fresh.estado()).isEqualTo("WAITING_FOR_PLAYERS");
        assertThat(fresh.partidaId()).isNull();
        assertThat(service.quickMatch(table.bravo().token()).id()).isEqualTo(fresh.id());
    }

    @Test
    void theLastRivalOnlyReturnsWhenNobodyElseWaits() {
        Table table = play(guest("Ana"), guest("Beto"));
        service.resign(table.mesaId(), table.bravo().token());
        Long oldest = service.quickMatch(table.alpha().token()).id();
        SessionUser caro = guest("Caro");
        Long other = service.createTable(sala.getId(), caro.token(), "Mesa de Caro").id();
        service.sit(other, "A", caro.token());
        assertThat(oldest).isLessThan(other);

        assertThat(service.quickMatch(table.bravo().token()).id()).isEqualTo(other);
        // Somebody who did not play against her still goes to the oldest table.
        assertThat(service.quickMatch(guest("Dani").token()).id()).isEqualTo(oldest);
    }

    @Test
    void whoeverLeavesWhileTheirLastRivalLooksForThemStaysOut() throws Exception {
        Table table = play(guest("Ana"), guest("Beto"));
        service.resign(table.mesaId(), table.bravo().token());
        service.leaveTable(table.mesaId(), table.bravo().token());
        assertThat(service.quickMatch(table.alpha().token()).id()).isEqualTo(table.mesaId());

        try (ExecutorService thread = Executors.newSingleThreadExecutor()) {
            Future<TableSnapshot> search = transactions.execute(status -> {
                mesaRepository.findByIdForUpdate(table.mesaId()).orElseThrow();
                Future<TableSnapshot> started = thread.submit(() -> service.quickMatch(table.bravo().token()));
                waitUntilSomebodyIsHeldBack();
                service.leaveTable(table.mesaId(), table.alpha().token());
                return started;
            });

            TableSnapshot found = search.get(10, TimeUnit.SECONDS);
            assertThat(found.mySeat()).isEqualTo("A");
            assertThat(found.seatB().occupied()).isFalse();
            assertThat(service.table(table.mesaId(), table.alpha().token()).mySeat()).isNull();
        }
    }

    private void waitUntilSomebodyIsHeldBack() {
        long end = System.nanoTime() + Duration.ofSeconds(5).toNanos();
        while (jdbc.queryForObject("select count(*) from INFORMATION_SCHEMA.SESSIONS where BLOCKER_ID is not null",
                Integer.class) == 0) {
            assertThat(System.nanoTime()).as("nobody waited for the table").isLessThan(end);
            Thread.onSpinWait();
        }
    }

    @Test
    void thePersonAtTheOldestTableGoesFirst() {
        SessionUser ana = guest("Ana");
        SessionUser beto = guest("Beto");
        Long first = service.createTable(sala.getId(), ana.token(), "Primera").id();
        Long second = service.createTable(sala.getId(), beto.token(), "Segunda").id();
        service.sit(second, "A", beto.token());
        service.sit(first, "B", ana.token());

        TableSnapshot found = service.quickMatch(guest("Caro").token());

        assertThat(found.id()).isEqualTo(first);
        assertThat(found.mySeat()).isEqualTo("A");
    }

    @Test
    void nobodyIsPairedWithSomebodyWhoLeftOrWithTheirOwnAccount() {
        SessionUser gone = guest("Ana");
        Long abandoned = service.quickMatch(gone.token()).id();
        lastSeen(gone, Duration.ofMinutes(3));
        SessionUser phone = account("jair");
        Usuario usuario = usuarioRepository.findByUsername("jair").orElseThrow();
        Long own = service.quickMatch(phone.token()).id();
        assertThat(own).isNotEqualTo(abandoned);

        TableSnapshot laptop = service.quickMatch(service.createSessionForUser(usuario).token());

        assertThat(laptop.id()).isNotIn(abandoned, own);
        assertThat(laptop.mySeat()).isEqualTo("A");
    }

    @Test
    void anEmptyTableIsUsedAsIfItWereNew() {
        Table table = seat(guest("Ana"), guest("Beto"));
        service.leaveTable(table.mesaId(), table.alpha().token());
        service.leaveTable(table.mesaId(), table.bravo().token());
        Mesa old = mesaRepository.findById(table.mesaId()).orElseThrow();
        old.setRematchA(true);
        old.setReadyB(true);
        SessionUser gone = guest("Caro");
        lastSeen(gone, Duration.ofMinutes(3));
        old.setSpectatorSessionIds(new HashSet<>(List.of(gone.id())));
        mesaRepository.save(old);

        TableSnapshot found = service.quickMatch(guest("Dani").token());

        assertThat(found.id()).isEqualTo(table.mesaId());
        assertThat(found.nombre()).isEqualTo("Mesa 1");
        assertThat(found.rematchA()).isFalse();
        assertThat(found.seatB().ready()).isFalse();
        lastSeen(gone, Duration.ZERO);
        assertThat(service.table(found.id(), null).spectators()).isZero();
    }

    @Test
    void aTableSomebodyJustOpenedIsLeftToThem() {
        Long opened = service.createTable(sala.getId(), guest("Ana").token(), "Mesa de Ana").id();

        TableSnapshot found = service.quickMatch(guest("Beto").token());

        assertThat(found.id()).isNotEqualTo(opened);
        assertThat(service.table(opened, null).nombre()).isEqualTo("Mesa de Ana");
    }

    @Test
    void aNewTableIsOpenedInTheFirstAvailableRoom() {
        sala.setDisponible(false);
        salaRepository.save(sala);
        Sala open = salaRepository.save(new Sala("Sala 2", true));
        play(guest("Ana"), guest("Beto"));

        TableSnapshot found = service.quickMatch(guest("Caro").token());

        assertThat(found.salaId()).isEqualTo(open.getId());
        assertThat(found.nombre()).isEqualTo("Mesa 1");
    }

    @Test
    void withoutRoomsThereIsNowhereToPlay() {
        SessionUser ana = guest("Ana");
        salaRepository.deleteAll();

        assertRejected(HttpStatus.CONFLICT, "No hay salas disponibles.", () -> service.quickMatch(ana.token()));
    }

    @Test
    void peopleWhoAskAtTheSameTimeArePaired() throws Exception {
        for (int round = 0; round < 15; round++) {
            startWithOneEmptyRoom();
            assertPaired(2);
        }
        for (int round = 0; round < 5; round++) {
            startWithOneEmptyRoom();
            assertPaired(8);
        }
    }

    private void assertPaired(int people) throws Exception {
        List<SessionUser> players = IntStream.range(0, people).mapToObj(i -> guest("Jugador " + i)).toList();
        CyclicBarrier start = new CyclicBarrier(people);
        try (ExecutorService threads = Executors.newFixedThreadPool(people)) {
            List<Future<TableSnapshot>> requests = players.stream().map(player -> threads.submit(() -> {
                start.await(10, TimeUnit.SECONDS);
                return service.quickMatch(player.token());
            })).toList();
            Map<Long, List<String>> seatsByTable = new HashMap<>();
            for (Future<TableSnapshot> request : requests) {
                TableSnapshot table = request.get(20, TimeUnit.SECONDS);
                seatsByTable.computeIfAbsent(table.id(), id -> new ArrayList<>()).add(table.mySeat());
            }
            assertThat(seatsByTable).hasSize(people / 2);
            assertThat(seatsByTable.values()).allSatisfy(seats ->
                    assertThat(seats).containsExactlyInAnyOrder("A", "B"));
        }
    }
}

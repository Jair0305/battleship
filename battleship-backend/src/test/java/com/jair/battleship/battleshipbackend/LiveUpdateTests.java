package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.SessionUser;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.ShotRequest;
import com.jair.battleship.battleshipbackend.models.entities.Mesa;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.MessageHandler;
import org.springframework.messaging.SubscribableChannel;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;

import java.time.Instant;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;

class LiveUpdateTests extends GameTestSupport {

    private static final String LOBBY = "/topic/lobby";

    @Autowired
    @Qualifier("brokerChannel")
    private SubscribableChannel broker;
    private final List<String> topics = new CopyOnWriteArrayList<>();
    private Consumer<String> onMessage = topic -> { };
    private final MessageHandler listener = message -> {
        String topic = SimpMessageHeaderAccessor.getDestination(message.getHeaders());
        topics.add(topic);
        onMessage.accept(topic);
    };

    @BeforeEach
    void listen() {
        broker.subscribe(listener);
    }

    @AfterEach
    void stopListening() {
        broker.unsubscribe(listener);
    }

    @Test
    void aShotOnlyConcernsItsTable() {
        Table table = play(guest("Ana"), guest("Beto"));
        String topic = topic(table);

        assertThat(during(() -> shoot(table, "A1"))).containsExactly(topic);
        assertThat(during(() -> shoot(table, "J10"))).containsExactly(topic);

        var match = match(table);
        match.setTurnDeadlineAt(Instant.now().minusSeconds(1));
        partidaRepository.save(match);
        assertThat(during(service::processDueAutoActions)).as("automatic shot").containsExactly(topic);
    }

    @Test
    void theEndOfAMatchConcernsTheLobbyToo() {
        Table table = play(guest("Ana"), guest("Beto"));
        List<String> cells = fleet().ships().stream().flatMap(ship -> ship.cells().stream()).toList();
        for (String cell : cells.subList(0, 19)) {
            shoot(table, cell);
        }

        assertThat(during(() -> shoot(table, cells.get(19)))).contains(LOBBY, topic(table)).doesNotHaveDuplicates();
        assertThat(during(() -> service.rematch(table.mesaId(), table.alpha().token())))
                .as("one vote changes nothing for others").containsExactly(topic(table));
        assertThat(during(() -> service.rematch(table.mesaId(), table.bravo().token()))).contains(LOBBY, topic(table));
        assertThat(during(() -> service.resign(table.mesaId(), table.bravo().token()))).contains(LOBBY, topic(table));
    }

    @Test
    void theLobbyHearsAboutSeatsAndStatesButNotAboutVisitsOrSingleVotes() {
        SessionUser ana = guest("Ana");
        SessionUser beto = guest("Beto");
        SessionUser caro = guest("Caro");
        Long mesaId = service.createTable(sala.getId(), ana.token(), "Mesa de Ana").id();
        String topic = "/topic/mesas/" + mesaId;

        assertThat(during(() -> service.joinTable(mesaId, caro.token()))).containsExactly(topic);
        assertThat(during(() -> service.sit(mesaId, "A", ana.token()))).contains(LOBBY, topic);
        assertThat(during(() -> service.sit(mesaId, "B", beto.token()))).contains(LOBBY, topic);
        assertThat(during(() -> service.ready(mesaId, ana.token()))).containsExactly(topic);
        assertThat(during(() -> service.ready(mesaId, beto.token()))).contains(LOBBY, topic);
        assertThat(during(() -> service.placeShips(mesaId, ana.token(), fleet()))).containsExactly(topic);
        assertThat(during(() -> service.placeShips(mesaId, beto.token(), fleet()))).contains(LOBBY, topic);
        assertThat(during(() -> service.leaveTable(mesaId, caro.token()))).containsExactly(topic);
        assertThat(during(() -> service.leaveTable(mesaId, ana.token()))).contains(LOBBY, topic).doesNotHaveDuplicates();
        assertThat(during(() -> service.createTable(sala.getId(), caro.token(), "Otra"))).contains(LOBBY);
        assertThat(during(() -> service.lobby(null))).as("reading must not make everybody read again").isEmpty();
    }

    @Test
    void clientsAreToldOnceTheChangeCanBeRead() {
        SessionUser ana = guest("Ana");
        Long mesaId = service.createTable(sala.getId(), ana.token(), "Mesa de Ana").id();
        List<Boolean> seatTakenWhenTold = new CopyOnWriteArrayList<>();
        // Another connection, like the request a client makes as soon as it gets the message.
        onMessage = topic -> seatTakenWhenTold.add(CompletableFuture.supplyAsync(() -> mesaRepository.findById(mesaId)
                .map(Mesa::getSeatA).isPresent()).join());

        service.sit(mesaId, "A", ana.token());

        assertThat(seatTakenWhenTold).isNotEmpty().containsOnly(true);
    }

    @Test
    void aRejectedActionIsNotAnnounced() {
        Table table = seat(guest("Ana"), guest("Beto"));
        SessionUser caro = guest("Caro");

        assertThat(during(() -> assertRejected(HttpStatus.CONFLICT, "El asiento A está ocupado.",
                () -> service.sit(table.mesaId(), "A", caro.token())))).isEmpty();
    }

    private void shoot(Table table, String cell) {
        service.shoot(table.mesaId(), table.alpha().token(), new ShotRequest(cell));
    }

    private static String topic(Table table) {
        return "/topic/mesas/" + table.mesaId();
    }

    private List<String> during(Runnable action) {
        topics.clear();
        action.run();
        return List.copyOf(topics);
    }
}

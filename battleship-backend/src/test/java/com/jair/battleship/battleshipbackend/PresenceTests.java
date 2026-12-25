package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.PublicPlayer;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.SessionUser;
import com.jair.battleship.battleshipbackend.models.entities.SesionJugador;
import com.jair.battleship.battleshipbackend.models.entities.Usuario;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

class PresenceTests extends GameTestSupport {

    @Test
    void onlyPeopleSeenInTheLastTwoMinutesAreOnline() {
        guest("Ana");
        lastSeen(guest("Beto"), Duration.ofSeconds(115));
        lastSeen(guest("Caro"), Duration.ofSeconds(125));

        assertThat(service.lobby(null).onlinePlayers()).extracting(PublicPlayer::displayName)
                .containsExactly("Ana", "Beto");
    }

    @Test
    void anAccountWithSeveralTabsIsListedOnce() {
        SessionUser phone = account("jair");
        Usuario usuario = usuarioRepository.findByUsername("jair").orElseThrow();
        SessionUser laptop = service.createSessionForUser(usuario);
        lastSeen(phone, Duration.ofSeconds(5));
        lastSeen(laptop, Duration.ofSeconds(40));
        lastSeen(guest("Ana"), Duration.ofSeconds(20));

        assertThat(service.lobby(null).onlinePlayers()).extracting(PublicPlayer::id, PublicPlayer::displayName)
                .containsExactly(
                        tuple(phone.id(), "jair"),
                        tuple(sessionNamed("Ana").getId(), "Ana"));
    }

    @Test
    void theOnlineListShowsTheFiftyMostRecentPeople() {
        // Ten tabs of one account must not use up ten of the fifty places.
        Usuario usuario = usuarioRepository.findById(account("jair").usuarioId()).orElseThrow();
        List<SesionJugador> sessions = new ArrayList<>();
        for (int i = 0; i < 9; i++) {
            sessions.add(session("jair", usuario, i));
        }
        for (int i = 0; i < 60; i++) {
            sessions.add(session("Invitado " + i, null, 10 + i));
        }
        sesionRepository.saveAll(sessions);

        List<PublicPlayer> online = service.lobby(null).onlinePlayers();

        assertThat(online).hasSize(50);
        assertThat(online).extracting(PublicPlayer::displayName)
                .startsWith("jair", "Invitado 0", "Invitado 1")
                .endsWith("Invitado 48")
                .doesNotHaveDuplicates();
    }

    @Test
    void aHeartbeatBringsAWaitingPlayerBackOnline() {
        SessionUser ana = guest("Ana");
        lastSeen(ana, Duration.ofMinutes(5));
        assertThat(service.lobby(null).onlinePlayers()).isEmpty();

        service.heartbeat(ana.token());

        assertThat(service.lobby(null).onlinePlayers()).extracting(PublicPlayer::displayName).containsExactly("Ana");
    }

    @Test
    void activityIsWrittenAtMostEveryFifteenSeconds() {
        SessionUser ana = guest("Ana");
        lastSeen(ana, Duration.ofSeconds(10));
        Instant before = sessionNamed("Ana").getLastSeenAt();
        service.currentSession(ana.token());
        assertThat(sessionNamed("Ana").getLastSeenAt()).isEqualTo(before);

        lastSeen(ana, Duration.ofSeconds(16));
        service.currentSession(ana.token());
        assertThat(sessionNamed("Ana").getLastSeenAt()).isAfter(before);
    }

    @Test
    void spectatorsAreThePeoplePresentWithoutASeat() {
        Table table = seat(guest("Ana"), guest("Beto"));
        SessionUser caro = guest("Caro");
        SessionUser dani = guest("Dani");
        service.joinTable(table.mesaId(), caro.token());
        assertThat(service.joinTable(table.mesaId(), dani.token()).spectators()).isEqualTo(2);

        lastSeen(dani, Duration.ofMinutes(3));
        assertThat(spectators(table)).as("Dani closed the tab").isEqualTo(1);

        Long otherTable = service.createTable(sala.getId(), caro.token(), "Otra").id();
        service.sit(otherTable, "A", caro.token());
        assertThat(spectators(table)).as("Caro now sits somewhere else").isZero();
        assertThat(service.lobby(null).salas().get(0).spectators()).isZero();
    }

    private int spectators(Table table) {
        return service.table(table.mesaId(), table.alpha().token()).spectators();
    }

    private SesionJugador sessionNamed(String name) {
        return sesionRepository.findAll().stream()
                .filter(session -> session.getDisplayName().equals(name))
                .findFirst().orElseThrow();
    }

    private static SesionJugador session(String name, Usuario usuario, int secondsAgo) {
        SesionJugador session = new SesionJugador();
        session.setToken(UUID.randomUUID().toString());
        session.setDisplayName(name);
        session.setGuest(usuario == null);
        session.setUsuario(usuario);
        session.setLastSeenAt(Instant.now().minusSeconds(secondsAgo));
        return session;
    }
}

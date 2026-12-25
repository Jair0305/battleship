package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.SessionUser;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.ShipPlacement;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.ShipPlacementRequest;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.TableSnapshot;
import com.jair.battleship.battleshipbackend.models.entities.Partida;
import com.jair.battleship.battleshipbackend.models.entities.Sala;
import com.jair.battleship.battleshipbackend.models.entities.SesionJugador;
import com.jair.battleship.battleshipbackend.models.entities.Usuario;
import com.jair.battleship.battleshipbackend.repositories.DisparoRepository;
import com.jair.battleship.battleshipbackend.repositories.JugadorRepository;
import com.jair.battleship.battleshipbackend.repositories.MesaRepository;
import com.jair.battleship.battleshipbackend.repositories.ParticipacionRepository;
import com.jair.battleship.battleshipbackend.repositories.PartidaRepository;
import com.jair.battleship.battleshipbackend.repositories.PuntuacionRepository;
import com.jair.battleship.battleshipbackend.repositories.SalaRepository;
import com.jair.battleship.battleshipbackend.repositories.SesionJugadorRepository;
import com.jair.battleship.battleshipbackend.repositories.TableroRepository;
import com.jair.battleship.battleshipbackend.repositories.UsuarioRepository;
import com.jair.battleship.battleshipbackend.services.MultiplayerService;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.ScheduledAnnotationBeanPostProcessor;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;

/** Real service and database, with the background timers stopped so each test decides when time passes. */
@SpringBootTest
@ActiveProfiles("test")
abstract class GameTestSupport {

    @Autowired
    protected MultiplayerService service;
    @Autowired
    protected SalaRepository salaRepository;
    @Autowired
    protected SesionJugadorRepository sesionRepository;
    @Autowired
    protected UsuarioRepository usuarioRepository;
    @Autowired
    protected JugadorRepository jugadorRepository;
    @Autowired
    protected MesaRepository mesaRepository;
    @Autowired
    protected PartidaRepository partidaRepository;
    @Autowired
    protected ParticipacionRepository participacionRepository;
    @Autowired
    protected TableroRepository tableroRepository;
    @Autowired
    protected DisparoRepository disparoRepository;
    @Autowired
    protected PuntuacionRepository puntuacionRepository;

    protected Sala sala;

    @BeforeAll
    static void stopBackgroundTimers(@Autowired ScheduledAnnotationBeanPostProcessor scheduler) {
        scheduler.getScheduledTasks().forEach(task -> task.cancel(false));
    }

    @BeforeEach
    void startWithOneEmptyRoom() {
        puntuacionRepository.deleteAll();
        disparoRepository.deleteAll();
        tableroRepository.deleteAll();
        participacionRepository.deleteAll();
        partidaRepository.deleteAll();
        mesaRepository.deleteAll();
        jugadorRepository.deleteAll();
        sesionRepository.deleteAll();
        usuarioRepository.deleteAll();
        salaRepository.deleteAll();
        sala = salaRepository.save(new Sala("Sala 1", true));
    }

    protected SessionUser guest(String name) {
        return service.createGuest(name);
    }

    protected SessionUser account(String username) {
        Usuario usuario = new Usuario();
        usuario.setUsername(username);
        usuario.setPasswordHash("test");
        return service.createSessionForUser(usuarioRepository.save(usuario));
    }

    /** Both players seated and nothing started. */
    protected Table seat(SessionUser alpha, SessionUser bravo) {
        Long mesaId = service.createTable(sala.getId(), alpha.token(), "Mesa de prueba").id();
        service.sit(mesaId, "A", alpha.token());
        TableSnapshot table = service.sit(mesaId, "B", bravo.token());
        return new Table(mesaId, alpha, bravo, table.seatA().jugadorId(), table.seatB().jugadorId());
    }

    /** Both fleets placed; the first turn belongs to alpha. */
    protected Table play(SessionUser alpha, SessionUser bravo) {
        Table table = seat(alpha, bravo);
        service.ready(table.mesaId(), alpha.token());
        service.ready(table.mesaId(), bravo.token());
        service.placeShips(table.mesaId(), alpha.token(), fleet());
        service.placeShips(table.mesaId(), bravo.token(), fleet());
        Partida partida = match(table);
        partida.setTurnoActualJugadorId(table.alphaJugadorId());
        partidaRepository.save(partida);
        return table;
    }

    protected Partida match(Table table) {
        return partidaRepository.findAll().stream()
                .filter(partida -> partida.getMesa().getId().equals(table.mesaId()))
                .reduce((first, second) -> second)
                .orElseThrow();
    }

    /** Pretends this player's last request was that long ago. */
    protected void lastSeen(SessionUser player, Duration ago) {
        SesionJugador session = sesionRepository.findById(player.id()).orElseThrow();
        session.setLastSeenAt(Instant.now().minus(ago));
        sesionRepository.save(session);
    }

    protected static void assertRejected(HttpStatus status, String message, Runnable action) {
        ResponseStatusException error = catchThrowableOfType(ResponseStatusException.class, action::run);
        assertThat(error).as("expected %s: %s", status, message).isNotNull();
        assertThat(error.getStatusCode()).isEqualTo(status);
        assertThat(error.getReason()).isEqualTo(message);
    }

    /** Ten ships on rows A, C, E and G; rows B, D, F, H, I and J are water. */
    protected static ShipPlacementRequest fleet() {
        return new ShipPlacementRequest(List.of(
                ship("battleship_1", "A1", "A2", "A3", "A4"),
                ship("cruiser_1", "C1", "C2", "C3"),
                ship("cruiser_2", "C6", "C7", "C8"),
                ship("destroyer_1", "E1", "E2"),
                ship("destroyer_2", "E5", "E6"),
                ship("destroyer_3", "E9", "E10"),
                ship("boat_1", "G1"),
                ship("boat_2", "G3"),
                ship("boat_3", "G5"),
                ship("boat_4", "G7")));
    }

    protected static ShipPlacement ship(String key, String... cells) {
        return new ShipPlacement(key, key, cells.length, "H", List.of(cells));
    }

    protected record Table(Long mesaId, SessionUser alpha, SessionUser bravo, Long alphaJugadorId, Long bravoJugadorId) {
    }
}

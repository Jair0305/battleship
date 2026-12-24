package com.jair.battleship.battleshipbackend.services;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.*;
import com.jair.battleship.battleshipbackend.models.entities.*;
import com.jair.battleship.battleshipbackend.models.enums.EstadoPartida;
import com.jair.battleship.battleshipbackend.models.enums.ResultadoParticipacion;
import com.jair.battleship.battleshipbackend.repositories.*;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.data.domain.Limit;
import org.springframework.data.domain.Sort;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Consumer;
import java.util.function.Supplier;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Slf4j
@Service
public class MultiplayerService {

    public static final int BOARD_SIZE = 10;
    private static final Pattern CELL = Pattern.compile("[A-J]([1-9]|10)");
    private static final int RATING_FLOOR = 100;
    private static final int PROVISIONAL_GAMES = 10;
    private static final int K_PROVISIONAL = 40;
    private static final int K_ESTABLISHED = 24;
    private static final int K_HIGH_RATED = 20;
    private static final int HIGH_RATING_THRESHOLD = 1800;
    private static final int MAX_RATING_DELTA = 36;
    private static final String RULESET = "SEA_BATTLE_2_CLASSIC";
    private static final Duration READY_LIMIT = Duration.ofSeconds(15);
    private static final Duration PLACEMENT_LIMIT = Duration.ofSeconds(60);
    private static final Duration TURN_LIMIT = Duration.ofSeconds(30);
    private static final int MISSED_TURNS_TO_LOSE = 3;
    /** Open tabs send a heartbeat every 45 s, so somebody silent for this long is gone. */
    private static final Duration PRESENCE = Duration.ofMinutes(2);
    private static final Duration PRESENCE_PRECISION = Duration.ofSeconds(15);
    private static final int MAX_ONLINE_LISTED = 50;
    private static final int MAX_CHAT_LENGTH = 500;
    private static final List<FleetShipSpec> FLEET = List.of(
            new FleetShipSpec("battleship_1", "Acorazado", 4),
            new FleetShipSpec("cruiser_1", "Crucero 1", 3),
            new FleetShipSpec("cruiser_2", "Crucero 2", 3),
            new FleetShipSpec("destroyer_1", "Destructor 1", 2),
            new FleetShipSpec("destroyer_2", "Destructor 2", 2),
            new FleetShipSpec("destroyer_3", "Destructor 3", 2),
            new FleetShipSpec("boat_1", "Lancha 1", 1),
            new FleetShipSpec("boat_2", "Lancha 2", 1),
            new FleetShipSpec("boat_3", "Lancha 3", 1),
            new FleetShipSpec("boat_4", "Lancha 4", 1));
    private static final Map<String, FleetShipSpec> FLEET_BY_KEY = FLEET.stream()
            .collect(Collectors.toMap(FleetShipSpec::key, spec -> spec, (a, b) -> a, LinkedHashMap::new));
    private static final int FLEET_CELLS = FLEET.stream().mapToInt(FleetShipSpec::size).sum();
    private static final List<EstadoPartida> ACTIVE_STATES = List.of(
            EstadoPartida.PLACING_SHIPS,
            EstadoPartida.READY_TO_START,
            EstadoPartida.IN_PROGRESS);
    private static final List<EstadoPartida> FINISHED_STATES = List.of(
            EstadoPartida.FINISHED,
            EstadoPartida.ABANDONED);

    @Autowired
    private SesionJugadorRepository sesionRepository;
    @Autowired
    private UsuarioRepository usuarioRepository;
    @Autowired
    private SalaRepository salaRepository;
    @Autowired
    private MesaRepository mesaRepository;
    @Autowired
    private JugadorRepository jugadorRepository;
    @Autowired
    private PartidaRepository partidaRepository;
    @Autowired
    private ParticipacionRepository participacionRepository;
    @Autowired
    private TableroRepository tableroRepository;
    @Autowired
    private DisparoRepository disparoRepository;
    @Autowired
    private PuntuacionRepository puntuacionRepository;
    @Autowired
    private LiveUpdates live;
    @Autowired
    private RecentTableChat recentChat;
    @Autowired
    private RateLimits limits;
    @Autowired
    private TransactionTemplate transactions;

    private final ReentrantLock seatingLock = new ReentrantLock(true);

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void cancelLegacyActiveMatches() {
        Instant now = Instant.now();
        for (Partida partida : partidaRepository.findByEstadoIn(ACTIVE_STATES)) {
            if (RULESET.equals(partida.getRuleset())) {
                continue;
            }
            partida.setEstado(EstadoPartida.CANCELLED);
            partida.setFin(now);
            partida.setTurnDeadlineAt(null);
            partida.setPlacementDeadlineAt(null);
            partidaRepository.save(partida);
            Mesa mesa = partida.getMesa();
            if (mesa != null) {
                mesa.setSeatA(null);
                mesa.setSeatB(null);
                mesa.setReadyA(false);
                mesa.setReadyB(false);
                mesa.setRematchA(false);
                mesa.setRematchB(false);
                mesa.setReadyDeadlineAt(null);
                mesa.setEstado(EstadoPartida.WAITING_FOR_PLAYERS);
                mesaRepository.save(mesa);
                broadcastRoomAndTable(mesa);
            }
        }
    }

    @Scheduled(fixedDelay = 1000)
    public void processDueAutoActions() {
        forEachTable(mesaRepository.findIdsToSettle(ACTIVE_STATES, Instant.now()), this::settle);
    }

    /**
     * Frees the seats of players who went away. A running match is left alone: its countdowns end it.
     * The first round waits because nobody could show up while the server was down.
     */
    @Scheduled(fixedDelay = 10_000, initialDelay = 120_000)
    public void releaseAbsentPlayers() {
        Instant since = presentSince();
        forEachTable(mesaRepository.findIdsWithAbsentPlayers(since), mesa -> {
            List<Jugador> absent = seatedPlayers(mesa).stream()
                    .filter(jugador -> !sesionRepository.existsByTokenAndLastSeenAtGreaterThanEqual(
                            jugador.getSessionToken(), since))
                    .toList();
            if (absent.isEmpty() || activeMatch(mesa).isPresent()) {
                return;
            }
            absent.forEach(jugador -> vacateSeat(mesa, jugador));
            syncMesaState(mesa);
            mesaRepository.save(mesa);
            broadcastRoomAndTable(mesa);
        });
    }

    /** One transaction per table: one that fails does not hold back the others. */
    private void forEachTable(List<Long> mesaIds, Consumer<Mesa> action) {
        for (Long mesaId : mesaIds) {
            try {
                transactions.executeWithoutResult(status ->
                        mesaRepository.findByIdForUpdate(mesaId).ifPresent(action));
            } catch (RuntimeException e) {
                log.error("Could not update table {}", mesaId, e);
            }
        }
    }

    /**
     * Runs changes that take seats one at a time. The lock is held until the transaction has been committed, so the
     * next one sees the result; it must never be requested from inside a transaction.
     */
    private <T> T seating(Supplier<T> change) {
        seatingLock.lock();
        try {
            return transactions.execute(status -> change.get());
        } finally {
            seatingLock.unlock();
        }
    }

    @Transactional
    public SessionUser createGuest(String requestedName) {
        String name = DisplayNames.clean(requestedName);
        if (name.isEmpty()) {
            name = "Invitado " + (1000 + new Random().nextInt(9000));
        }
        SesionJugador session = new SesionJugador();
        session.setToken(UUID.randomUUID().toString().replace("-", "") + UUID.randomUUID().toString().substring(0, 8));
        session.setDisplayName(name);
        session.setGuest(true);
        session = sesionRepository.save(session);
        broadcastLobby();
        return toSessionUser(session);
    }

    @Transactional
    public SessionUser createSessionForUser(Usuario usuario) {
        SesionJugador session = new SesionJugador();
        session.setToken(UUID.randomUUID().toString().replace("-", "") + UUID.randomUUID().toString().substring(0, 8));
        session.setDisplayName(usuario.getUsername());
        session.setGuest(false);
        session.setUsuario(usuario);
        session = sesionRepository.save(session);
        broadcastLobby();
        return toSessionUser(session);
    }

    @Transactional
    public SessionUser currentSession(String token) {
        return toSessionUser(requireSession(token));
    }

    @Transactional
    public void heartbeat(String token) {
        requireSession(token);
    }

    /** Never fails: whoever signs out with a token that is no longer valid already has what they want. */
    public void logout(String token) {
        if (token == null || token.isBlank()) {
            return;
        }
        seating(() -> {
            sesionRepository.findByToken(token).ifPresent(session -> {
                // Before any table is locked, like every other request of this player.
                sesionRepository.delete(session);
                sesionRepository.flush();
                mesaRepository.findIdsByVisitor(token, session.getId())
                        .forEach(mesaId -> leave(lockMesa(mesaId), session));
                broadcastLobby();
            });
            return null;
        });
    }

    public LobbySnapshot lobby(String token) {
        List<RoomSnapshot> rooms = rooms(salaRepository.findAll(Sort.by("id")), token, false);
        List<PublicPlayer> online = sesionRepository.findOnline(presentSince(), Limit.of(MAX_ONLINE_LISTED)).stream()
                .map(this::toPublicPlayer)
                .toList();
        return new LobbySnapshot(rooms, online);
    }

    public RoomSnapshot room(Long salaId, String token) {
        Sala sala = salaRepository.findById(salaId).orElseThrow(() -> notFound("Esa sala no existe."));
        return rooms(List.of(sala), token, true).get(0);
    }

    /** A room must list a clean empty table. If one does not, that is fixed and the rooms are read again. */
    private List<RoomSnapshot> rooms(List<Sala> salas, String token, boolean withOwnBoards) {
        Supplier<List<RoomSnapshot>> read = () -> transactions.execute(status -> {
            SesionJugador viewer = viewer(token);
            return salas.stream().map(sala -> roomSnapshot(sala, viewer, withOwnBoards)).toList();
        });
        List<RoomSnapshot> rooms = read.get();
        Set<Long> pending = rooms.stream().filter(this::needsEmptyTable).map(RoomSnapshot::id).collect(Collectors.toSet());
        if (pending.isEmpty()) {
            return rooms;
        }
        salas.stream().filter(sala -> pending.contains(sala.getId()))
                .forEach(sala -> seating(() -> emptyTable(List.of(sala), sala, null, null)));
        return read.get();
    }

    /** There is no empty table, or nobody is in it and it still goes by the name its last players gave it. */
    private boolean needsEmptyTable(RoomSnapshot room) {
        Map<Boolean, List<TableSnapshot>> tables = room.mesas().stream().collect(Collectors.partitioningBy(
                table -> !table.seatA().occupied() && !table.seatB().occupied() && table.partidaId() == null));
        return tables.get(true).stream().findFirst()
                .map(empty -> empty.spectators() == 0
                        && !empty.nombre().equals(firstFreeName(tables.get(false).stream().map(TableSnapshot::nombre))))
                .orElse(true);
    }

    /** Checked before queueing for the seating lock, so whoever insists does not hold up everybody else. */
    private void limitNewTables(String token) {
        limits.openTable(transactions.execute(status -> requireSession(token)).getId());
    }

    public TableSnapshot createTable(Long salaId, String token, String requestedName) {
        limitNewTables(token);
        return seating(() -> {
            SesionJugador session = requireSession(token);
            Sala sala = salaRepository.findById(salaId).orElseThrow(() -> notFound("Esa sala no existe."));
            String name = DisplayNames.clean(requestedName);
            Mesa mesa = emptyTable(List.of(sala), sala, session, name.isEmpty() ? null : name);
            mesa.getSpectatorSessionIds().add(session.getId());
            broadcastRoomAndTable(mesa);
            return tableSnapshot(mesa, session);
        });
    }

    @Transactional
    public TableSnapshot table(Long mesaId, String token) {
        SesionJugador viewer = viewer(token);
        Mesa mesa = lockMesa(mesaId);
        syncMesaState(mesa);
        mesa = mesaRepository.save(mesa);
        return tableSnapshot(mesa, viewer);
    }

    @Transactional
    public TableSnapshot joinTable(Long mesaId, String token) {
        SesionJugador session = requireSession(token);
        Mesa mesa = lockMesa(mesaId);
        mesa.getSpectatorSessionIds().add(session.getId());
        syncMesaState(mesa);
        mesa = mesaRepository.save(mesa);
        broadcastTable(mesa);
        return tableSnapshot(mesa, session);
    }

    @Transactional
    public TableSnapshot leaveTable(Long mesaId, String token) {
        SesionJugador session = requireSession(token);
        Mesa mesa = lockMesa(mesaId);
        leave(mesa, session);
        return tableSnapshot(mesa, session);
    }

    private void leave(Mesa mesa, SesionJugador session) {
        if (seatOf(mesa, session) != null) {
            vacateSeat(mesa, seatedJugador(mesa, session));
            broadcastRoomAndTable(mesa);
        }
        mesa.getSpectatorSessionIds().remove(session.getId());
        syncMesaState(mesa);
        mesaRepository.save(mesa);
        broadcastTable(mesa);
    }

    public TableSnapshot sit(Long mesaId, String seat, String token) {
        return seating(() -> {
            SesionJugador session = requireSession(token);
            String normalized = normalizeSeat(seat);
            Mesa mesa = lockMesa(mesaId);
            if (seatOf(mesa, session) != null) {
                throw conflict("Ya estás sentado en esta mesa.");
            }
            if (activeMatch(mesa).isPresent()) {
                throw conflict("No puedes sentarte mientras hay una partida en curso.");
            }
            if (("A".equals(normalized) ? mesa.getSeatA() : mesa.getSeatB()) != null) {
                throw conflict("El asiento " + normalized + " está ocupado.");
            }
            leaveOtherSeats(session, mesaId);
            takeSeat(mesa, session, normalized);
            return tableSnapshot(mesa, session);
        });
    }

    /**
     * Seats the caller wherever a match can start soonest: the seat they already have, opposite somebody who waits,
     * or an empty table. The seat of a finished match does not count: whoever asks from there wants another rival.
     * Seating goes one at a time, so two people who ask at once end up facing each other.
     */
    public TableSnapshot quickMatch(String token) {
        limitNewTables(token);
        return seating(() -> {
            SesionJugador session = requireSession(token);
            Mesa mesa = ownTable(session).orElse(null);
            if (mesa == null) {
                leaveOtherSeats(session, null);
                mesa = waitingTable(session).orElseGet(() -> emptyTable(session));
                takeSeat(mesa, session, mesa.getSeatA() == null ? "A" : "B");
            }
            return tableSnapshot(mesa, session);
        });
    }

    private Optional<Mesa> ownTable(SesionJugador session) {
        List<Mesa> own = mesaRepository.findIdsBySeatedToken(session.getToken()).stream()
                .map(this::lockMesa)
                .filter(mesa -> seatOf(mesa, session) != null && !FINISHED_STATES.contains(mesa.getEstado()))
                .toList();
        return own.stream().filter(mesa -> activeMatch(mesa).isPresent()).findFirst()
                .or(() -> own.stream().findFirst());
    }

    private Optional<Mesa> waitingTable(SesionJugador session) {
        for (Long mesaId : mesaRepository.findIdsWaitingForRival(ACTIVE_STATES, FINISHED_STATES, presentSince())) {
            Mesa mesa = lockMesa(mesaId);
            List<Jugador> waiting = seatedPlayers(mesa);
            if (waiting.size() == 1 && !sameAccount(waiting.get(0).getUsuario(), session.getUsuario())) {
                return Optional.of(mesa);
            }
        }
        return Optional.empty();
    }

    private boolean sameAccount(Usuario one, Usuario other) {
        return one != null && other != null && Objects.equals(one.getId(), other.getId());
    }

    private Mesa emptyTable(SesionJugador session) {
        List<Sala> salas = salaRepository.findAll(Sort.by("id"));
        Sala forNewTable = salas.stream().filter(Sala::isDisponible).findFirst()
                .or(() -> salas.stream().findFirst())
                .orElseThrow(() -> conflict("No hay salas disponibles."));
        return emptyTable(salas, forNewTable, session, null);
    }

    /** A table nobody else is looking at, as good as new, or a new one if there is none. */
    private Mesa emptyTable(List<Sala> salas, Sala forNewTable, SesionJugador session, String name) {
        Long me = session == null ? null : session.getId();
        for (Long mesaId : mesaRepository.findEmptyIds(salas, ACTIVE_STATES)) {
            if (watching(List.of(mesaId)).stream().allMatch(viewer -> viewer.getSessionId().equals(me))) {
                return startOver(lockMesa(mesaId), name);
            }
        }
        Mesa mesa = new Mesa();
        mesa.setSala(forNewTable);
        return startOver(mesa, name);
    }

    private Mesa startOver(Mesa mesa, String name) {
        mesa.setNombre(name == null ? freeTableName(mesa) : name);
        mesa.getSpectatorSessionIds().clear();
        clearVotes(mesa);
        mesa.setEstado(EstadoPartida.WAITING_FOR_PLAYERS);
        return mesaRepository.save(mesa);
    }

    private String freeTableName(Mesa mesa) {
        return firstFreeName(mesaRepository.findListed(mesa.getSala(), ACTIVE_STATES).stream()
                .filter(listed -> !listed.getId().equals(mesa.getId()))
                .map(Mesa::getNombre));
    }

    /** "Mesa N" with the first number nobody uses. */
    private String firstFreeName(Stream<String> names) {
        Set<String> used = names.map(name -> name.toLowerCase(Locale.ROOT)).collect(Collectors.toSet());
        int number = 1;
        while (used.contains("mesa " + number)) {
            number++;
        }
        return "Mesa " + number;
    }

    private void takeSeat(Mesa mesa, SesionJugador session, String seat) {
        Jugador jugador = getOrCreateJugador(session, mesa.getSala());
        if ("A".equals(seat)) {
            mesa.setSeatA(jugador);
        } else {
            mesa.setSeatB(jugador);
        }
        clearVotes(mesa);
        mesa.getSpectatorSessionIds().add(session.getId());
        syncMesaState(mesa);
        mesaRepository.save(mesa);
        broadcastRoomAndTable(mesa);
    }

    private void leaveOtherSeats(SesionJugador session, Long mesaId) {
        for (Long otherId : mesaRepository.findIdsBySeatedToken(session.getToken())) {
            if (otherId.equals(mesaId)) {
                continue;
            }
            Mesa other = lockMesa(otherId);
            if (seatOf(other, session) == null) {
                continue;
            }
            if (activeMatch(other).isPresent()) {
                throw conflict("Ya tienes una partida en curso en " + other.getNombre() + ".");
            }
            vacateSeat(other, seatedJugador(other, session));
            syncMesaState(other);
            mesaRepository.save(other);
            broadcastRoomAndTable(other);
        }
    }

    @Transactional
    public TableSnapshot stand(Long mesaId, String token) {
        SesionJugador session = requireSession(token);
        Mesa mesa = lockMesa(mesaId);
        if (seatOf(mesa, session) == null) {
            throw forbidden("No tienes un asiento en esta mesa.");
        }
        vacateSeat(mesa, seatedJugador(mesa, session));
        syncMesaState(mesa);
        mesa = mesaRepository.save(mesa);
        broadcastRoomAndTable(mesa);
        return tableSnapshot(mesa, session);
    }

    @Transactional
    public TableSnapshot ready(Long mesaId, String token) {
        SesionJugador session = requireSession(token);
        Mesa mesa = lockMesa(mesaId);
        if (mesa.getSeatA() == null || mesa.getSeatB() == null) {
            throw conflict("Se necesitan dos jugadores sentados.");
        }
        if (activeMatch(mesa).isPresent()) {
            throw conflict("La partida ya empezó.");
        }
        String seat = seatOf(mesa, session);
        if (seat == null) {
            throw forbidden("Siéntate en la mesa para jugar.");
        }
        if (shownPartida(mesa).isPresent()) {
            // Both are still marked ready from the match that just ended, so one of them alone could start another.
            voteForRematch(mesa, seat);
        } else {
            markReady(mesa, seat);
        }
        mesa = mesaRepository.save(mesa);
        broadcastTable(mesa);
        return tableSnapshot(mesa, session);
    }

    private void markReady(Mesa mesa, String seat) {
        if ("A".equals(seat)) {
            mesa.setReadyA(true);
        } else {
            mesa.setReadyB(true);
        }
        if (mesa.isReadyA() && mesa.isReadyB()) {
            createMatchForMesa(mesa);
            return;
        }
        if (mesa.getReadyDeadlineAt() == null) {
            mesa.setReadyDeadlineAt(Instant.now().plus(READY_LIMIT));
        }
        syncMesaState(mesa);
    }

    @Transactional
    public TableSnapshot placeShips(Long mesaId, String token, ShipPlacementRequest request) {
        SesionJugador session = requireSession(token);
        Mesa mesa = lockMesa(mesaId);
        Partida partida = shownPartida(mesa).orElseThrow(() -> conflict("No hay una partida en preparación."));
        if (partida.getEstado() != EstadoPartida.PLACING_SHIPS && partida.getEstado() != EstadoPartida.READY_TO_START) {
            throw conflict("Ya no puedes colocar barcos.");
        }
        Jugador jugador = seatedJugador(mesa, session);
        if (boardPlaced(partida, jugador)) {
            throw conflict("Tu flota ya está colocada.");
        }
        BoardBuild board = validateFleet(request);
        Tablero tablero = tableroRepository.findByJugadorIdAndPartidaId(jugador.getId(), partida.getId())
                .orElseGet(() -> {
                    Tablero t = new Tablero();
                    t.setPartida(partida);
                    t.setJugador(jugador);
                    return t;
                });
        tablero.setPosicionesBarcos(board.positions());
        tablero.setBarcosPorCelda(board.shipsByCell());
        tablero.setPosicionesAtacadas(new HashMap<>());
        tableroRepository.save(tablero);

        boolean bothPlaced = boardPlaced(partida, mesa.getSeatA()) && boardPlaced(partida, mesa.getSeatB());
        if (bothPlaced) {
            startInProgress(partida, mesa);
        } else {
            partida.setEstado(EstadoPartida.PLACING_SHIPS);
        }
        partidaRepository.save(partida);
        mesa.setEstado(partida.getEstado());
        mesa = mesaRepository.save(mesa);
        broadcastTable(mesa);
        return tableSnapshot(mesa, session);
    }

    @Transactional
    public ShotResult shoot(Long mesaId, String token, ShotRequest request) {
        SesionJugador session = requireSession(token);
        Mesa mesa = lockMesa(mesaId);
        Partida partida = shownPartida(mesa).orElseThrow(() -> conflict("No hay una partida en curso."));
        if (partida.getEstado() != EstadoPartida.IN_PROGRESS) {
            throw conflict("La partida no está en curso.");
        }
        Jugador atacante = seatedJugador(mesa, session);
        if (!Objects.equals(partida.getTurnoActualJugadorId(), atacante.getId())) {
            throw conflict("No es tu turno.");
        }
        String position = normalizePosition(request == null ? null : request.position());
        return applyShot(mesa, partida, atacante, position, false, "MANUAL");
    }

    private ShotResult applyShot(Mesa mesa, Partida partida, Jugador atacante, String position, boolean automatic,
            String reason) {
        Jugador defensor = opponent(mesa, atacante);
        Tablero tableroDefensor = tableroRepository.findByJugadorIdAndPartidaId(defensor.getId(), partida.getId())
                .orElseThrow(() -> conflict("Tu rival aún no coloca su flota."));
        if (tableroDefensor.getPosicionesAtacadas().containsKey(position)) {
            throw conflict("Esa coordenada ya fue atacada.");
        }

        boolean hit = Boolean.TRUE.equals(tableroDefensor.getPosicionesBarcos().get(position));
        tableroDefensor.getPosicionesAtacadas().put(position, hit);
        String result = hit ? "HIT" : "MISS";
        String sunkShip = null;
        if (hit) {
            sunkShip = sunkShipAt(tableroDefensor, position);
            if (sunkShip != null) {
                result = "SUNK";
                discardSunkShipPerimeter(tableroDefensor, sunkShip);
            }
        }
        boolean win = allShipsHit(tableroDefensor);
        if (win) {
            result = "WIN";
        }
        tableroRepository.save(tableroDefensor);

        Disparo disparo = new Disparo();
        disparo.setPartida(partida);
        disparo.setAtacante(atacante);
        disparo.setDefensor(defensor);
        disparo.setPosicion(position);
        disparo.setAcierto(hit);
        disparo.setResultado(result);
        disparo.setBarcoHundido(sunkShip);
        disparo.setAutomatic(automatic);
        disparo.setReason(reason);
        disparo.setTimestamp(Instant.now());
        disparoRepository.save(disparo);

        Long winnerId = null;
        if (win) {
            finishMatch(partida, atacante, defensor, false);
            mesa.setEstado(EstadoPartida.FINISHED);
            broadcastRoomAndTable(mesa);
            winnerId = atacante.getId();
        } else {
            partida.setTurnoActualJugadorId(hit ? atacante.getId() : defensor.getId());
            partida.setTurnDeadlineAt(Instant.now().plus(TURN_LIMIT));
            partidaRepository.save(partida);
        }
        if (automatic) {
            partida.setLastAutoActionAt(Instant.now());
            partidaRepository.save(partida);
        }
        mesaRepository.save(mesa);
        broadcastTable(mesa);
        return new ShotResult(mesa.getId(), partida.getId(), atacante.getId(), defensor.getId(), position, result, hit,
                sunkShip, automatic, reason, winnerId, partida.getTurnoActualJugadorId());
    }

    private void settle(Mesa mesa) {
        resolveReadyTimeout(mesa);
        resolveDueTimeouts(mesa);
    }

    private boolean resolveReadyTimeout(Mesa mesa) {
        if (mesa.getReadyDeadlineAt() == null) {
            return false;
        }
        if (activeMatch(mesa).isPresent()) {
            mesa.setReadyDeadlineAt(null);
            mesaRepository.save(mesa);
            return true;
        }
        boolean bothSeated = mesa.getSeatA() != null && mesa.getSeatB() != null;
        boolean exactlyOneReady = mesa.isReadyA() ^ mesa.isReadyB();
        if (!bothSeated || !exactlyOneReady) {
            mesa.setReadyDeadlineAt(null);
            mesaRepository.save(mesa);
            return true;
        }
        if (Instant.now().isBefore(mesa.getReadyDeadlineAt())) {
            return false;
        }
        if (mesa.isReadyA()) {
            mesa.setSeatB(null);
        } else {
            mesa.setSeatA(null);
        }
        clearVotes(mesa);
        syncMesaState(mesa);
        mesaRepository.save(mesa);
        broadcastRoomAndTable(mesa);
        return true;
    }

    private boolean resolveDueTimeouts(Mesa mesa) {
        Partida partida = activeMatch(mesa).orElse(null);
        if (partida == null) {
            return false;
        }
        if (mesa.getSeatA() == null || mesa.getSeatB() == null) {
            // Rows from older versions: nobody can finish this match and it would keep the table closed.
            partida.setEstado(EstadoPartida.CANCELLED);
            partida.setFin(Instant.now());
            partidaRepository.save(partida);
            clearVotes(mesa);
            syncMesaState(mesa);
            mesaRepository.save(mesa);
            broadcastRoomAndTable(mesa);
            return true;
        }
        if (!RULESET.equals(partida.getRuleset())) {
            partida.setEstado(EstadoPartida.CANCELLED);
            partida.setFin(Instant.now());
            partidaRepository.save(partida);
            mesa.setSeatA(null);
            mesa.setSeatB(null);
            mesa.setReadyA(false);
            mesa.setReadyB(false);
            mesa.setReadyDeadlineAt(null);
            mesa.setEstado(EstadoPartida.WAITING_FOR_PLAYERS);
            mesaRepository.save(mesa);
            broadcastRoomAndTable(mesa);
            return true;
        }

        Instant now = Instant.now();
        if ((partida.getEstado() == EstadoPartida.PLACING_SHIPS || partida.getEstado() == EstadoPartida.READY_TO_START)
                && partida.getPlacementDeadlineAt() == null) {
            partida.setPlacementDeadlineAt(now.plus(PLACEMENT_LIMIT));
            partidaRepository.save(partida);
            return true;
        }
        if (partida.getEstado() == EstadoPartida.IN_PROGRESS && partida.getTurnDeadlineAt() == null) {
            partida.setTurnDeadlineAt(now.plus(TURN_LIMIT));
            partidaRepository.save(partida);
            return true;
        }

        if ((partida.getEstado() == EstadoPartida.PLACING_SHIPS || partida.getEstado() == EstadoPartida.READY_TO_START)
                && partida.getPlacementDeadlineAt() != null
                && !now.isBefore(partida.getPlacementDeadlineAt())) {
            boolean changed = false;
            if (mesa.getSeatA() != null && !boardPlaced(partida, mesa.getSeatA())) {
                autoPlaceFleet(partida, mesa.getSeatA());
                changed = true;
            }
            if (mesa.getSeatB() != null && !boardPlaced(partida, mesa.getSeatB())) {
                autoPlaceFleet(partida, mesa.getSeatB());
                changed = true;
            }
            if (boardPlaced(partida, mesa.getSeatA()) && boardPlaced(partida, mesa.getSeatB())) {
                startInProgress(partida, mesa);
                changed = true;
            }
            if (changed) {
                partida.setLastAutoActionAt(now);
                partidaRepository.save(partida);
                mesaRepository.save(mesa);
                broadcastRoomAndTable(mesa);
            }
            return changed;
        }

        if (partida.getEstado() == EstadoPartida.IN_PROGRESS
                && partida.getTurnDeadlineAt() != null
                && !now.isBefore(partida.getTurnDeadlineAt())) {
            Jugador atacante = playerById(mesa, partida.getTurnoActualJugadorId());
            if (atacante == null) {
                return false;
            }
            if (missedTooManyTurns(partida, atacante)) {
                forfeit(mesa, partida, atacante);
                mesaRepository.save(mesa);
                broadcastRoomAndTable(mesa);
                return true;
            }
            String position = randomUnattackedPosition(partida, opponent(mesa, atacante));
            if (position == null) {
                return false;
            }
            applyShot(mesa, partida, atacante, position, true, "SHOT_TIMEOUT");
            return true;
        }
        return false;
    }

    /** The turn that just ran out also counts. Any shot of their own starts the count again. */
    private boolean missedTooManyTurns(Partida partida, Jugador atacante) {
        List<Disparo> last = disparoRepository.findByPartidaIdAndAtacanteIdOrderByIdDesc(
                partida.getId(), atacante.getId(), Limit.of(MISSED_TURNS_TO_LOSE - 1));
        return last.size() == MISSED_TURNS_TO_LOSE - 1 && last.stream().allMatch(Disparo::isAutomatic);
    }

    private void startInProgress(Partida partida, Mesa mesa) {
        partida.setEstado(EstadoPartida.IN_PROGRESS);
        partida.setInicio(partida.getInicio() == null ? Instant.now() : partida.getInicio());
        if (partida.getTurnoActualJugadorId() == null) {
            partida.setTurnoActualJugadorId(new Random().nextBoolean() ? mesa.getSeatA().getId() : mesa.getSeatB().getId());
        }
        partida.setTurnDeadlineAt(Instant.now().plus(TURN_LIMIT));
        mesa.setReadyDeadlineAt(null);
        mesa.setEstado(EstadoPartida.IN_PROGRESS);
        broadcastRoomAndTable(mesa);
    }

    private Jugador playerById(Mesa mesa, Long jugadorId) {
        if (jugadorId == null) {
            return null;
        }
        if (mesa.getSeatA() != null && Objects.equals(mesa.getSeatA().getId(), jugadorId)) {
            return mesa.getSeatA();
        }
        if (mesa.getSeatB() != null && Objects.equals(mesa.getSeatB().getId(), jugadorId)) {
            return mesa.getSeatB();
        }
        return null;
    }

    private String randomUnattackedPosition(Partida partida, Jugador defender) {
        Tablero tablero = tableroRepository.findByJugadorIdAndPartidaId(defender.getId(), partida.getId())
                .orElse(null);
        if (tablero == null) {
            return null;
        }
        Set<String> attacked = tablero.getPosicionesAtacadas() == null ? Set.of() : tablero.getPosicionesAtacadas().keySet();
        List<String> candidates = allCells().stream()
                .filter(cell -> !attacked.contains(cell))
                .toList();
        if (candidates.isEmpty()) {
            return null;
        }
        return candidates.get(new Random().nextInt(candidates.size()));
    }

    private List<String> allCells() {
        List<String> cells = new ArrayList<>(BOARD_SIZE * BOARD_SIZE);
        for (int row = 0; row < BOARD_SIZE; row++) {
            for (int col = 1; col <= BOARD_SIZE; col++) {
                cells.add(String.valueOf((char) ('A' + row)) + col);
            }
        }
        return cells;
    }

    private void autoPlaceFleet(Partida partida, Jugador jugador) {
        if (jugador == null || boardPlaced(partida, jugador)) {
            return;
        }
        BoardBuild board = randomFleetBuild();
        Tablero tablero = tableroRepository.findByJugadorIdAndPartidaId(jugador.getId(), partida.getId())
                .orElseGet(() -> {
                    Tablero t = new Tablero();
                    t.setPartida(partida);
                    t.setJugador(jugador);
                    return t;
                });
        tablero.setPosicionesBarcos(board.positions());
        tablero.setBarcosPorCelda(board.shipsByCell());
        tablero.setPosicionesAtacadas(new HashMap<>());
        tableroRepository.save(tablero);
    }

    private BoardBuild randomFleetBuild() {
        Random random = new Random();
        for (int restart = 0; restart < 200; restart++) {
            Map<String, Boolean> positions = new HashMap<>();
            Map<String, String> shipsByCell = new HashMap<>();
            boolean failed = false;
            for (FleetShipSpec ship : FLEET) {
                boolean placed = false;
                for (int attempt = 0; attempt < 300 && !placed; attempt++) {
                    boolean vertical = random.nextBoolean();
                    int rowLimit = vertical ? BOARD_SIZE - ship.size() : BOARD_SIZE - 1;
                    int colLimit = vertical ? BOARD_SIZE - 1 : BOARD_SIZE - ship.size();
                    int row = random.nextInt(rowLimit + 1);
                    int col = random.nextInt(colLimit + 1);
                    List<String> cells = new ArrayList<>();
                    for (int i = 0; i < ship.size(); i++) {
                        int nextRow = vertical ? row + i : row;
                        int nextCol = vertical ? col : col + i;
                        cells.add(String.valueOf((char) ('A' + nextRow)) + (nextCol + 1));
                    }
                    if (canPlaceRandomShip(cells, shipsByCell)) {
                        for (String cell : cells) {
                            positions.put(cell, true);
                            shipsByCell.put(cell, ship.key());
                        }
                        placed = true;
                    }
                }
                if (!placed) {
                    failed = true;
                    break;
                }
            }
            if (!failed) {
                return new BoardBuild(positions, shipsByCell);
            }
        }
        throw new IllegalStateException("Could not find room for a random fleet");
    }

    private boolean canPlaceRandomShip(List<String> cells, Map<String, String> shipsByCell) {
        for (String cell : cells) {
            if (shipsByCell.containsKey(cell)) {
                return false;
            }
            Cell parsed = parseCell(cell);
            for (int row = parsed.row() - 1; row <= parsed.row() + 1; row++) {
                for (int col = parsed.col() - 1; col <= parsed.col() + 1; col++) {
                    if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) {
                        continue;
                    }
                    String neighbor = String.valueOf((char) ('A' + row)) + (col + 1);
                    if (shipsByCell.containsKey(neighbor)) {
                        return false;
                    }
                }
            }
        }
        return true;
    }

    @Transactional
    public TableSnapshot resign(Long mesaId, String token) {
        SesionJugador session = requireSession(token);
        Mesa mesa = lockMesa(mesaId);
        Partida partida = activeMatch(mesa).orElseThrow(() -> conflict("No hay una partida en curso."));
        forfeit(mesa, partida, seatedJugador(mesa, session));
        mesa = mesaRepository.save(mesa);
        broadcastRoomAndTable(mesa);
        return tableSnapshot(mesa, session);
    }

    @Transactional
    public TableSnapshot rematch(Long mesaId, String token) {
        SesionJugador session = requireSession(token);
        Mesa mesa = lockMesa(mesaId);
        Partida current = shownPartida(mesa).orElseThrow(() -> conflict("No hay una partida terminada para pedir revancha."));
        if (!FINISHED_STATES.contains(current.getEstado())) {
            throw conflict("Podrás pedir revancha cuando termine la partida.");
        }
        String seat = seatOf(mesa, session);
        if (seat == null) {
            throw forbidden("Siéntate en la mesa para pedir revancha.");
        }
        if (mesa.getSeatA() == null || mesa.getSeatB() == null) {
            throw conflict("Tu rival ya se fue de la mesa.");
        }
        voteForRematch(mesa, seat);
        mesa = mesaRepository.save(mesa);
        broadcastTable(mesa);
        return tableSnapshot(mesa, session);
    }

    private void voteForRematch(Mesa mesa, String seat) {
        if ("A".equals(seat)) {
            mesa.setRematchA(true);
        } else {
            mesa.setRematchB(true);
        }
        if (mesa.isRematchA() && mesa.isRematchB()) {
            mesa.setRematchA(false);
            mesa.setRematchB(false);
            mesa.setReadyA(true);
            mesa.setReadyB(true);
            createMatchForMesa(mesa);
        }
    }

    @Transactional
    public List<ChatMessageDto> recentMessages(Long mesaId, String token) {
        SesionJugador session = requireSession(token);
        Mesa mesa = mesaRepository.findById(mesaId).orElseThrow(() -> notFound("Esa mesa no existe."));
        if (!mesa.getSpectatorSessionIds().contains(session.getId())) return List.of();
        return recentChat.forViewer(mesaId, session.getId());
    }

    @Transactional
    public ChatMessageDto chat(Long mesaId, String token, ChatMessageDto request) {
        SesionJugador session = requireSession(token);
        Mesa mesa = mesaRepository.findById(mesaId).orElseThrow(() -> notFound("Esa mesa no existe."));
        if (!mesa.getSpectatorSessionIds().contains(session.getId()) && seatOf(mesa, session) == null) {
            throw forbidden("Entra a la mesa para escribir.");
        }
        String content = request == null ? "" : Optional.ofNullable(request.content()).orElse("");
        content = content.replaceAll("[\\p{Cntrl}&&[^\r\n\t]]", "").trim();
        if (content.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Escribe un mensaje.");
        }
        if (content.length() > MAX_CHAT_LENGTH) {
            // Half an emoji cannot be sent as text.
            boolean insideCharacter = Character.isHighSurrogate(content.charAt(MAX_CHAT_LENGTH - 1));
            content = content.substring(0, insideCharacter ? MAX_CHAT_LENGTH - 1 : MAX_CHAT_LENGTH);
        }
        limits.chat(session.getId());
        ChatMessageDto message = new ChatMessageDto(session.getDisplayName(), content, "CHAT", Instant.now());
        recentChat.remember(mesaId, mesa.getSpectatorSessionIds(), message);
        live.send("/topic/mesas/" + mesa.getId() + "/chat", message);
        return message;
    }

    private RoomSnapshot roomSnapshot(Sala sala, SesionJugador viewer, boolean withOwnBoards) {
        List<Mesa> mesas = mesaRepository.findListed(sala, ACTIVE_STATES);
        Map<Long, Long> watching = watching(mesas.stream().map(Mesa::getId).toList()).stream()
                .collect(Collectors.groupingBy(MesaRepository.Spectator::getMesaId, Collectors.counting()));
        List<TableSnapshot> mesaDtos = mesas.stream()
                .map(mesa -> {
                    ShownMatch match = shownMatch(mesa).orElse(null);
                    PrivateMatchView ownBoards = withOwnBoards && match != null && seatOf(mesa, viewer) != null
                            ? privateView(match, mesa, viewer, null)
                            : null;
                    return tableSnapshot(mesa, viewer, match, watching.getOrDefault(mesa.getId(), 0L).intValue(),
                            ownBoards, null);
                })
                .toList();
        int players = mesaDtos.stream()
                .mapToInt(t -> (t.seatA().occupied() ? 1 : 0) + (t.seatB().occupied() ? 1 : 0))
                .sum();
        int spectators = mesaDtos.stream().mapToInt(TableSnapshot::spectators).sum();
        return new RoomSnapshot(sala.getId(), sala.getNombre(), true, players, spectators, mesaDtos);
    }

    private TableSnapshot tableSnapshot(Mesa mesa, SesionJugador viewer) {
        ShownMatch match = shownMatch(mesa).orElse(null);
        PrivateMatchView privateView = null;
        SpectatorMatchView spectatorView = null;
        if (match != null) {
            List<ShotSnapshot> history = history(match.partida().getId());
            if (seatOf(mesa, viewer) != null) {
                privateView = privateView(match, mesa, viewer, history);
            } else {
                spectatorView = spectatorView(match, history);
            }
        }
        return tableSnapshot(mesa, viewer, match, watching(List.of(mesa.getId())).size(), privateView, spectatorView);
    }

    private TableSnapshot tableSnapshot(Mesa mesa, SesionJugador viewer, ShownMatch match, int spectators,
            PrivateMatchView privateView, SpectatorMatchView spectatorView) {
        Optional<Partida> partida = Optional.ofNullable(match).map(ShownMatch::partida);
        return new TableSnapshot(
                mesa.getId(),
                mesa.getSala() == null ? null : mesa.getSala().getId(),
                mesa.getSala() == null ? null : mesa.getSala().getNombre(),
                mesa.getNombre(),
                stateOf(mesa, partida).name(),
                Instant.now(),
                mesa.getReadyDeadlineAt(),
                partida.map(Partida::getPlacementDeadlineAt).orElse(null),
                partida.map(Partida::getTurnDeadlineAt).orElse(null),
                partida.map(Partida::getRuleset).orElse(RULESET),
                FLEET,
                seatSnapshot("A", mesa.getSeatA(), mesa.isReadyA()),
                seatSnapshot("B", mesa.getSeatB(), mesa.isReadyB()),
                seatOf(mesa, viewer),
                spectators,
                partida.map(Partida::getId).orElse(null),
                partida.map(Partida::getTurnoActualJugadorId).orElse(null),
                partida.map(Partida::getGanador).map(Jugador::getId).orElse(null),
                mesa.isRematchA(),
                mesa.isRematchB(),
                privateView,
                spectatorView,
                match == null ? List.of() : participants(match));
    }

    private List<MesaRepository.Spectator> watching(Collection<Long> mesaIds) {
        return mesaRepository.findSpectators(mesaIds, presentSince());
    }

    private List<MatchParticipant> participants(ShownMatch match) {
        return match.players().stream()
                .map(player -> new MatchParticipant(
                        Objects.equals(player.getOrden(), 2) ? "B" : "A",
                        player.getJugador().getId(),
                        player.getJugador().getNombre()))
                .toList();
    }

    private PrivateMatchView privateView(ShownMatch match, Mesa mesa, SesionJugador viewer, List<ShotSnapshot> history) {
        Jugador me = seatedJugador(mesa, viewer);
        Optional<Tablero> ownBoard = board(match.partida(), me);
        Optional<Tablero> rivalBoard = match.jugadores()
                .filter(jugador -> !Objects.equals(jugador.getId(), me.getId()))
                .findFirst()
                .flatMap(rival -> board(match.partida(), rival));
        return new PrivateMatchView(
                "PLAYER",
                seatOf(mesa, viewer),
                me.getId(),
                ownBoard.map(t -> new HashMap<>(t.getBarcosPorCelda())).orElseGet(HashMap::new),
                ownBoard.map(this::shotStatusForBoard).orElseGet(HashMap::new),
                rivalBoard.map(this::shotStatusForBoard).orElseGet(HashMap::new),
                ownBoard.map(this::hasFleet).orElse(false),
                rivalBoard.map(this::hasFleet).orElse(false),
                revealedShips(match),
                history);
    }

    private SpectatorMatchView spectatorView(ShownMatch match, List<ShotSnapshot> history) {
        Map<Long, String> players = new LinkedHashMap<>();
        Map<Long, Map<String, String>> publicShots = new LinkedHashMap<>();
        match.jugadores().forEach(jugador -> {
            players.put(jugador.getId(), jugador.getNombre());
            board(match.partida(), jugador)
                    .ifPresent(tablero -> publicShots.put(jugador.getId(), shotStatusForBoard(tablero)));
        });
        return new SpectatorMatchView(players, publicShots, revealedShips(match), history);
    }

    private Optional<Tablero> board(Partida partida, Jugador jugador) {
        return tableroRepository.findByJugadorIdAndPartidaId(jugador.getId(), partida.getId());
    }

    private List<Jugador> seatedPlayers(Mesa mesa) {
        List<Jugador> jugadores = new ArrayList<>(2);
        if (mesa.getSeatA() != null) {
            jugadores.add(mesa.getSeatA());
        }
        if (mesa.getSeatB() != null) {
            jugadores.add(mesa.getSeatB());
        }
        return jugadores;
    }

    private SeatSnapshot seatSnapshot(String seat, Jugador jugador, boolean ready) {
        if (jugador == null) {
            return new SeatSnapshot(seat, null, null, true, null, false, false);
        }
        Usuario usuario = jugador.getUsuario();
        return new SeatSnapshot(seat, jugador.getId(), jugador.getNombre(), jugador.isInvitado(),
                usuario == null ? null : usuario.getRating(), ready, true);
    }

    private List<ShotSnapshot> history(Long partidaId) {
        return disparoRepository.findByPartidaIdOrderByTimestampAsc(partidaId).stream()
                .map(d -> new ShotSnapshot(
                        d.getAtacante().getId(),
                        d.getDefensor().getId(),
                        d.getPosicion(),
                        d.isAcierto(),
                        d.getResultado(),
                        d.getBarcoHundido(),
                        d.isAutomatic(),
                        d.getReason(),
                        d.getTimestamp()))
                .toList();
    }

    private Map<Long, Map<String, String>> revealedShips(ShownMatch match) {
        if (!FINISHED_STATES.contains(match.partida().getEstado())) {
            return Map.of();
        }
        Map<Long, Map<String, String>> result = new LinkedHashMap<>();
        match.jugadores().forEach(jugador -> board(match.partida(), jugador)
                .ifPresent(t -> result.put(jugador.getId(), new HashMap<>(t.getBarcosPorCelda()))));
        return result;
    }

    private Map<String, String> shotStatusForBoard(Tablero tablero) {
        Map<String, String> result = new HashMap<>();
        Map<String, Boolean> attacked = tablero.getPosicionesAtacadas() == null ? Map.of() : tablero.getPosicionesAtacadas();
        for (Map.Entry<String, Boolean> entry : attacked.entrySet()) {
            if (Boolean.TRUE.equals(entry.getValue())) {
                String ship = tablero.getBarcosPorCelda() == null ? null : tablero.getBarcosPorCelda().get(entry.getKey());
                result.put(entry.getKey(), ship != null && isShipSunk(tablero, ship) ? "SUNK" : "HIT");
            } else {
                result.put(entry.getKey(), "MISS");
            }
        }
        return result;
    }

    private BoardBuild validateFleet(ShipPlacementRequest request) {
        if (request == null || request.ships() == null || request.ships().stream().anyMatch(Objects::isNull)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Coloca la flota completa.");
        }
        Map<String, ShipPlacement> byKey = request.ships().stream()
                .collect(Collectors.toMap(s -> normalizeShipKey(s.key()), ship -> ship, (a, b) -> {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Colocaste dos veces "
                            + withArticle(FLEET_BY_KEY.get(normalizeShipKey(a.key()))) + ".");
                }, LinkedHashMap::new));
        if (!byKey.keySet().equals(FLEET_BY_KEY.keySet())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La flota debe tener los 10 barcos.");
        }
        Map<String, Boolean> positions = new HashMap<>();
        Map<String, String> shipsByCell = new HashMap<>();
        for (FleetShipSpec required : FLEET) {
            ShipPlacement ship = byKey.get(required.key());
            List<String> cells = ship.cells() == null ? List.of() : ship.cells().stream()
                    .map(this::normalizePosition)
                    .toList();
            if (ship.size() != required.size() || cells.size() != required.size()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Tamaño incorrecto para " + withArticle(required) + ".");
            }
            validateLine(required, cells);
            for (String cell : cells) {
                if (positions.containsKey(cell)) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Los barcos no pueden superponerse.");
                }
                positions.put(cell, true);
                shipsByCell.put(cell, required.key());
            }
        }
        validateNoAdjacentShips(shipsByCell);
        return new BoardBuild(positions, shipsByCell);
    }

    private void validateNoAdjacentShips(Map<String, String> shipsByCell) {
        List<Map.Entry<String, String>> entries = new ArrayList<>(shipsByCell.entrySet());
        for (int i = 0; i < entries.size(); i++) {
            Cell a = parseCell(entries.get(i).getKey());
            for (int j = i + 1; j < entries.size(); j++) {
                if (entries.get(i).getValue().equals(entries.get(j).getValue())) {
                    continue;
                }
                Cell b = parseCell(entries.get(j).getKey());
                if (Math.abs(a.row() - b.row()) <= 1 && Math.abs(a.col() - b.col()) <= 1) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Los barcos no pueden tocarse.");
                }
            }
        }
    }

    /** "el Acorazado", "la Lancha 1". */
    private String withArticle(FleetShipSpec ship) {
        return (ship.name().startsWith("Lancha") ? "la " : "el ") + ship.name();
    }

    private void validateLine(FleetShipSpec ship, List<String> cells) {
        List<Cell> parsed = cells.stream().map(this::parseCell).toList();
        boolean sameRow = parsed.stream().allMatch(c -> c.row() == parsed.get(0).row());
        boolean sameCol = parsed.stream().allMatch(c -> c.col() == parsed.get(0).col());
        if (!sameRow && !sameCol) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Coloca " + withArticle(ship) + " en horizontal o en vertical.");
        }
        List<Integer> axis = parsed.stream().map(sameRow ? Cell::col : Cell::row).sorted().toList();
        for (int i = 1; i < axis.size(); i++) {
            if (axis.get(i) != axis.get(i - 1) + 1) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Coloca " + withArticle(ship) + " en casillas seguidas.");
            }
        }
    }

    private String sunkShipAt(Tablero tablero, String position) {
        if (tablero.getBarcosPorCelda() == null) {
            return null;
        }
        String ship = tablero.getBarcosPorCelda().get(position);
        if (ship == null) {
            return null;
        }
        return isShipSunk(tablero, ship) ? ship : null;
    }

    private boolean isShipSunk(Tablero tablero, String ship) {
        Map<String, String> ships = tablero.getBarcosPorCelda() == null ? Map.of() : tablero.getBarcosPorCelda();
        Map<String, Boolean> attacked = tablero.getPosicionesAtacadas() == null ? Map.of() : tablero.getPosicionesAtacadas();
        return ships.entrySet().stream()
                .filter(e -> ship.equals(e.getValue()))
                .allMatch(e -> Boolean.TRUE.equals(attacked.get(e.getKey())));
    }

    private void discardSunkShipPerimeter(Tablero tablero, String sunkShip) {
        Map<String, String> ships = tablero.getBarcosPorCelda() == null ? Map.of() : tablero.getBarcosPorCelda();
        Map<String, Boolean> attacked = tablero.getPosicionesAtacadas();
        if (attacked == null) {
            attacked = new HashMap<>();
            tablero.setPosicionesAtacadas(attacked);
        }

        List<String> sunkCells = ships.entrySet().stream()
                .filter(entry -> sunkShip.equals(entry.getValue()))
                .map(Map.Entry::getKey)
                .toList();
        for (String sunkCell : sunkCells) {
            Cell parsed = parseCell(sunkCell);
            for (int row = parsed.row() - 1; row <= parsed.row() + 1; row++) {
                for (int col = parsed.col() - 1; col <= parsed.col() + 1; col++) {
                    if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) {
                        continue;
                    }
                    String neighbor = String.valueOf((char) ('A' + row)) + (col + 1);
                    if (!ships.containsKey(neighbor)) {
                        attacked.putIfAbsent(neighbor, false);
                    }
                }
            }
        }
    }

    private boolean allShipsHit(Tablero tablero) {
        Map<String, Boolean> ships = tablero.getPosicionesBarcos() == null ? Map.of() : tablero.getPosicionesBarcos();
        Map<String, Boolean> attacked = tablero.getPosicionesAtacadas() == null ? Map.of() : tablero.getPosicionesAtacadas();
        return !ships.isEmpty() && ships.keySet().stream().allMatch(cell -> Boolean.TRUE.equals(attacked.get(cell)));
    }

    private void createMatchForMesa(Mesa mesa) {
        if (mesa.getSeatA() == null || mesa.getSeatB() == null) {
            throw conflict("Se necesitan dos jugadores sentados.");
        }
        mesa.setReadyDeadlineAt(null);
        Instant now = Instant.now();
        Partida partida = new Partida();
        partida.setMesa(mesa);
        partida.setSala(mesa.getSala());
        partida.setEstado(EstadoPartida.PLACING_SHIPS);
        partida.setRuleset(RULESET);
        partida.setInicio(now);
        partida.setPlacementDeadlineAt(now.plus(PLACEMENT_LIMIT));
        partida.setTurnDeadlineAt(null);
        partida.setTurnoActualJugadorId(new Random().nextBoolean() ? mesa.getSeatA().getId() : mesa.getSeatB().getId());
        partida = partidaRepository.save(partida);
        createParticipation(partida, mesa.getSeatA(), 1);
        createParticipation(partida, mesa.getSeatB(), 2);
        createBlankBoard(partida, mesa.getSeatA());
        createBlankBoard(partida, mesa.getSeatB());
        mesa.setEstado(partida.getEstado());
        broadcastRoomAndTable(mesa);
    }

    private void createParticipation(Partida partida, Jugador jugador, int order) {
        Participacion p = new Participacion();
        p.setPartida(partida);
        p.setJugador(jugador);
        p.setOrden(order);
        p.setPuntosObtenidos(0);
        participacionRepository.save(p);
    }

    private void createBlankBoard(Partida partida, Jugador jugador) {
        Tablero tablero = new Tablero();
        tablero.setPartida(partida);
        tablero.setJugador(jugador);
        tablero.setPosicionesBarcos(new HashMap<>());
        tablero.setBarcosPorCelda(new HashMap<>());
        tablero.setPosicionesAtacadas(new HashMap<>());
        tableroRepository.save(tablero);
    }

    private void finishMatch(Partida partida, Jugador ganador, Jugador perdedor, boolean abandono) {
        if (partida.getEstado() == EstadoPartida.FINISHED || partida.getEstado() == EstadoPartida.ABANDONED) {
            return;
        }
        partida.setEstado(abandono ? EstadoPartida.ABANDONED : EstadoPartida.FINISHED);
        partida.setAbandono(abandono);
        partida.setGanador(ganador);
        partida.setFin(Instant.now());
        partida.setTurnoActualJugadorId(null);
        partida.setPlacementDeadlineAt(null);
        partida.setTurnDeadlineAt(null);
        partidaRepository.save(partida);

        Participacion win = participacionRepository.findByPartidaIdAndJugadorId(partida.getId(), ganador.getId()).orElse(null);
        Participacion lose = participacionRepository.findByPartidaIdAndJugadorId(partida.getId(), perdedor.getId()).orElse(null);
        if (win != null) {
            win.setResultado(ResultadoParticipacion.GANO);
            participacionRepository.save(win);
        }
        if (lose != null) {
            lose.setResultado(ResultadoParticipacion.PERDIO);
            participacionRepository.save(lose);
        }
        applyRatingOnce(partida, ganador, perdedor);
    }

    /** Only matches between two different accounts count: not against a guest, nor between two tabs of one person. */
    private void applyRatingOnce(Partida partida, Jugador ganador, Jugador perdedor) {
        if (partida.isRatingProcessed() || ganador.getUsuario() == null || perdedor.getUsuario() == null
                || sameAccount(ganador.getUsuario(), perdedor.getUsuario())) {
            return;
        }
        Usuario winUser = usuarioRepository.findById(ganador.getUsuario().getId()).orElseThrow();
        Usuario loseUser = usuarioRepository.findById(perdedor.getUsuario().getId()).orElseThrow();
        int winnerOld = winUser.getRating();
        int loserOld = loseUser.getRating();
        int delta = ratingDelta(winnerOld, loserOld, winUser.getGamesPlayed(), loseUser.getGamesPlayed());
        int actualDelta = Math.min(delta, Math.max(0, loserOld - RATING_FLOOR));

        winUser.setRating(winnerOld + actualDelta);
        loseUser.setRating(loserOld - actualDelta);
        winUser.setGamesPlayed(winUser.getGamesPlayed() + 1);
        loseUser.setGamesPlayed(loseUser.getGamesPlayed() + 1);
        winUser.setWins(winUser.getWins() + 1);
        loseUser.setLosses(loseUser.getLosses() + 1);
        usuarioRepository.save(winUser);
        usuarioRepository.save(loseUser);
        ganador.setPuntuacion(winUser.getRating());
        perdedor.setPuntuacion(loseUser.getRating());
        jugadorRepository.save(ganador);
        jugadorRepository.save(perdedor);

        Participacion win = participacionRepository.findByPartidaIdAndJugadorId(partida.getId(), ganador.getId()).orElse(null);
        Participacion lose = participacionRepository.findByPartidaIdAndJugadorId(partida.getId(), perdedor.getId()).orElse(null);
        if (win != null) {
            win.setPuntosObtenidos(actualDelta);
            participacionRepository.save(win);
        }
        if (lose != null) {
            lose.setPuntosObtenidos(-actualDelta);
            participacionRepository.save(lose);
        }

        Puntuacion pWin = new Puntuacion();
        pWin.setJugador(ganador);
        pWin.setPartida(partida);
        pWin.setPuntosBase(actualDelta);
        pWin.setTotal(winUser.getRating());
        pWin.setFecha(Instant.now());
        puntuacionRepository.save(pWin);

        Puntuacion pLose = new Puntuacion();
        pLose.setJugador(perdedor);
        pLose.setPartida(partida);
        pLose.setPuntosBase(-actualDelta);
        pLose.setTotal(loseUser.getRating());
        pLose.setFecha(Instant.now());
        puntuacionRepository.save(pLose);

        partida.setRatingProcessed(true);
        partidaRepository.save(partida);
        broadcastRankingUpdate();
    }

    private int ratingDelta(int winnerRating, int loserRating, int winnerGames, int loserGames) {
        double expectedWin = expectedScore(winnerRating, loserRating);
        int k = Math.max(kFactor(winnerRating, winnerGames), kFactor(loserRating, loserGames));
        int rawDelta = (int) Math.round(k * (1.0 - expectedWin));
        return Math.max(1, Math.min(MAX_RATING_DELTA, rawDelta));
    }

    private double expectedScore(int playerRating, int opponentRating) {
        return 1.0 / (1.0 + Math.pow(10.0, (opponentRating - playerRating) / 400.0));
    }

    private int kFactor(int rating, int gamesPlayed) {
        if (gamesPlayed < PROVISIONAL_GAMES) {
            return K_PROVISIONAL;
        }
        if (rating >= HIGH_RATING_THRESHOLD) {
            return K_HIGH_RATED;
        }
        return K_ESTABLISHED;
    }

    private void forfeit(Mesa mesa, Partida partida, Jugador loser) {
        finishMatch(partida, opponent(mesa, loser), loser, true);
        mesa.setEstado(EstadoPartida.ABANDONED);
    }

    /** Whoever leaves in the middle of a match loses it. Either way the seat is free for somebody else. */
    private void vacateSeat(Mesa mesa, Jugador jugador) {
        activeMatch(mesa).ifPresent(partida -> forfeit(mesa, partida, jugador));
        if (mesa.getSeatA() != null && Objects.equals(mesa.getSeatA().getId(), jugador.getId())) {
            mesa.setSeatA(null);
        } else {
            mesa.setSeatB(null);
        }
        clearVotes(mesa);
    }

    private Jugador getOrCreateJugador(SesionJugador session, Sala sala) {
        return jugadorRepository.findTopBySessionTokenAndSalaIdOrderByIdDesc(session.getToken(), sala.getId())
                .orElseGet(() -> {
                    Jugador jugador = new Jugador();
                    jugador.setNombre(session.getDisplayName());
                    jugador.setUsername(session.getUsuario() == null ? session.getDisplayName() : session.getUsuario().getUsername());
                    jugador.setSessionToken(session.getToken());
                    jugador.setInvitado(session.isGuest());
                    jugador.setUsuario(session.getUsuario());
                    jugador.setSala(sala);
                    jugador.setPuntuacion(session.getUsuario() == null ? 0 : session.getUsuario().getRating());
                    return jugadorRepository.save(jugador);
                });
    }

    private SesionJugador requireSession(String token) {
        if (token == null || token.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Inicia sesión para continuar.");
        }
        SesionJugador session = sesionRepository.findByToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Tu sesión ya no es válida. Entra de nuevo."));
        Instant now = Instant.now();
        if (session.getLastSeenAt() == null || session.getLastSeenAt().isBefore(now.minus(PRESENCE_PRECISION))) {
            // Written before any table is locked: requests from the same player then wait in the same order.
            sesionRepository.markSeen(session.getId(), now);
        }
        return session;
    }

    private Instant presentSince() {
        return Instant.now().minus(PRESENCE);
    }

    private PublicPlayer toPublicPlayer(SesionJugador session) {
        SessionUser user = toSessionUser(session);
        return new PublicPlayer(user.id(), user.displayName(), user.guest(), user.usuarioId(),
                user.rating(), user.gamesPlayed(), user.wins(), user.losses());
    }

    private SessionUser toSessionUser(SesionJugador session) {
        Usuario user = session.getUsuario();
        return new SessionUser(
                session.getId(),
                session.getToken(),
                session.getDisplayName(),
                session.isGuest(),
                user == null ? null : user.getId(),
                user == null ? null : user.getRating(),
                user == null ? null : user.getGamesPlayed(),
                user == null ? null : user.getWins(),
                user == null ? null : user.getLosses());
    }

    /** Looking around does not need a session, but one that is sent must be valid. */
    private SesionJugador viewer(String token) {
        return token == null || token.isBlank() ? null : requireSession(token);
    }

    /** The table, reserved for this transaction and with every countdown that already ran out settled. */
    private Mesa lockMesa(Long mesaId) {
        Mesa mesa = mesaRepository.findByIdForUpdate(mesaId).orElseThrow(() -> notFound("Esa mesa no existe."));
        settle(mesa);
        return mesa;
    }

    private Optional<Partida> activeMatch(Mesa mesa) {
        return partidaRepository.findFirstByMesaIdOrderByIdDesc(mesa.getId())
                .filter(partida -> ACTIVE_STATES.contains(partida.getEstado()));
    }

    /** The match being played or, while only its players are seated, the one that just ended. */
    private Optional<ShownMatch> shownMatch(Mesa mesa) {
        return partidaRepository.findFirstByMesaIdOrderByIdDesc(mesa.getId())
                .filter(partida -> ACTIVE_STATES.contains(partida.getEstado())
                        || FINISHED_STATES.contains(partida.getEstado()))
                .map(partida -> new ShownMatch(partida,
                        participacionRepository.findByPartidaIdOrderByOrdenAsc(partida.getId())))
                .filter(match -> ACTIVE_STATES.contains(match.partida().getEstado()) || showsResult(mesa, match));
    }

    /**
     * The table's own state remembers that a result was already replaced: it leaves FINISHED or ABANDONED when a
     * newcomer sits or everybody goes, so the old result does not return if the newcomer leaves.
     */
    private boolean showsResult(Mesa mesa, ShownMatch match) {
        List<Long> seated = seatedPlayers(mesa).stream().map(Jugador::getId).toList();
        return FINISHED_STATES.contains(mesa.getEstado())
                && !seated.isEmpty()
                && match.jugadores().map(Jugador::getId).toList().containsAll(seated);
    }

    private Optional<Partida> shownPartida(Mesa mesa) {
        return shownMatch(mesa).map(ShownMatch::partida);
    }

    private EstadoPartida stateOf(Mesa mesa, Optional<Partida> shown) {
        return shown.map(Partida::getEstado).orElse(seatedPlayers(mesa).size() == 2
                ? EstadoPartida.PLAYERS_SEATED
                : EstadoPartida.WAITING_FOR_PLAYERS);
    }

    private void syncMesaState(Mesa mesa) {
        mesa.setEstado(stateOf(mesa, shownPartida(mesa)));
        if (mesa.getEstado() == EstadoPartida.WAITING_FOR_PLAYERS) {
            clearVotes(mesa);
        }
    }

    /** Votes belong to the two people who were seated when they were cast. */
    private void clearVotes(Mesa mesa) {
        mesa.setReadyA(false);
        mesa.setReadyB(false);
        mesa.setReadyDeadlineAt(null);
        mesa.setRematchA(false);
        mesa.setRematchB(false);
    }

    private boolean isSeat(Jugador jugador, SesionJugador session) {
        return jugador != null && session != null && session.getToken().equals(jugador.getSessionToken());
    }

    private String seatOf(Mesa mesa, SesionJugador session) {
        if (isSeat(mesa.getSeatA(), session)) {
            return "A";
        }
        return isSeat(mesa.getSeatB(), session) ? "B" : null;
    }

    private Jugador seatedJugador(Mesa mesa, SesionJugador session) {
        if (isSeat(mesa.getSeatA(), session)) {
            return mesa.getSeatA();
        }
        if (isSeat(mesa.getSeatB(), session)) {
            return mesa.getSeatB();
        }
        throw forbidden("Siéntate en la mesa para jugar.");
    }

    private Jugador opponent(Mesa mesa, Jugador jugador) {
        if (mesa.getSeatA() != null && Objects.equals(mesa.getSeatA().getId(), jugador.getId())) {
            if (mesa.getSeatB() == null) {
                throw conflict("Falta un rival en la mesa.");
            }
            return mesa.getSeatB();
        }
        if (mesa.getSeatB() != null && Objects.equals(mesa.getSeatB().getId(), jugador.getId())) {
            if (mesa.getSeatA() == null) {
                throw conflict("Falta un rival en la mesa.");
            }
            return mesa.getSeatA();
        }
        throw forbidden("No juegas en esta mesa.");
    }

    private boolean boardPlaced(Partida partida, Jugador jugador) {
        if (jugador == null) {
            return false;
        }
        return tableroRepository.findByJugadorIdAndPartidaId(jugador.getId(), partida.getId())
                .map(this::hasFleet)
                .orElse(false);
    }

    private boolean hasFleet(Tablero tablero) {
        return tablero.getPosicionesBarcos() != null && tablero.getPosicionesBarcos().size() == FLEET_CELLS
                && tablero.getBarcosPorCelda() != null && tablero.getBarcosPorCelda().size() == FLEET_CELLS;
    }


    private String normalizeSeat(String seat) {
        String normalized = seat == null ? "" : seat.trim().toUpperCase(Locale.ROOT);
        if (!"A".equals(normalized) && !"B".equals(normalized)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ese asiento no existe.");
        }
        return normalized;
    }

    private String normalizePosition(String input) {
        if (input == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Elige una casilla.");
        }
        String value = input.trim().toUpperCase(Locale.ROOT);
        parseCell(value);
        return value;
    }

    /** Boards are looked up by this text, so "A01" or "A+1" would be cells that nobody can hit. */
    private Cell parseCell(String value) {
        if (!CELL.matcher(value).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Esa casilla no existe.");
        }
        return new Cell(value.charAt(0) - 'A', Integer.parseInt(value.substring(1)) - 1);
    }

    private String normalizeShipKey(String key) {
        String normalized = key == null ? "" : key.trim().toLowerCase(Locale.ROOT);
        if (!FLEET_BY_KEY.containsKey(normalized)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Hay un barco que no es de esta flota.");
        }
        return normalized;
    }



    private ResponseStatusException notFound(String message) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, message);
    }

    private ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }

    private ResponseStatusException forbidden(String message) {
        return new ResponseStatusException(HttpStatus.FORBIDDEN, message);
    }

    /** Seats, state or name changed: people choosing a table must see it too. */
    private void broadcastRoomAndTable(Mesa mesa) {
        broadcastLobby();
        if (mesa.getSala() != null) {
            live.send("/topic/salas/" + mesa.getSala().getId(), "UPDATE");
        }
        broadcastTable(mesa);
    }

    private void broadcastTable(Mesa mesa) {
        live.send("/topic/mesas/" + mesa.getId(), "UPDATE");
    }

    private void broadcastLobby() {
        live.send("/topic/lobby", "UPDATE");
    }

    private void broadcastRankingUpdate() {
        List<Map<String, Object>> ranking = rankingPayload();
        live.send("/topic/ranking/dia", ranking);
        live.send("/topic/ranking/semana", ranking);
        live.send("/topic/ranking/mes", ranking);
        live.send("/topic/ranking/historico", ranking);
    }

    private List<Map<String, Object>> rankingPayload() {
        List<Usuario> users = usuarioRepository.findAll().stream()
                .filter(usuario -> usuario.getGamesPlayed() > 0)
                .sorted(Comparator.comparingInt(Usuario::getRating).reversed()
                        .thenComparing(Usuario::getWins, Comparator.reverseOrder())
                        .thenComparing(Usuario::getUsername))
                .limit(10)
                .toList();
        List<Map<String, Object>> ranking = new ArrayList<>();
        int rank = 1;
        for (Usuario usuario : users) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("rank", rank++);
            item.put("jugadorId", usuario.getId());
            item.put("nombre", usuario.getUsername());
            item.put("puntos", usuario.getRating());
            item.put("gamesPlayed", usuario.getGamesPlayed());
            item.put("wins", usuario.getWins());
            item.put("losses", usuario.getLosses());
            ranking.add(item);
        }
        return ranking;
    }

    /** Its players come from the match itself, not from the seats: they are still known after leaving. */
    private record ShownMatch(Partida partida, List<Participacion> players) {
        Stream<Jugador> jugadores() {
            return players.stream().map(Participacion::getJugador);
        }
    }

    private record Cell(int row, int col) {
    }

    private record BoardBuild(Map<String, Boolean> positions, Map<String, String> shipsByCell) {
    }
}

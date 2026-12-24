package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.SessionUser;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.ShipPlacement;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.ShipPlacementRequest;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.ShotRequest;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.http.HttpStatus.UNAUTHORIZED;

/** What people read when something cannot be done. */
class MessageTests extends GameTestSupport {

    @Test
    void sessionsRoomsAndTables() {
        SessionUser ana = guest("Ana");

        assertRejected(UNAUTHORIZED, "Inicia sesión para continuar.", () -> service.currentSession(" "));
        assertRejected(UNAUTHORIZED, "Tu sesión ya no es válida. Entra de nuevo.", () -> service.currentSession("x"));
        assertRejected(NOT_FOUND, "Esa sala no existe.", () -> service.room(-1L, null));
        assertRejected(NOT_FOUND, "Esa sala no existe.", () -> service.createTable(-1L, ana.token(), null));
        assertRejected(NOT_FOUND, "Esa mesa no existe.", () -> service.table(-1L, null));
        assertRejected(NOT_FOUND, "Esa mesa no existe.", () -> service.recentMessages(-1L, ana.token()));
    }

    @Test
    void seats() {
        Table table = seat(guest("Ana"), guest("Beto"));
        Long mesaId = table.mesaId();
        String ana = table.alpha().token();
        String caro = guest("Caro").token();

        assertRejected(CONFLICT, "Ya estás sentado en esta mesa.", () -> service.sit(mesaId, "B", ana));
        assertRejected(CONFLICT, "El asiento B está ocupado.", () -> service.sit(mesaId, "b", caro));
        assertRejected(BAD_REQUEST, "Ese asiento no existe.", () -> service.sit(mesaId, "C", caro));
        assertRejected(FORBIDDEN, "No tienes un asiento en esta mesa.", () -> service.stand(mesaId, caro));
        assertRejected(FORBIDDEN, "Siéntate en la mesa para jugar.", () -> service.ready(mesaId, caro));

        service.leaveTable(mesaId, table.bravo().token());
        assertRejected(CONFLICT, "Se necesitan dos jugadores sentados.", () -> service.ready(mesaId, ana));
    }

    @Test
    void matches() {
        Table table = seat(guest("Ana"), guest("Beto"));
        Long mesaId = table.mesaId();
        String ana = table.alpha().token();
        String beto = table.bravo().token();
        String caro = guest("Caro").token();

        assertRejected(CONFLICT, "No hay una partida en preparación.", () -> service.placeShips(mesaId, ana, fleet()));
        assertRejected(CONFLICT, "No hay una partida en curso.", () -> service.shoot(mesaId, ana, shot("A1")));
        assertRejected(CONFLICT, "No hay una partida en curso.", () -> service.resign(mesaId, ana));
        assertRejected(CONFLICT, "No hay una partida terminada para pedir revancha.",
                () -> service.rematch(mesaId, ana));

        service.ready(mesaId, ana);
        service.ready(mesaId, beto);
        assertRejected(CONFLICT, "La partida ya empezó.", () -> service.ready(mesaId, ana));
        assertRejected(CONFLICT, "La partida no está en curso.", () -> service.shoot(mesaId, ana, shot("A1")));
        assertRejected(CONFLICT, "No puedes sentarte mientras hay una partida en curso.",
                () -> service.sit(mesaId, "A", caro));
        assertRejected(FORBIDDEN, "Siéntate en la mesa para jugar.", () -> service.placeShips(mesaId, caro, fleet()));

        service.placeShips(mesaId, ana, fleet());
        assertRejected(CONFLICT, "Tu flota ya está colocada.", () -> service.placeShips(mesaId, ana, fleet()));
        service.placeShips(mesaId, beto, fleet());
        assertRejected(CONFLICT, "Ya no puedes colocar barcos.", () -> service.placeShips(mesaId, ana, fleet()));
        assertRejected(CONFLICT, "Podrás pedir revancha cuando termine la partida.",
                () -> service.rematch(mesaId, ana));

        var match = match(table);
        match.setTurnoActualJugadorId(table.alphaJugadorId());
        partidaRepository.save(match);
        assertRejected(CONFLICT, "No es tu turno.", () -> service.shoot(mesaId, beto, shot("A1")));
        assertRejected(BAD_REQUEST, "Elige una casilla.", () -> service.shoot(mesaId, ana, shot(null)));
        assertRejected(BAD_REQUEST, "Elige una casilla.", () -> service.shoot(mesaId, ana, null));
        service.shoot(mesaId, ana, shot("A1"));
        assertRejected(CONFLICT, "Esa coordenada ya fue atacada.", () -> service.shoot(mesaId, ana, shot("A1")));

        service.resign(mesaId, beto);
        assertRejected(FORBIDDEN, "Siéntate en la mesa para pedir revancha.", () -> service.rematch(mesaId, caro));
    }

    @Test
    void shipsGoByTheirNames() {
        Table table = seat(guest("Ana"), guest("Beto"));
        service.ready(table.mesaId(), table.alpha().token());
        service.ready(table.mesaId(), table.bravo().token());

        refused(table, "Tamaño incorrecto para el Acorazado.",
                ships -> ships.set(0, ship("battleship_1", "A1", "A2", "A3")));
        refused(table, "Tamaño incorrecto para la Lancha 1.", ships -> ships.set(6, ship("boat_1", "G1", "G2")));
        refused(table, "Coloca el Crucero 1 en horizontal o en vertical.",
                ships -> ships.set(1, ship("cruiser_1", "C1", "C2", "D2")));
        refused(table, "Coloca el Acorazado en casillas seguidas.",
                ships -> ships.set(0, ship("battleship_1", "A1", "A2", "A3", "A5")));
        refused(table, "Colocaste dos veces la Lancha 1.", ships -> ships.set(7, ship("BOAT_1", "G3")));
        refused(table, "Hay un barco que no es de esta flota.", ships -> ships.set(0, ship("carrier_1", "A1")));
        refused(table, "La flota debe tener los 10 barcos.", ships -> ships.remove(0));
        refused(table, "Los barcos no pueden superponerse.", ships -> ships.set(7, ship("boat_2", "G1")));
        refused(table, "Los barcos no pueden tocarse.", ships -> ships.set(7, ship("boat_2", "H2")));
        refused(table, "Coloca la flota completa.", ships -> ships.set(0, null));
        assertRejected(BAD_REQUEST, "Coloca la flota completa.", () -> service.placeShips(
                table.mesaId(), table.alpha().token(), new ShipPlacementRequest(null)));
    }

    private void refused(Table table, String message, Consumer<List<ShipPlacement>> change) {
        List<ShipPlacement> ships = new ArrayList<>(fleet().ships());
        change.accept(ships);
        assertRejected(BAD_REQUEST, message, () -> service.placeShips(
                table.mesaId(), table.alpha().token(), new ShipPlacementRequest(ships)));
    }

    private static ShotRequest shot(String cell) {
        return new ShotRequest(cell);
    }
}

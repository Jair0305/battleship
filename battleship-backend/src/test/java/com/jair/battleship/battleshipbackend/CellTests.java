package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.ShipPlacement;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.ShipPlacementRequest;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.ShotRequest;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class CellTests extends GameTestSupport {

    @Test
    void aShipCannotHideInAnotherSpellingOfItsCell() {
        Table table = seat(guest("Ana"), guest("Beto"));
        service.ready(table.mesaId(), table.alpha().token());
        service.ready(table.mesaId(), table.bravo().token());

        for (String cell : new String[] {"G01", "G+1", "G-1", "G0", "G11", "K1", "G", "G1A", "GG1", "", "G\u0661"}) {
            assertRejected(HttpStatus.BAD_REQUEST, "Esa casilla no existe.",
                    () -> service.placeShips(table.mesaId(), table.alpha().token(), withFirstBoatAt(cell)));
        }

        service.placeShips(table.mesaId(), table.alpha().token(), withFirstBoatAt(" g1 "));
        assertThat(service.table(table.mesaId(), table.alpha().token()).privateView().ownShips())
                .containsEntry("G1", "boat_1");
    }

    @Test
    void aShotNeedsARealCell() {
        Table table = play(guest("Ana"), guest("Beto"));

        assertRejected(HttpStatus.BAD_REQUEST, "Esa casilla no existe.",
                () -> service.shoot(table.mesaId(), table.alpha().token(), new ShotRequest("A01")));
        assertThat(service.shoot(table.mesaId(), table.alpha().token(), new ShotRequest("a1")).position())
                .isEqualTo("A1");
    }

    private static ShipPlacementRequest withFirstBoatAt(String cell) {
        List<ShipPlacement> ships = new ArrayList<>(fleet().ships());
        ships.set(6, ship("boat_1", cell));
        return new ShipPlacementRequest(ships);
    }
}

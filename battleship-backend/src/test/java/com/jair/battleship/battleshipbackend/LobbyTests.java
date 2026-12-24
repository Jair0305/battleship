package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.RoomSnapshot;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.SessionUser;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.ShotRequest;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.TableSnapshot;
import com.jair.battleship.battleshipbackend.models.entities.Mesa;
import com.jair.battleship.battleshipbackend.models.entities.Sala;
import com.jair.battleship.battleshipbackend.models.enums.EstadoPartida;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class LobbyTests extends GameTestSupport {

    @Test
    void aNewRoomOffersOneEmptyTable() {
        salaRepository.save(new Sala("Sala 2", true));

        for (int visit = 0; visit < 3; visit++) {
            assertThat(service.lobby(null).salas()).hasSize(2)
                    .allSatisfy(room -> assertThat(names(room)).containsExactly("Mesa 1"));
        }
        assertThat(names(service.room(sala.getId(), null))).containsExactly("Mesa 1");
        assertThat(mesaRepository.count()).as("looking around does not pile up tables").isEqualTo(2);
    }

    @Test
    void onlyTablesInUseAndOneEmptyOneAreListed() {
        List<Mesa> old = oldTables("Mesa 1", "Mesa 2", "Mesa 3", "Mesa 4", "Mesa 5");
        SessionUser ana = guest("Ana");
        service.sit(old.get(3).getId(), "B", ana.token());

        RoomSnapshot room = service.lobby(null).salas().get(0);

        assertThat(names(room)).containsExactly("Mesa 1", "Mesa 4");
        assertThat(room.onlinePlayers()).isEqualTo(1);
        assertThat(mesaRepository.count()).as("hidden tables are kept").isEqualTo(5);
    }

    @Test
    void aMatchInProgressIsListedEvenWithoutItsPlayers() {
        Table table = play(guest("Ana"), guest("Beto"));
        Mesa mesa = mesaRepository.findById(table.mesaId()).orElseThrow();
        mesa.setSeatA(null);
        mesa.setSeatB(null);
        mesaRepository.save(mesa);

        assertThat(service.lobby(null).salas().get(0).mesas()).extracting(TableSnapshot::id).contains(table.mesaId());
    }

    @Test
    void theEmptyTableForgetsTheNameItsLastPlayersGaveIt() {
        SessionUser ana = guest("Ana");
        Long mesaId = service.createTable(sala.getId(), ana.token(), "Torneo de Ana").id();
        assertThat(names(service.lobby(null).salas().get(0))).as("Ana is still in it").containsExactly("Torneo de Ana");

        service.leaveTable(mesaId, ana.token());

        assertThat(service.lobby(null).salas().get(0).mesas()).singleElement().satisfies(empty -> {
            assertThat(empty.id()).isEqualTo(mesaId);
            assertThat(empty.nombre()).isEqualTo("Mesa 1");
        });
    }

    @Test
    void aNewTableReusesAnEmptyOneInsteadOfAddingRows() {
        Mesa old = oldTables("Torneo viejo").get(0);
        old.setReadyA(true);
        old.setRematchA(true);
        old.setRematchB(true);
        old.setEstado(EstadoPartida.ABANDONED);
        SessionUser gone = guest("Beto");
        old.setSpectatorSessionIds(new HashSet<>(List.of(gone.id())));
        mesaRepository.save(old);
        lastSeen(gone, Duration.ofMinutes(3));

        SessionUser ana = guest("Ana");
        TableSnapshot created = service.createTable(sala.getId(), ana.token(), "Mesa de Ana");

        assertThat(created.id()).isEqualTo(old.getId());
        assertThat(created.nombre()).isEqualTo("Mesa de Ana");
        assertThat(created.estado()).isEqualTo("WAITING_FOR_PLAYERS");
        assertThat(created.rematchA()).isFalse();
        assertThat(created.rematchB()).isFalse();
        assertThat(created.seatA().ready()).isFalse();
        lastSeen(gone, Duration.ZERO);
        assertThat(service.table(created.id(), null).spectators()).as("only Ana").isEqualTo(1);

        // Changing your mind about the name does not open a second table either.
        assertThat(service.createTable(sala.getId(), ana.token(), "Otra vez Ana").id()).isEqualTo(old.getId());
        assertThat(mesaRepository.count()).isEqualTo(1);
    }

    @Test
    void anEmptyTableWithPeopleInItIsNotTakenAway() {
        Long first = service.createTable(sala.getId(), guest("Ana").token(), "Mesa de Ana").id();

        TableSnapshot second = service.createTable(sala.getId(), guest("Beto").token(), null);

        assertThat(second.id()).isNotEqualTo(first);
        assertThat(second.nombre()).isEqualTo("Mesa 1");
        assertThat(service.table(first, null).nombre()).isEqualTo("Mesa de Ana");
    }

    @Test
    void unnamedTablesTakeTheFirstFreeNumberAmongThoseListed() {
        List<Mesa> old = oldTables("Mesa 1", "Mesa 2", "mesa 3", "Mesa 9");
        service.sit(old.get(0).getId(), "A", guest("Ana").token());
        service.sit(old.get(2).getId(), "A", guest("Beto").token());

        TableSnapshot created = service.createTable(sala.getId(), guest("Caro").token(), "  ");
        assertThat(created.id()).isEqualTo(old.get(1).getId());
        assertThat(created.nombre()).isEqualTo("Mesa 2");

        service.sit(created.id(), "A", guest("Dani").token());
        assertThat(names(service.lobby(null).salas().get(0)))
                .containsExactly("Mesa 1", "Mesa 2", "mesa 3", "Mesa 4");
    }

    @Test
    void listingsLeaveOutBoardsAndHistory() {
        Table table = play(guest("Ana"), guest("Beto"));
        service.shoot(table.mesaId(), table.alpha().token(), new ShotRequest("A1"));

        TableSnapshot inLobby = tableIn(service.lobby(table.alpha().token()).salas().get(0), table);
        assertThat(inLobby.mySeat()).isEqualTo("A");
        assertThat(inLobby.estado()).isEqualTo("IN_PROGRESS");
        assertThat(inLobby.participants()).hasSize(2);
        assertThat(inLobby.privateView()).isNull();
        assertThat(inLobby.spectatorView()).isNull();

        TableSnapshot inRoom = tableIn(service.room(sala.getId(), table.alpha().token()), table);
        assertThat(inRoom.privateView().ownShips()).hasSize(20);
        assertThat(inRoom.privateView().history()).isNull();
        assertThat(inRoom.spectatorView()).isNull();
        assertThat(tableIn(service.room(sala.getId(), null), table).spectatorView()).isNull();

        // The table itself still tells everything.
        assertThat(service.table(table.mesaId(), table.alpha().token()).privateView().history()).hasSize(1);
        assertThat(service.table(table.mesaId(), null).spectatorView().history()).hasSize(1);
    }

    private List<Mesa> oldTables(String... names) {
        return Arrays.stream(names).map(name -> {
            Mesa mesa = new Mesa();
            mesa.setSala(sala);
            mesa.setNombre(name);
            return mesaRepository.save(mesa);
        }).toList();
    }

    private static List<String> names(RoomSnapshot room) {
        return room.mesas().stream().map(TableSnapshot::nombre).toList();
    }

    private static TableSnapshot tableIn(RoomSnapshot room, Table table) {
        return room.mesas().stream().filter(listed -> listed.id().equals(table.mesaId())).findFirst().orElseThrow();
    }
}

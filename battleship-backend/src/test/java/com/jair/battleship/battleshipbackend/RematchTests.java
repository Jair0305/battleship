package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.SessionUser;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.TableSnapshot;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;

class RematchTests extends GameTestSupport {

    @Test
    void aRematchStartsWhenBothAskForIt() {
        Table table = finishedMatch();
        Long finished = match(table).getId();

        TableSnapshot first = service.rematch(table.mesaId(), table.alpha().token());
        assertThat(first.rematchA()).isTrue();
        assertThat(first.partidaId()).isEqualTo(finished);

        TableSnapshot second = service.rematch(table.mesaId(), table.bravo().token());
        assertThat(second.estado()).isEqualTo("PLACING_SHIPS");
        assertThat(second.partidaId()).isNotEqualTo(finished);
        assertThat(second.rematchA()).isFalse();
        assertThat(second.rematchB()).isFalse();
    }

    @Test
    void theVoteOfAFormerRivalDoesNotCountForTheNextOne() {
        Table table = finishedMatch();
        SessionUser caro = guest("Caro");
        service.rematch(table.mesaId(), table.bravo().token());
        service.leaveTable(table.mesaId(), table.bravo().token());

        TableSnapshot seated = service.sit(table.mesaId(), "B", caro.token());
        assertThat(seated.rematchB()).isFalse();
        service.ready(table.mesaId(), table.alpha().token());
        service.ready(table.mesaId(), caro.token());
        service.resign(table.mesaId(), caro.token());

        TableSnapshot asked = service.rematch(table.mesaId(), table.alpha().token());

        assertThat(asked.estado()).as("Caro has not answered").isEqualTo("ABANDONED");
        assertThat(asked.rematchB()).isFalse();
    }

    @Test
    void votesAreForgottenWhenSomebodyStandsUpSitsDownOrVanishes() {
        Table table = finishedMatch();

        service.rematch(table.mesaId(), table.alpha().token());
        assertThat(service.stand(table.mesaId(), table.bravo().token()).rematchA()).isFalse();

        service.sit(table.mesaId(), "B", table.bravo().token());
        service.rematch(table.mesaId(), table.alpha().token());
        lastSeen(table.bravo(), Duration.ofMinutes(3));
        service.releaseAbsentPlayers();
        assertThat(service.table(table.mesaId(), table.alpha().token()).rematchA()).isFalse();
    }

    @Test
    void thereIsNoRematchAgainstAnEmptySeat() {
        Table table = finishedMatch();
        service.leaveTable(table.mesaId(), table.bravo().token());

        assertRejected(HttpStatus.CONFLICT, "Tu rival ya se fue de la mesa.",
                () -> service.rematch(table.mesaId(), table.alpha().token()));
    }

    @Test
    void onePlayerAloneCannotStartTheNextMatchByBeingReady() {
        Table table = finishedMatch();

        TableSnapshot first = service.ready(table.mesaId(), table.alpha().token());
        assertThat(first.estado()).isEqualTo("ABANDONED");
        assertThat(first.rematchA()).isTrue();
        assertThat(first.readyDeadlineAt()).as("nobody loses the seat for not answering").isNull();

        assertThat(service.ready(table.mesaId(), table.bravo().token()).estado()).isEqualTo("PLACING_SHIPS");
    }

    private Table finishedMatch() {
        Table table = play(guest("Ana"), guest("Beto"));
        service.resign(table.mesaId(), table.bravo().token());
        return table;
    }
}

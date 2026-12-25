package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.ChatMessageDto;
import com.jair.battleship.battleshipbackend.models.dto.multiplayer.SessionUser;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import static org.assertj.core.api.Assertions.assertThat;

class ChatTests extends GameTestSupport {

    private static final String OUTSIDE = "Entra a la mesa para escribir.";

    @Test
    void onlyPeopleAtTheTableCanWrite() {
        Table table = seat(guest("Ana"), guest("Beto"));
        SessionUser caro = guest("Caro");
        assertRejected(HttpStatus.FORBIDDEN, OUTSIDE, () -> write(table, caro, "Hola"));

        service.joinTable(table.mesaId(), caro.token());
        assertThat(write(table, caro, "Hola").sender()).isEqualTo("Caro");
        assertThat(write(table, table.alpha(), "Hola").sender()).isEqualTo("Ana");

        service.leaveTable(table.mesaId(), caro.token());
        assertRejected(HttpStatus.FORBIDDEN, OUTSIDE, () -> write(table, caro, "Sigo aquí"));
    }

    @Test
    void theSixthMessageInARowHasToWait() {
        Table table = seat(guest("Ana"), guest("Beto"));
        for (int i = 1; i <= 5; i++) {
            write(table, table.alpha(), "Mensaje " + i);
            assertRejected(HttpStatus.BAD_REQUEST, "Escribe un mensaje.", () -> write(table, table.alpha(), "  "));
        }

        assertRejected(HttpStatus.TOO_MANY_REQUESTS, "Espera unos segundos antes de escribir otra vez.",
                () -> write(table, table.alpha(), "Mensaje 6"));
        write(table, table.bravo(), "Hola");

        assertThat(service.recentMessages(table.mesaId(), table.bravo().token())).hasSize(6);
    }

    @Test
    void aLongMessageIsCutWithoutBreakingAnEmoji() {
        Table table = seat(guest("Ana"), guest("Beto"));

        assertThat(write(table, table.alpha(), "a".repeat(499) + "🚢🚢").content()).isEqualTo("a".repeat(499));
        assertThat(write(table, table.alpha(), "a".repeat(600)).content()).hasSize(500);
    }

    private ChatMessageDto write(Table table, SessionUser author, String text) {
        return service.chat(table.mesaId(), author.token(), new ChatMessageDto(null, text, null, null));
    }
}

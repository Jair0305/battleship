package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.SessionUser;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class NameTests extends GameTestSupport {

    @Test
    void namesKeepTheirAccentsAndTheirAlphabet() {
        for (String name : new String[] {
                "José Peña", "Zoë_99", "Ana-María D.", "Ольга", "محمد", "美咲", "สมชาย", "प्रिया", "김철수"}) {
            assertThat(shown(name)).isEqualTo(name);
        }
    }

    @Test
    void theSameNameIsAlwaysStoredTheSameWay() {
        assertThat(shown("Jose\u0301 Pen\u0303a")).isEqualTo("José Peña").hasSize(9);
        assertThat(shown("  Ana \t\u00A0 María\n")).isEqualTo("Ana María");
    }

    @Test
    void whateverIsNotPartOfANameIsRemoved() {
        assertThat(shown("<b>Ana</b> 🚢 Ruiz!")).isEqualTo("bAnab Ruiz");
        assertThat(shown("A\u200Bn\u202Ea")).isEqualTo("Ana");
        assertThat(shown("a" + "\u0335".repeat(40))).isEqualTo("a" + "\u0335".repeat(3));
    }

    @Test
    void longNamesAreCutBetweenWholeCharacters() {
        assertThat(shown("ñ".repeat(40))).isEqualTo("ñ".repeat(32));
        assertThat(shown("𐐷".repeat(40))).isEqualTo("𐐷".repeat(32));
        // The last letter and its accent are two code points that have no combined form.
        assertThat(shown("a".repeat(31) + "q\u0308")).isEqualTo("a".repeat(31));
        assertThat(shown("a".repeat(31) + " Ruiz")).isEqualTo("a".repeat(31));
    }

    @Test
    void guestsWithoutAUsableNameGetANumber() {
        for (String name : new String[] {null, "", "   ", "🚢", "\u200B", "\u3164"}) {
            assertThat(shown(name)).matches("Invitado \\d{4}");
        }
    }

    @Test
    void tablesFollowTheSameRules() {
        SessionUser ana = guest("Ana");

        assertThat(service.createTable(sala.getId(), ana.token(), " Peña  de Íñigo ").nombre()).isEqualTo("Peña de Íñigo");
        assertThat(service.createTable(sala.getId(), ana.token(), "\u3164").nombre()).isEqualTo("Mesa 1");
    }

    /** Read back from the database, where the column has its own limit. */
    private String shown(String typed) {
        return service.currentSession(service.createGuest(typed).token()).displayName();
    }
}

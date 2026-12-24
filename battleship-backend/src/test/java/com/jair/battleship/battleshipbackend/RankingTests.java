package com.jair.battleship.battleshipbackend;

import com.jair.battleship.battleshipbackend.models.entities.Usuario;
import com.jair.battleship.battleshipbackend.services.RankingService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.messaging.MessageHandler;
import org.springframework.messaging.SubscribableChannel;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.assertj.core.api.Assertions.assertThat;

class RankingTests extends GameTestSupport {

    @Autowired
    private RankingService ranking;
    @Autowired
    @Qualifier("brokerChannel")
    private SubscribableChannel broker;

    @Test
    void itHasTheFirstFiftyAccountsThatFinishedAMatch() {
        for (int i = 1; i <= 51; i++) {
            played("cuenta" + i, 1200 + i, 1);
        }
        played("bruno", 1300, 4);
        played("alba", 1300, 4);
        played("caro", 1300, 2);
        account("nueva");

        List<Map<String, Object>> rows = ranking.obtenerRanking("historico");

        assertThat(rows).hasSize(50);
        assertThat(rows).extracting(row -> row.get("rank")).startsWith(1, 2, 3, 4).endsWith(50);
        assertThat(rows).extracting(row -> row.get("nombre"))
                .startsWith("alba", "bruno", "caro", "cuenta51")
                .doesNotContain("nueva", "cuenta1");
    }

    @Test
    void aMatchBetweenAccountsSendsItWithTheNewRatings() {
        Table table = play(account("ana"), account("beto"));
        List<String> sent = new CopyOnWriteArrayList<>();
        MessageHandler listener = message -> {
            if ("/topic/ranking/historico".equals(SimpMessageHeaderAccessor.getDestination(message.getHeaders()))) {
                sent.add(new String((byte[]) message.getPayload(), StandardCharsets.UTF_8));
            }
        };

        broker.subscribe(listener);
        try {
            service.resign(table.mesaId(), table.alpha().token());
        } finally {
            broker.unsubscribe(listener);
        }

        assertThat(sent).hasSize(1);
        assertThat(sent.get(0)).containsSubsequence("\"beto\"", "\"ana\"");
    }

    private void played(String username, int rating, int wins) {
        Usuario usuario = new Usuario();
        usuario.setUsername(username);
        usuario.setPasswordHash("test");
        usuario.setRating(rating);
        usuario.setGamesPlayed(4);
        usuario.setWins(wins);
        usuarioRepository.save(usuario);
    }
}

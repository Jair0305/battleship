package com.jair.battleship.battleshipbackend.repositories;

import com.jair.battleship.battleshipbackend.models.entities.Participacion;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.Set;

public interface ParticipacionRepository extends JpaRepository<Participacion, Long> {
    List<Participacion> findByPartidaId(Long partidaId);

    @EntityGraph(attributePaths = "jugador")
    List<Participacion> findByPartidaIdOrderByOrdenAsc(Long partidaId);

    Optional<Participacion> findByPartidaIdAndJugadorId(Long partidaId, Long jugadorId);

    /**
     * Who played the last match of this session. Only their tokens: reading the match would also read its table,
     * and a table read before it is locked keeps whoever has just left it.
     */
    @Query("""
            select played.jugador.sessionToken from Participacion played
            where played.partida.id = (
                select max(own.partida.id) from Participacion own where own.jugador.sessionToken = :token)
            """)
    Set<String> findTokensOfLastMatch(@Param("token") String token);

    long countByPartidaId(Long partidaId);
}
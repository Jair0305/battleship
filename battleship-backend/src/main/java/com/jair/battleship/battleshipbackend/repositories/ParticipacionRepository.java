package com.jair.battleship.battleshipbackend.repositories;

import com.jair.battleship.battleshipbackend.models.entities.Participacion;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ParticipacionRepository extends JpaRepository<Participacion, Long> {
    List<Participacion> findByPartidaId(Long partidaId);

    @EntityGraph(attributePaths = "jugador")
    List<Participacion> findByPartidaIdOrderByOrdenAsc(Long partidaId);

    Optional<Participacion> findByPartidaIdAndJugadorId(Long partidaId, Long jugadorId);

    /** The last match this session played. */
    Optional<Participacion> findFirstByJugadorSessionTokenOrderByIdDesc(String sessionToken);

    long countByPartidaId(Long partidaId);
}
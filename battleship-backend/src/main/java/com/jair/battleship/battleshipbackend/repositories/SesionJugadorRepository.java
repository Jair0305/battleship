package com.jair.battleship.battleshipbackend.repositories;

import com.jair.battleship.battleshipbackend.models.entities.SesionJugador;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface SesionJugadorRepository extends JpaRepository<SesionJugador, Long> {
    Optional<SesionJugador> findByToken(String token);

    boolean existsByTokenAndLastSeenAtGreaterThanEqual(String token, Instant since);

    /** Most recent first. An account counts once, by its latest session; every guest is somebody else. */
    @Query("""
            select s from SesionJugador s
            left join fetch s.usuario
            where s.lastSeenAt >= :since
              and not exists (
                select newer.id from SesionJugador newer
                where newer.usuario = s.usuario
                  and (newer.lastSeenAt > s.lastSeenAt
                    or (newer.lastSeenAt = s.lastSeenAt and newer.id > s.id)))
            order by s.lastSeenAt desc, s.id desc
            """)
    List<SesionJugador> findOnline(@Param("since") Instant since, Limit limit);

    @Modifying
    @Query("update SesionJugador s set s.lastSeenAt = :now where s.id = :id")
    void markSeen(@Param("id") Long id, @Param("now") Instant now);
}

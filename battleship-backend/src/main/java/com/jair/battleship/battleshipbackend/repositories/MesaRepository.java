package com.jair.battleship.battleshipbackend.repositories;

import com.jair.battleship.battleshipbackend.models.entities.Mesa;
import com.jair.battleship.battleshipbackend.models.enums.EstadoPartida;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface MesaRepository extends JpaRepository<Mesa, Long> {
    List<Mesa> findBySalaIdOrderByIdAsc(Long salaId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select m from Mesa m where m.id = :id")
    Optional<Mesa> findByIdForUpdate(@Param("id") Long id);

    /** Tables where this session has a seat, oldest first. */
    @Query("""
            select m.id from Mesa m
            left join m.seatA a
            left join m.seatB b
            where a.sessionToken = :token or b.sessionToken = :token
            order by m.id
            """)
    List<Long> findIdsBySeatedToken(@Param("token") String token);

    /** Tables with a seat taken by somebody who has not been seen since then. */
    @Query("""
            select distinct m.id from Mesa m, Jugador seated
            where (m.seatA = seated or m.seatB = seated)
              and not exists (
                select s.id from SesionJugador s
                where s.token = seated.sessionToken and s.lastSeenAt >= :since)
            order by m.id
            """)
    List<Long> findIdsWithAbsentPlayers(@Param("since") Instant since);

    /** Tables where a countdown ran out, or with a match that lost a player. */
    @Query("""
            select distinct m.id from Mesa m
            left join Partida p on p.mesa = m and p.estado in :active
            where m.readyDeadlineAt <= :now
               or (p.id is not null and (
                    m.seatA is null or m.seatB is null
                    or p.turnDeadlineAt <= :now
                    or (p.turnDeadlineAt is null and (p.placementDeadlineAt is null or p.placementDeadlineAt <= :now))))
            order by m.id
            """)
    List<Long> findIdsToSettle(@Param("active") Collection<EstadoPartida> active, @Param("now") Instant now);

    /** People watching these tables: seen recently and not seated anywhere. Tables without any are left out. */
    @Query("""
            select m.id as mesaId, count(s.id) as total
            from Mesa m
            join m.spectatorSessionIds viewer
            join SesionJugador s on s.id = viewer
            where m.id in :mesaIds
              and s.lastSeenAt >= :since
              and not exists (
                select other.id from Mesa other, Jugador seated
                where seated.sessionToken = s.token
                  and (other.seatA = seated or other.seatB = seated))
            group by m.id
            """)
    List<SpectatorCount> countSpectators(@Param("mesaIds") Collection<Long> mesaIds, @Param("since") Instant since);

    interface SpectatorCount {
        Long getMesaId();

        Long getTotal();
    }
}

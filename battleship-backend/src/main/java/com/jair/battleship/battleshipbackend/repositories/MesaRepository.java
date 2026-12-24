package com.jair.battleship.battleshipbackend.repositories;

import com.jair.battleship.battleshipbackend.models.entities.Mesa;
import com.jair.battleship.battleshipbackend.models.entities.Sala;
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

    /** Tables this session entered, seated or not, oldest first. */
    @Query("""
            select m.id from Mesa m
            left join m.seatA a
            left join m.seatB b
            where a.sessionToken = :token or b.sessionToken = :token
               or :sessionId member of m.spectatorSessionIds
            order by m.id
            """)
    List<Long> findIdsByVisitor(@Param("token") String token, @Param("sessionId") Long sessionId);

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

    /** Tables where somebody present waits alone for a rival, oldest first. Looking at a result is not waiting. */
    @Query("""
            select m.id from Mesa m, Jugador waiting
            where ((m.seatA = waiting and m.seatB is null) or (m.seatB = waiting and m.seatA is null))
              and exists (
                select s.id from SesionJugador s
                where s.token = waiting.sessionToken and s.lastSeenAt >= :since)
              and not exists (select p.id from Partida p where p.mesa = m and p.estado in :active)
              and m.estado not in :finished
            order by m.id
            """)
    List<Long> findIdsWaitingForRival(@Param("active") Collection<EstadoPartida> active,
            @Param("finished") Collection<EstadoPartida> finished, @Param("since") Instant since);

    /** Tables without players or a running match, oldest first. */
    @Query("""
            select m.id from Mesa m
            where m.sala in :salas and m.seatA is null and m.seatB is null
              and not exists (select p.id from Partida p where p.mesa = m and p.estado in :active)
            order by m.id
            """)
    List<Long> findEmptyIds(@Param("salas") Collection<Sala> salas, @Param("active") Collection<EstadoPartida> active);

    /** What a room lists: the tables in use and the oldest empty one, so there is always somewhere to go. */
    @Query("""
            select m from Mesa m
            left join fetch m.seatA a left join fetch a.usuario
            left join fetch m.seatB b left join fetch b.usuario
            where m.sala = :sala
              and (m.seatA is not null or m.seatB is not null
                or exists (select p.id from Partida p where p.mesa = m and p.estado in :active)
                or m.id = (
                    select min(e.id) from Mesa e
                    where e.sala = :sala and e.seatA is null and e.seatB is null
                      and not exists (select q.id from Partida q where q.mesa = e and q.estado in :active)))
            order by m.id
            """)
    List<Mesa> findListed(@Param("sala") Sala sala, @Param("active") Collection<EstadoPartida> active);

    /** Who is watching these tables: people seen since then and not seated anywhere. */
    @Query("""
            select m.id as mesaId, s.id as sessionId
            from Mesa m
            join m.spectatorSessionIds viewer
            join SesionJugador s on s.id = viewer
            where m.id in :mesaIds
              and s.lastSeenAt >= :since
              and not exists (
                select other.id from Mesa other, Jugador seated
                where seated.sessionToken = s.token
                  and (other.seatA = seated or other.seatB = seated))
            """)
    List<Spectator> findSpectators(@Param("mesaIds") Collection<Long> mesaIds, @Param("since") Instant since);

    interface Spectator {
        Long getMesaId();

        Long getSessionId();
    }
}

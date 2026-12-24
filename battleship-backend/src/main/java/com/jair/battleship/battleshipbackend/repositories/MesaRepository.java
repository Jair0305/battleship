package com.jair.battleship.battleshipbackend.repositories;

import com.jair.battleship.battleshipbackend.models.entities.Mesa;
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

    List<Mesa> findByReadyDeadlineAtBefore(Instant deadline);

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

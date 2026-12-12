package com.jair.battleship.battleshipbackend.services;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.ChatMessageDto;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.ArrayDeque;
import java.util.List;
import java.util.Set;

/** Bridges the gap between joining a table and subscribing to its live chat. */
@Component
class RecentTableChat {
    private record Delivery(Long tableId, Set<Long> audience, ChatMessageDto message) {}
    private final ArrayDeque<Delivery> recent = new ArrayDeque<>();

    synchronized void remember(Long tableId, Set<Long> audience, ChatMessageDto message) {
        if (recent.size() >= 512) recent.removeFirst();
        recent.addLast(new Delivery(tableId, Set.copyOf(audience), message));
    }

    synchronized List<ChatMessageDto> forViewer(Long tableId, Long sessionId) {
        expire();
        var messages = recent.stream()
                .filter(item -> item.tableId().equals(tableId) && item.audience().contains(sessionId))
                .map(Delivery::message).toList();
        return messages.subList(Math.max(0, messages.size() - 50), messages.size());
    }

    @Scheduled(fixedDelay = 30_000)
    synchronized void expire() {
        Instant cutoff = Instant.now().minusSeconds(90);
        recent.removeIf(item -> item.message().receivedAt().isBefore(cutoff));
    }
}

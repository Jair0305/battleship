package com.jair.battleship.battleshipbackend.services;

import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Messages for open clients. They leave once the change is committed, because clients answer by reading it again, and
 * only one per topic and transaction. A change that is rolled back sends nothing.
 */
@Component
class LiveUpdates {

    private final SimpMessagingTemplate messages;

    LiveUpdates(SimpMessagingTemplate messages) {
        this.messages = messages;
    }

    void send(String topic, Object payload) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            messages.convertAndSend(topic, payload);
            return;
        }
        TransactionSynchronizationManager.getSynchronizations().stream()
                .filter(Outbox.class::isInstance)
                .map(Outbox.class::cast)
                .findFirst()
                .orElseGet(this::openOutbox)
                .pending.put(topic, payload);
    }

    private Outbox openOutbox() {
        Outbox outbox = new Outbox();
        TransactionSynchronizationManager.registerSynchronization(outbox);
        return outbox;
    }

    private final class Outbox implements TransactionSynchronization {
        private final Map<String, Object> pending = new LinkedHashMap<>();

        @Override
        public void afterCommit() {
            pending.forEach((topic, payload) -> messages.convertAndSend(topic, payload));
        }
    }
}

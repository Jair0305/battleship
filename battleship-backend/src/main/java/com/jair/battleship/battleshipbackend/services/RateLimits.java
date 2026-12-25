package com.jair.battleship.battleshipbackend.services;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * How often one session or address may do something. Kept in memory: there is a single server, and nothing is lost if
 * a restart forgets it.
 */
@Component
public class RateLimits {

    static final int MAX_KEYS = 10_000;
    private static final Duration MINUTE = Duration.ofMinutes(1);
    private static final Duration CHAT_WINDOW = Duration.ofSeconds(10);
    private static final int CHAT_MESSAGES = 5;
    private static final String TOO_MANY = "Demasiados intentos. Espera un minuto y vuelve a probar.";

    private final int tables;
    private final int logins;
    private final int identities;
    private final Clock clock;
    /** When each key was used lately. If there are too many, the one idle for longest makes room. */
    private final Map<String, Deque<Instant>> uses = new LinkedHashMap<>(16, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, Deque<Instant>> eldest) {
            return size() > MAX_KEYS;
        }
    };

    @Autowired
    public RateLimits(@Value("${app.limits.tables-per-minute:20}") int tables,
            @Value("${app.limits.logins-per-minute:20}") int logins,
            @Value("${app.limits.identities-per-minute:20}") int identities) {
        this(tables, logins, identities, Clock.systemUTC());
    }

    RateLimits(int tables, int logins, int identities, Clock clock) {
        if (Math.min(tables, Math.min(logins, identities)) < 1) {
            throw new IllegalArgumentException("Every app.limits value must be at least 1");
        }
        this.tables = tables;
        this.logins = logins;
        this.identities = identities;
        this.clock = clock;
    }

    /** Creating a table or asking for a quick match. */
    public void openTable(Long sessionId) {
        use("table:" + sessionId, tables, MINUTE, TOO_MANY);
    }

    public void login(String address) {
        use("login:" + address, logins, MINUTE, TOO_MANY);
    }

    /** Registering or coming in as a guest. */
    public void newIdentity(String address) {
        use("identity:" + address, identities, MINUTE, TOO_MANY);
    }

    public void chat(Long sessionId) {
        use("chat:" + sessionId, CHAT_MESSAGES, CHAT_WINDOW, "Espera unos segundos antes de escribir otra vez.");
    }

    /** Refused attempts do not count, so waiting for the window to pass is always enough. */
    private void use(String key, int limit, Duration window, String message) {
        Instant now = clock.instant();
        synchronized (uses) {
            Deque<Instant> recent = uses.computeIfAbsent(key, unused -> new ArrayDeque<>());
            while (!recent.isEmpty() && !recent.peekFirst().isAfter(now.minus(window))) {
                recent.removeFirst();
            }
            if (recent.size() >= limit) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, message);
            }
            recent.addLast(now);
        }
    }

    @Scheduled(fixedDelay = 60_000)
    void forgetIdleKeys() {
        Instant oldest = clock.instant().minus(MINUTE);
        synchronized (uses) {
            uses.values().removeIf(recent -> recent.isEmpty() || !recent.peekLast().isAfter(oldest));
        }
    }

    int trackedKeys() {
        synchronized (uses) {
            return uses.size();
        }
    }
}

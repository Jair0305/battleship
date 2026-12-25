package com.jair.battleship.battleshipbackend.services;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.catchThrowableOfType;

class RateLimitsTests {

    private final AdjustableClock clock = new AdjustableClock();
    private final RateLimits limits = new RateLimits(3, 2, 2, clock);

    @Test
    void theLimitAppliesToAnyMinuteAndNotOnlyToTheFirst() {
        limits.openTable(1L);
        clock.advance(Duration.ofSeconds(40));
        limits.openTable(1L);
        limits.openTable(1L);
        assertRefused(() -> limits.openTable(1L), "Demasiados intentos. Espera un minuto y vuelve a probar.");

        clock.advance(Duration.ofSeconds(20));
        limits.openTable(1L);
        assertRefused(() -> limits.openTable(1L), "Demasiados intentos. Espera un minuto y vuelve a probar.");

        clock.advance(Duration.ofSeconds(40));
        limits.openTable(1L);
        limits.openTable(1L);
    }

    @Test
    void everyPersonAndEveryActionHasItsOwnCount() {
        limits.login("a");
        limits.login("a");
        assertRefused(() -> limits.login("a"), "Demasiados intentos. Espera un minuto y vuelve a probar.");

        limits.login("b");
        limits.newIdentity("a");
        limits.newIdentity("a");
        assertRefused(() -> limits.newIdentity("a"), "Demasiados intentos. Espera un minuto y vuelve a probar.");
    }

    @Test
    void chatAllowsFiveMessagesEveryTenSeconds() {
        for (int i = 0; i < 5; i++) {
            limits.chat(1L);
            clock.advance(Duration.ofSeconds(1));
        }
        assertRefused(() -> limits.chat(1L), "Espera unos segundos antes de escribir otra vez.");
        limits.chat(2L);

        clock.advance(Duration.ofSeconds(5));
        limits.chat(1L);
        assertRefused(() -> limits.chat(1L), "Espera unos segundos antes de escribir otra vez.");
    }

    @Test
    void memoryStaysBounded() {
        for (long session = 0; session < RateLimits.MAX_KEYS + 500; session++) {
            limits.openTable(session);
        }
        assertThat(limits.trackedKeys()).isEqualTo(RateLimits.MAX_KEYS);

        clock.advance(Duration.ofSeconds(30));
        limits.openTable(1L);
        clock.advance(Duration.ofSeconds(30));
        limits.forgetIdleKeys();
        assertThat(limits.trackedKeys()).isEqualTo(1);
    }

    @Test
    void aLimitOfZeroWouldLockEverybodyOut() {
        assertThatThrownBy(() -> new RateLimits(20, 0, 20, clock)).isInstanceOf(IllegalArgumentException.class);
    }

    private static void assertRefused(Runnable action, String message) {
        ResponseStatusException error = catchThrowableOfType(ResponseStatusException.class, action::run);
        assertThat(error).isNotNull();
        assertThat(error.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
        assertThat(error.getReason()).isEqualTo(message);
    }

    private static final class AdjustableClock extends Clock {
        private Instant now = Instant.parse("2026-01-01T00:00:00Z");

        void advance(Duration time) {
            now = now.plus(time);
        }

        @Override
        public Instant instant() {
            return now;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }
    }
}

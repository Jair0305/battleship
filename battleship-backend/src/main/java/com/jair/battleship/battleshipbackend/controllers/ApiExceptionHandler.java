package com.jair.battleship.battleshipbackend.controllers;

import com.jair.battleship.battleshipbackend.models.dto.multiplayer.ErrorResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.TypeMismatchException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.DisconnectedClientHelper;

import java.time.Instant;

/** People read these messages, so the technical detail only goes to the log. */
@Slf4j
@RestControllerAdvice
public class ApiExceptionHandler {

    private static final String FAILED = "No se pudo completar la acción.";
    private static final String INVALID = "Los datos enviados no son válidos.";

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ErrorResponse> rejected(ResponseStatusException ex) {
        return answer(ex.getStatusCode(), ex.getReason() == null ? FAILED : ex.getReason());
    }

    @ExceptionHandler(MissingRequestHeaderException.class)
    public ResponseEntity<ErrorResponse> missingHeader(MissingRequestHeaderException ex) {
        return "X-Session-Token".equalsIgnoreCase(ex.getHeaderName())
                ? answer(HttpStatus.UNAUTHORIZED, "Inicia sesión para continuar.")
                : answer(HttpStatus.BAD_REQUEST, INVALID);
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, TypeMismatchException.class})
    public ResponseEntity<ErrorResponse> invalid(Exception ex) {
        return answer(HttpStatus.BAD_REQUEST, INVALID);
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ErrorResponse> conflict(DataIntegrityViolationException ex) {
        log.warn("The database rejected a change", ex);
        return answer(HttpStatus.CONFLICT, "Ese cambio choca con otro más reciente. Inténtalo de nuevo.");
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> unexpected(Exception ex) {
        if (ex instanceof org.springframework.web.ErrorResponse known) {
            // Unknown address, wrong method and the like: Spring has the right code, but its text is technical.
            String message = known.getStatusCode().isSameCodeAs(HttpStatus.BAD_REQUEST) ? INVALID : FAILED;
            return answer(known.getStatusCode(), known.getHeaders(), message);
        }
        if (DisconnectedClientHelper.isClientDisconnectedException(ex)) {
            return null;
        }
        log.error("Unexpected error", ex);
        return answer(HttpStatus.INTERNAL_SERVER_ERROR, FAILED);
    }

    private static ResponseEntity<ErrorResponse> answer(HttpStatusCode code, String message) {
        return answer(code, HttpHeaders.EMPTY, message);
    }

    private static ResponseEntity<ErrorResponse> answer(HttpStatusCode code, HttpHeaders headers, String message) {
        return ResponseEntity.status(code).headers(headers)
                .body(new ErrorResponse(message, code.value(), Instant.now()));
    }
}

package com.jair.battleship.battleshipbackend.services;

import java.text.BreakIterator;
import java.text.Normalizer;
import java.util.Locale;

/** Names people type for themselves or for a table, in any alphabet. */
final class DisplayNames {

    private static final int MAX_LENGTH = 32;
    private static final String SPACES = "[\\s\\p{Z}]+";
    /** The four at the end count as letters but are blank. */
    private static final String NOT_ALLOWED = "[^\\p{L}\\p{M}\\p{Nd} _.-]|[\\u115F\\u1160\\u3164\\uFFA0]";
    /** Dozens of accents on one letter would cover the lines around it. */
    private static final String STACKED_ACCENTS = "(\\p{M}{3})\\p{M}+";

    private DisplayNames() {
    }

    /** The name as it will be shown, or an empty text if nothing usable is left. */
    static String clean(String typed) {
        if (typed == null) {
            return "";
        }
        String allowed = typed.replaceAll(SPACES, " ").replaceAll(NOT_ALLOWED, "");
        String name = Normalizer.normalize(allowed, Normalizer.Form.NFC)
                .replaceAll(STACKED_ACCENTS, "$1")
                .replaceAll(SPACES, " ")
                .trim();
        return shorten(name).trim();
    }

    /** Cuts between whole characters: never inside an accented letter or one that takes two code units. */
    private static String shorten(String name) {
        BreakIterator characters = BreakIterator.getCharacterInstance(Locale.ROOT);
        characters.setText(name);
        int end = 0;
        for (int next = characters.next();
                next != BreakIterator.DONE && name.codePointCount(0, next) <= MAX_LENGTH;
                next = characters.next()) {
            end = next;
        }
        return name.substring(0, end);
    }
}

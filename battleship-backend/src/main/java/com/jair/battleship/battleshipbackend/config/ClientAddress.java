package com.jair.battleship.battleshipbackend.config;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.stereotype.Component;

import java.math.BigInteger;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.Arrays;
import java.util.Collections;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * Where a request comes from, for limits that count by address.
 *
 * <p>In production it goes through Cloudflare, Caddy and the Nginx container. X-Real-IP does not help there: Nginx sees
 * the same Docker address for everybody. X-Forwarded-For does: Caddy writes who connected to the server and Nginx adds
 * itself, so the last public address is real, while anything before it may have been made up by the client. When that
 * address belongs to Cloudflare, and only then, CF-Connecting-IP is the person behind it.
 */
@Component
public class ClientAddress {

    private static final String BYTE = "(25[0-5]|2[0-4]\\d|1\\d\\d|\\d{1,2})";
    private static final Pattern LITERAL = Pattern.compile(
            BYTE + "(\\." + BYTE + "){3}|[0-9a-fA-F.]*:[0-9a-fA-F:.]*");
    /** Private IPv6 networks, like the ones Docker uses. */
    private static final Range UNIQUE_LOCAL = Range.of("fc00::/7");
    /** From cloudflare.com/ips. A range missing here only means that its visitors share one limit. */
    private static final List<Range> CLOUDFLARE = Stream.of(
            "173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22", "141.101.64.0/18",
            "108.162.192.0/18", "190.93.240.0/20", "188.114.96.0/20", "197.234.240.0/22", "198.41.128.0/17",
            "162.158.0.0/15", "104.16.0.0/13", "104.24.0.0/14", "172.64.0.0/13", "131.0.72.0/22",
            "2400:cb00::/32", "2606:4700::/32", "2803:f800::/32", "2405:b500::/32", "2405:8100::/32",
            "2a06:98c0::/29", "2c0f:f248::/32").map(Range::of).toList();

    public String of(HttpServletRequest request) {
        InetAddress peer = parse(request.getRemoteAddr()).orElseThrow();
        // Only our own proxies reach us from a private address. Anybody else could write whatever they want.
        return key(isPrivate(peer) ? behindProxies(request).orElse(peer) : peer);
    }

    private static Optional<InetAddress> behindProxies(HttpServletRequest request) {
        List<String> hops = Collections.list(request.getHeaders("X-Forwarded-For")).stream()
                .flatMap(header -> Arrays.stream(header.split(",")))
                .toList();
        for (String hop : hops.reversed()) {
            Optional<InetAddress> address = parse(hop.trim());
            if (address.isEmpty()) {
                return Optional.empty();
            }
            if (!isPrivate(address.get())) {
                boolean cloudflare = CLOUDFLARE.stream().anyMatch(range -> range.contains(address.get()));
                return cloudflare ? parse(request.getHeader("CF-Connecting-IP")).or(() -> address) : address;
            }
        }
        return Optional.empty();
    }

    /** Accepts addresses only. A name would send the server to look up whatever a client wrote. */
    private static Optional<InetAddress> parse(String text) {
        if (text == null || !LITERAL.matcher(text).matches()) {
            return Optional.empty();
        }
        try {
            return Optional.of(InetAddress.getByName(text));
        } catch (UnknownHostException e) {
            return Optional.empty();
        }
    }

    private static boolean isPrivate(InetAddress address) {
        return address.isLoopbackAddress() || address.isSiteLocalAddress() || address.isLinkLocalAddress()
                || UNIQUE_LOCAL.contains(address);
    }

    /** One connection usually owns a whole /64 of IPv6 addresses, so they count together. */
    private static String key(InetAddress address) {
        byte[] bytes = address.getAddress();
        return bytes.length == 16 ? HexFormat.of().formatHex(bytes, 0, 8) : address.getHostAddress();
    }

    private record Range(InetAddress network, int bits) {

        static Range of(String cidr) {
            String[] parts = cidr.split("/");
            return new Range(parse(parts[0]).orElseThrow(), Integer.parseInt(parts[1]));
        }

        boolean contains(InetAddress address) {
            byte[] mine = network.getAddress();
            byte[] other = address.getAddress();
            return mine.length == other.length
                    && new BigInteger(1, mine).xor(new BigInteger(1, other)).bitLength() <= mine.length * 8 - bits;
        }
    }
}

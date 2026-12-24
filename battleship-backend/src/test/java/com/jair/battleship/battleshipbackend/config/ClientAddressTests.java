package com.jair.battleship.battleshipbackend.config;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;

class ClientAddressTests {

    private static final String NGINX = "172.18.0.4";
    private static final String GATEWAY = "172.18.0.1";
    private static final String CLOUDFLARE = "104.22.7.9";

    private final ClientAddress clientAddress = new ClientAddress();

    @Test
    void behindCloudflareItIsTheVisitor() {
        assertThat(address(NGINX, "203.0.113.7", CLOUDFLARE + ", " + GATEWAY)).isEqualTo("203.0.113.7");
        assertThat(address(NGINX, "203.0.113.7", "2606:4700:10::1, " + GATEWAY)).isEqualTo("203.0.113.7");
    }

    @Test
    void whoeverSkipsCloudflareCannotPretendToBeSomebodyElse() {
        assertThat(address(NGINX, "203.0.113.7", "198.51.100.9, " + GATEWAY)).isEqualTo("198.51.100.9");
        assertThat(address(NGINX, null, "203.0.113.7, 198.51.100.9, " + GATEWAY)).isEqualTo("198.51.100.9");
        assertThat(address(NGINX, null, "203.0.113.7", "198.51.100.9, " + GATEWAY)).isEqualTo("198.51.100.9");
    }

    @Test
    void withoutOurProxiesHeadersMeanNothing() {
        assertThat(address("198.51.100.9", "203.0.113.7", CLOUDFLARE)).isEqualTo("198.51.100.9");
    }

    @Test
    void whatIsNotAnAddressIsIgnored() {
        assertThat(address("127.0.0.1", null)).isEqualTo("127.0.0.1");
        assertThat(address(NGINX, null, "example.com, " + GATEWAY)).isEqualTo(NGINX);
        assertThat(address(NGINX, null, "999.1.1.1")).isEqualTo(NGINX);
        assertThat(address(NGINX, null, "::::, " + GATEWAY)).isEqualTo(NGINX);
        assertThat(address(NGINX, "example.com", CLOUDFLARE)).isEqualTo(CLOUDFLARE);
        assertThat(address(NGINX, null, CLOUDFLARE)).isEqualTo(CLOUDFLARE);
    }

    @Test
    void anIpv6ConnectionCountsOnceForAllItsAddresses() {
        String one = address(NGINX, "2001:db8:1:2::10", CLOUDFLARE);

        assertThat(address(NGINX, "2001:db8:1:2:ffff:ffff:ffff:1", CLOUDFLARE)).isEqualTo(one);
        assertThat(address(NGINX, "2001:db8:1:3::10", CLOUDFLARE)).isNotEqualTo(one);
        assertThat(address("fd00::4", "2001:db8:1:2::10", CLOUDFLARE)).as("Docker over IPv6").isEqualTo(one);
        assertThat(address(NGINX, "::ffff:203.0.113.7", CLOUDFLARE)).isEqualTo("203.0.113.7");
    }

    private String address(String peer, String visitor, String... forwarded) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr(peer);
        // What Nginx sends in production: the same address for everybody.
        request.addHeader("X-Real-IP", GATEWAY);
        if (visitor != null) {
            request.addHeader("CF-Connecting-IP", visitor);
        }
        for (String header : forwarded) {
            request.addHeader("X-Forwarded-For", header);
        }
        return clientAddress.of(request);
    }
}

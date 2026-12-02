package com.phoenix.combat.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/**
 * Enforces optional shared-secret authentication (`COMBAT_ENGINE_TOKEN` -> `X-Combat-Token`)
 * on combat simulation requests using constant-time comparison.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class CombatAuthFilter extends OncePerRequestFilter {

    @Value("${COMBAT_ENGINE_TOKEN:}")
    private String expectedToken;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            filterChain.doFilter(request, response);
            return;
        }
        String uri = request.getRequestURI();
        String configured = expectedToken == null ? "" : expectedToken.trim();
        if (!configured.isEmpty() && uri.startsWith("/api/v1/combat/simulate")) {
            String provided = request.getHeader("X-Combat-Token");
            byte[] expectedBytes = configured.getBytes(StandardCharsets.UTF_8);
            byte[] providedBytes = (provided == null ? "" : provided).getBytes(StandardCharsets.UTF_8);
            if (!MessageDigest.isEqual(expectedBytes, providedBytes)) {
                response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                response.setContentType("application/json");
                response.getWriter().write("{\"error\":\"Unauthorized combat token\"}");
                return;
            }
        }
        filterChain.doFilter(request, response);
    }
}

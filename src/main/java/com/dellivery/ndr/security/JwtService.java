package com.dellivery.ndr.security;

import com.dellivery.ndr.dto.AuthUserDto;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Date;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class JwtService {

    private final SecretKey signingKey;
    private final long expirationSeconds;

    public JwtService(
        @Value("${app.jwt.secret}") String secret,
        @Value("${app.jwt.expiration-seconds:604800}") long expirationSeconds
    ) {
        this.signingKey = deriveKey(secret);
        this.expirationSeconds = expirationSeconds;
    }

    private SecretKey deriveKey(String rawSecret) {
        try {
            byte[] bytes = rawSecret.getBytes(StandardCharsets.UTF_8);
            if (bytes.length < 32) {
                MessageDigest md = MessageDigest.getInstance("SHA-256");
                bytes = md.digest(bytes);
            }
            return Keys.hmacShaKeyFor(bytes);
        } catch (Exception e) {
            throw new IllegalStateException("Unable to initialize JWT signing key", e);
        }
    }

    public String generateToken(AuthUserDto user) {
        Instant now = Instant.now();
        Instant exp = now.plusSeconds(expirationSeconds);
        return Jwts.builder()
            .subject(user.sub())
            .claim("email", user.email())
            .claim("name", user.name())
            .claim("role", user.role())
            .issuedAt(Date.from(now))
            .expiration(Date.from(exp))
            .signWith(signingKey)
            .compact();
    }

    public AuthUserDto parseToken(String token) {
        try {
            Claims claims = Jwts.parser()
                .verifyWith(signingKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();

            String sub = claims.getSubject();
            String email = claims.get("email", String.class);
            String name = claims.get("name", String.class);
            String role = claims.get("role", String.class);
            if (sub == null || email == null) {
                return null;
            }
            return new AuthUserDto(sub, email, name != null ? name : email, role != null ? role : "operator");
        } catch (JwtException | IllegalArgumentException ex) {
            return null;
        }
    }
}

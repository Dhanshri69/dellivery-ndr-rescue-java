package com.dellivery.ndr.controller;

import com.dellivery.ndr.dto.AuthUserDto;
import com.dellivery.ndr.dto.LoginRequest;
import com.dellivery.ndr.entity.User;
import com.dellivery.ndr.exception.ApiException;
import com.dellivery.ndr.repository.UserRepository;
import com.dellivery.ndr.security.JwtService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
@Tag(name = "Authentication", description = "JWT Login, session check, and logout")
public class AuthController {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthController(
        UserRepository userRepository,
        PasswordEncoder passwordEncoder,
        JwtService jwtService
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @PostMapping("/login")
    @Operation(summary = "Authenticate operator/admin and issue JWT bearer token")
    public Map<String, Object> login(@Valid @RequestBody LoginRequest request) {
        User user = userRepository.findByEmailIgnoreCase(request.email().trim())
            .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED,
                "Invalid credentials. Use the demo operator credentials shown below."));

        if (!user.isActive() || !passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED,
                "Invalid credentials. Use the demo operator credentials shown below.");
        }

        AuthUserDto dto = new AuthUserDto(
            user.getId(),
            user.getEmail(),
            user.getFullName(),
            user.getRole().toLowerCase()
        );
        String token = jwtService.generateToken(dto);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("token", token);
        res.put("user", dto);
        return res;
    }

    @GetMapping("/me")
    @Operation(summary = "Return currently authenticated operator profile")
    public Map<String, Object> me() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof AuthUserDto user)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Not signed in.");
        }
        return Map.of("user", user);
    }

    @PostMapping("/logout")
    @Operation(summary = "Stateless logout acknowledgement")
    public Map<String, Object> logout() {
        SecurityContextHolder.clearContext();
        return Map.of("success", true, "message", "Signed out successfully.");
    }
}

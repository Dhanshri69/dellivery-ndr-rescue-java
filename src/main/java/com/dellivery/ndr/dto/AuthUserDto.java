package com.dellivery.ndr.dto;

public record AuthUserDto(
    String sub,
    String email,
    String name,
    String role
) {}

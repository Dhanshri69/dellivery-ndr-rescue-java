package com.dellivery.ndr.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AddressUpdateRequest(
    @NotBlank(message = "Address is required.")
    @Size(min = 10, max = 500, message = "Address must be at least 10 characters long.")
    String address
) {}

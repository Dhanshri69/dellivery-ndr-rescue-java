package com.dellivery.ndr.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public class NdrWebhookRequest {
    private String eventId;
    private String eventType;

    @NotBlank(message = "Order ID is required.")
    @Size(min = 2, max = 64)
    private String orderId;

    private String awbNumber;

    @NotBlank(message = "Customer name is required.")
    private String customerName;

    @NotBlank(message = "Customer phone is required.")
    @Size(min = 6, max = 32)
    private String customerPhone;

    private String customerEmail;
    private String preferredLanguage;
    private String brandName;
    private String productName;
    private String paymentMode;

    @DecimalMin(value = "0.0", message = "COD amount cannot be negative.")
    private BigDecimal codAmount;

    @NotBlank(message = "Shipping address is required.")
    @Size(min = 5, message = "Shipping address must be at least 5 characters.")
    private String shippingAddress;

    @NotBlank(message = "City is required.")
    @Size(min = 2)
    private String city;

    private String state;

    @NotBlank(message = "Pincode is required.")
    @Size(min = 4)
    private String pincode;

    private String courierPartner;

    @NotBlank(message = "Failure reason is required.")
    @Size(min = 2)
    private String reason;

    private String notes;
    private String hubName;
    private String riderName;
    private Boolean autoTriggerAi;
    private Boolean isDemo;

    public String getEventId() { return eventId; }
    public void setEventId(String eventId) { this.eventId = eventId; }

    public String getEventType() { return eventType; }
    public void setEventType(String eventType) { this.eventType = eventType; }

    public String getOrderId() { return orderId; }
    public void setOrderId(String orderId) { this.orderId = orderId; }

    public String getAwbNumber() { return awbNumber; }
    public void setAwbNumber(String awbNumber) { this.awbNumber = awbNumber; }

    public String getCustomerName() { return customerName; }
    public void setCustomerName(String customerName) { this.customerName = customerName; }

    public String getCustomerPhone() { return customerPhone; }
    public void setCustomerPhone(String customerPhone) { this.customerPhone = customerPhone; }

    public String getCustomerEmail() { return customerEmail; }
    public void setCustomerEmail(String customerEmail) { this.customerEmail = customerEmail; }

    public String getPreferredLanguage() { return preferredLanguage; }
    public void setPreferredLanguage(String preferredLanguage) { this.preferredLanguage = preferredLanguage; }

    public String getBrandName() { return brandName; }
    public void setBrandName(String brandName) { this.brandName = brandName; }

    public String getProductName() { return productName; }
    public void setProductName(String productName) { this.productName = productName; }

    public String getPaymentMode() { return paymentMode; }
    public void setPaymentMode(String paymentMode) { this.paymentMode = paymentMode; }

    public BigDecimal getCodAmount() { return codAmount; }
    public void setCodAmount(BigDecimal codAmount) { this.codAmount = codAmount; }

    public String getShippingAddress() { return shippingAddress; }
    public void setShippingAddress(String shippingAddress) { this.shippingAddress = shippingAddress; }

    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }

    public String getState() { return state; }
    public void setState(String state) { this.state = state; }

    public String getPincode() { return pincode; }
    public void setPincode(String pincode) { this.pincode = pincode; }

    public String getCourierPartner() { return courierPartner; }
    public void setCourierPartner(String courierPartner) { this.courierPartner = courierPartner; }

    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }

    public String getHubName() { return hubName; }
    public void setHubName(String hubName) { this.hubName = hubName; }

    public String getRiderName() { return riderName; }
    public void setRiderName(String riderName) { this.riderName = riderName; }

    public Boolean getAutoTriggerAi() { return autoTriggerAi; }
    public void setAutoTriggerAi(Boolean autoTriggerAi) { this.autoTriggerAi = autoTriggerAi; }

    public Boolean getIsDemo() { return isDemo; }
    public void setIsDemo(Boolean demo) { isDemo = demo; }
}

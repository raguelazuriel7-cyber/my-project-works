package com.homeservice;

import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import java.time.LocalDate;

@Entity
@Table(name = "bookings")
public class Booking {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank @Size(max = 100)
    @Column(name = "customer_name")
    private String customerName;

    @Pattern(regexp = "\\d{10}") @NotNull
    private String phone;

    @NotBlank @Size(max = 255)
    private String address;

    @NotBlank @Size(max = 50)
    private String service;

    @NotNull
    @Column(name = "booking_date")
    private LocalDate bookingDate;

    @Size(max = 100)
    private String technician;

    @Pattern(regexp = "PENDING|ASSIGNED|COMPLETED")
    private String status = "PENDING";

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getCustomerName() { return customerName; }
    public void setCustomerName(String v) { customerName = v; }
    public String getPhone() { return phone; }
    public void setPhone(String v) { phone = v; }
    public String getAddress() { return address; }
    public void setAddress(String v) { address = v; }
    public String getService() { return service; }
    public void setService(String v) { service = v; }
    public LocalDate getBookingDate() { return bookingDate; }
    public void setBookingDate(LocalDate v) { bookingDate = v; }
    public String getTechnician() { return technician; }
    public void setTechnician(String v) { technician = v; }
    public String getStatus() { return status; }
    public void setStatus(String v) { status = v; }
}

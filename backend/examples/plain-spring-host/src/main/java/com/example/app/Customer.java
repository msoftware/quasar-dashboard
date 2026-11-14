package com.example.app;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;

/** An entity of the existing application. */
@Entity
public class Customer {

    @Id
    @GeneratedValue
    private Long id;

    private String segment;

    protected Customer() {}

    public Customer(String segment) {
        this.segment = segment;
    }

    public Long getId() {
        return id;
    }

    public String getSegment() {
        return segment;
    }
}

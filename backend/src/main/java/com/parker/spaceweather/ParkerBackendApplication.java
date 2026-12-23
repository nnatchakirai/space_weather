package com.parker.spaceweather;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class ParkerBackendApplication {

	public static void main(String[] args) {
		SpringApplication.run(ParkerBackendApplication.class, args);
	}
}

package com.solaris.spaceweather;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class SolarisBackendApplication {

	public static void main(String[] args) {
		SpringApplication.run(SolarisBackendApplication.class, args);
	}
}

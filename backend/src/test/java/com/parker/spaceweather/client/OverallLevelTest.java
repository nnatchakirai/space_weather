package com.parker.spaceweather.client;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class OverallLevelTest {

	@ParameterizedTest
	@CsvSource({
			"0.67, 2.0, 368, CALM",
			"3.9, 3.9, 499, CALM",
			"4.0, 0.0, 300, WATCH",
			"0.0, 4.0, 300, WATCH",
			"1.0, 1.0, 500, WATCH",
			"5.0, 1.0, 300, WARNING",
			"1.0, 1.0, 600, WARNING",
			"7.0, 1.0, 300, SEVERE",
			"1.0, 1.0, 750, SEVERE"
	})
	void followsMeasurements(double kp, double kk, double speed, String expected) {
		assertEquals(expected, KasaApiClient.computeOverallLevel(kp, kk, speed));
	}
}

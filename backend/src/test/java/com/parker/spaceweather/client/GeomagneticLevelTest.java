package com.parker.spaceweather.client;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class GeomagneticLevelTest {

	@ParameterizedTest
	@CsvSource({
			"0.0, QUIET",
			"3.33, QUIET",
			"3.67, ACTIVE",
			"4.33, ACTIVE",
			"4.67, G1",
			"5.33, G1",
			"5.67, G2",
			"6.33, G2",
			"6.67, G3",
			"7.33, G3",
			"7.67, G4",
			"8.67, G4",
			"9.0, G5"
	})
	void followsTheOfficialGrades(double kp, String expected) {
		assertEquals(expected, KasaApiClient.geomagneticLevel(kp));
	}
}

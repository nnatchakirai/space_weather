package com.solaris.spaceweather.client;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class KasaTimesTest {

	@Test
	void convertsKoreanStampToUtc() {
		assertEquals("2026-12-22 01:31:02", KasaTimes.kstStampToUtc("2026-12-22 10:31:02"));
	}

	@Test
	void crossesMidnight() {
		assertEquals("2026-12-21 18:00:00", KasaTimes.kstStampToUtc("2026-12-22 03:00:00"));
	}

	@Test
	void leavesUnknownTextAlone() {
		assertEquals("", KasaTimes.kstStampToUtc(""));
	}
}

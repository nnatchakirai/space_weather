package com.parker.spaceweather.client;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;

/**
 * Every time in a snapshot is UTC. KASA already stamps its measurements (K index, ACE, Jeju) in UTC,
 * but stamps its alert probabilities in Korean time, so those are converted here. The page shows Korean time.
 */
final class KasaTimes {

	private static final ZoneId KST = ZoneId.of("Asia/Seoul");
	private static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

	private static final DateTimeFormatter MINUTE = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

	private KasaTimes() {
	}

	/** "2026-12-22 10:31:02" in Korean time becomes "2026-12-22 01:31:02". Unknown formats give an empty string. */
	static String kstStampToUtc(String raw) {
		try {
			return toUtc(LocalDateTime.parse(raw.trim(), STAMP)).format(STAMP);
		} catch (DateTimeParseException e) {
			return "";
		}
	}

	/** The moment a forecast was issued, from its Korean-time stamp such as "2026-12-24 18:00". Null for unknown formats. */
	static Instant kstMinuteToInstant(String raw) {
		try {
			return LocalDateTime.parse(raw.trim(), MINUTE).atZone(KST).toInstant();
		} catch (DateTimeParseException e) {
			return null;
		}
	}

	private static LocalDateTime toUtc(LocalDateTime kst) {
		return kst.atZone(KST).withZoneSameInstant(ZoneOffset.UTC).toLocalDateTime();
	}
}

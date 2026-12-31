package com.parker.spaceweather.client;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;

/**
 * 스냅샷의 시각은 모두 UTC다. KASA의 측정 자료(K 지수, ACE, 제주)는 이미 UTC로 오지만,
 * 경보 확률은 한국 시간으로 오므로 여기서 변환한다. 화면에는 한국 시간으로 표시한다.
 */
final class KasaTimes {

	private static final ZoneId KST = ZoneId.of("Asia/Seoul");
	private static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

	private static final DateTimeFormatter MINUTE = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

	private KasaTimes() {
	}

	/** 한국 시간 "2026-12-22 10:31:02"를 "2026-12-22 01:31:02"로 바꾼다. 모르는 형식이면 빈 문자열을 돌려준다. */
	static String kstStampToUtc(String raw) {
		try {
			return toUtc(LocalDateTime.parse(raw.trim(), STAMP)).format(STAMP);
		} catch (DateTimeParseException e) {
			return "";
		}
	}

	/** "2026-12-24 18:00" 같은 한국 시간 표기에서 구한 예보 발표 시각. 모르는 형식이면 null. */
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

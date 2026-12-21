package com.solaris.spaceweather.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.solaris.spaceweather.dto.SpaceWeatherSnapshotDto.SunspotDto;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class KasaDay3ParserTest {

	private final KasaDay3Parser parser = new KasaDay3Parser();

	private static final String SAMPLE_DAY3_HTML = """
			"제목 : 우주환경 3일예보 (12.21 ~ 12.19)<br/>
			<h4>향후 24시간 분야별 영향 가능성</h4><br/>
			<table><tr><th>위성</th><th>항공</th><th>항법</th><th>전력</th><th>방송통신</th></tr>
			<tr><td>낮음</td><td>보통</td><td>낮음</td><td>높음</td><td>낮음</td></tr></table>
			<h4>우주환경 분석 - 1) 오늘의 태양흑점 활동</h4><br/>
			<table><tr><th rowspan='2'>흑점번호<th><th rowspan='2'>위치<th><th cosspan='2'>변화<th></tr>
			<tr><th rowspan='2'>크기<th><th rowspan='2'>자기장 복잡도<th></tr>
			<tr><td>4592</td><td>N17W42</td><td>유지(10→10)</td><td>유지(1→1)</td></tr>
			<tr><td>4593</td><td>S17W12</td><td>유지(20→20)</td><td>유지(2→2)</td></tr>
			<tr><td>4594</td><td>N13E18</td><td>유지(10→10)</td><td>감소(2→1)</td></tr></table>"
			""";

	@Test
	void parsesSunspotsFromMalformedHtml() {
		List<SunspotDto> sunspots = parser.parseSunspots(SAMPLE_DAY3_HTML);
		assertThat(sunspots).hasSize(3);

		SunspotDto s1 = sunspots.get(0);
		assertThat(s1.number()).isEqualTo("4592");
		assertThat(s1.location()).isEqualTo("N17W42");
		assertThat(s1.latDeg()).isEqualTo(17.0);
		assertThat(s1.lonDeg()).isEqualTo(-42.0);
		assertThat(s1.sizeChange()).isEqualTo("유지(10→10)");

		SunspotDto s2 = sunspots.get(1);
		assertThat(s2.latDeg()).isEqualTo(-17.0);
		assertThat(s2.lonDeg()).isEqualTo(-12.0);

		SunspotDto s3 = sunspots.get(2);
		assertThat(s3.latDeg()).isEqualTo(13.0);
		assertThat(s3.lonDeg()).isEqualTo(18.0);
	}

	@Test
	void parsesSectorImpactsFromHtml() {
		Map<String, String> impacts = parser.parseSectorImpacts(SAMPLE_DAY3_HTML);
		assertThat(impacts)
				.containsEntry("satellite", "LOW")
				.containsEntry("aviation", "MODERATE")
				.containsEntry("navigation", "LOW")
				.containsEntry("power", "HIGH")
				.containsEntry("broadcast", "LOW");
	}
}

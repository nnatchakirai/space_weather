package com.parker.spaceweather.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.Day27PointDto;
import java.util.List;
import org.junit.jupiter.api.Test;

class KasaDay27ParserTest {

	private final KasaDay27Parser parser = new KasaDay27Parser();

	private static final String SAMPLE_DAY27_HTML = """
			"가. 향후 27일간 우주환경 지수 예측<br/>
			<table><tr><th>날짜</th><th>태양 활동성 지수</th><th>지자기 활동성 지수</th><th rowpan='2'>비고</th></tr>
			<tr><th>(UTC)</th><th>(2.8GHz 태양전파 플럭스)</th><th>(일중 최대 Kp)</th></tr>
			<tr><td>시험null</td><td>2026-12-22</td><td>78</td><td>4</td><td></td></tr>
			<tr><td>시험null</td><td>2026-12-23</td><td>82</td><td> 2.33</td><td></td></tr></table>
			<table><tr><th>날짜</th><th>태양 활동성 지수</th><th>지자기 활동성 지수</th><th>비고</th></tr>
			<tr><td>2026-11-25</td><td>87</td><td> 3.00</td><td></td></tr></table>"
			""";

	@Test
	void parsesOnlyFirstForecastTableIgnoringMalformedCells() {
		List<Day27PointDto> points = parser.parseForecast(SAMPLE_DAY27_HTML);
		assertThat(points).hasSize(2);
		assertThat(points.get(0)).isEqualTo(new Day27PointDto("2026-12-22", 78, 4.0));
		assertThat(points.get(1)).isEqualTo(new Day27PointDto("2026-12-23", 82, 2.33));
	}

	@Test
	void returnsEmptyListForBlankOrMissingTable() {
		assertThat(parser.parseForecast("")).isEmpty();
		assertThat(parser.parseForecast("<p>no table</p>")).isEmpty();
	}
}

package com.parker.spaceweather.controller;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.parker.spaceweather.domain.WeatherSnapshotEntity;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.ForecastSummaryDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.GeomagneticDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.InterplanetaryMagDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.IonosphereDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.JejuMagnetismDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.ProbabilitiesDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.SolarWindDto;
import com.parker.spaceweather.service.SpaceWeatherService;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(SpaceWeatherController.class)
class SpaceWeatherControllerTest {

	@Autowired
	private MockMvc mockMvc;

	@MockitoBean
	private SpaceWeatherService spaceWeatherService;

	private SpaceWeatherSnapshotDto sample(String mode, String level, double kp) {
		return new SpaceWeatherSnapshotDto(
				mode,
				"2026-12-21T13:30:00+09:00",
				"LIVE",
				level,
				new GeomagneticDto(kp, 2.0, 3.0, 3.0, "2026-12-21 00:00:00", List.of()),
				new SolarWindDto(380.2, 12.2, 43900.0, "202612210410", List.of()),
				new InterplanetaryMagDto("2026-12-23T04:04:00", "SOLAR1", 3.13, -2.61, 1.72, 0.27, List.of()),
				new ProbabilitiesDto("2026-12-21 10:25:23", List.of()),
				new JejuMagnetismDto("20261221040652", 32116.8, -3579.2, 37104.5, 49196.9, List.of()),
				new IonosphereDto("2026-12-21 04:00:00", 9, 0.11, 0.25, 0.42, 17.0, 36.4, List.of()),
				List.of(),
				Map.of("satellite", "LOW", "aviation", "LOW", "navigation", "LOW", "power", "LOW", "broadcast", "LOW"),
				new ForecastSummaryDto("1일 예보", "요약", "3일 예보", "장수정"),
				List.of()
		);
	}

	@Test
	void liveEndpointReturnsSnapshot() throws Exception {
		when(spaceWeatherService.getSnapshot("live")).thenReturn(sample("LIVE", "CALM", 3.0));
		mockMvc.perform(get("/api/space-weather/live"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.mode").value("LIVE"))
				.andExpect(jsonPath("$.overallLevel").value("CALM"))
				.andExpect(jsonPath("$.geomagnetic.kpCurrent").value(3.0));
	}

	@Test
	void stormEndpointReturnsSevereScenario() throws Exception {
		when(spaceWeatherService.getSnapshot("storm")).thenReturn(sample("STORM", "SEVERE", 8.3));
		mockMvc.perform(get("/api/space-weather/live").param("mode", "storm"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.mode").value("STORM"))
				.andExpect(jsonPath("$.overallLevel").value("SEVERE"))
				.andExpect(jsonPath("$.geomagnetic.kpCurrent").value(8.3));
	}

	@Test
	void historyEndpointReturnsList() throws Exception {
		WeatherSnapshotEntity entity = new WeatherSnapshotEntity(
				Instant.now(), 3.0, 2.0, 380.2, 12.2, 49196.9, 30, "CALM", "LIVE");
		when(spaceWeatherService.getRecentHistory()).thenReturn(List.of(entity));
		mockMvc.perform(get("/api/space-weather/history"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$[0].overallLevel").value("CALM"))
				.andExpect(jsonPath("$[0].g1ProbDay1").value(30));
	}
}

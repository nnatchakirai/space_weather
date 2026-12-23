package com.parker.spaceweather.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.InterplanetaryMagDto;
import org.junit.jupiter.api.Test;

class NoaaImfParserTest {

	private final ObjectMapper objectMapper = new ObjectMapper();
	private final NoaaImfParser parser = new NoaaImfParser();

	@Test
	void prefersActiveSourceSkipsNullsAndSortsTrendAscending() throws Exception {
		String json = """
				[
				  {"time_tag":"2026-12-23T04:04:00","active":false,"source":"ACE","bt":9.9,"bx_gsm":1.0,"by_gsm":1.0,"bz_gsm":-9.0},
				  {"time_tag":"2026-12-23T04:04:00","active":true,"source":"SOLAR1","bt":3.134,"bx_gsm":-2.612,"by_gsm":1.724,"bz_gsm":0.268},
				  {"time_tag":"2026-12-23T04:03:00","active":true,"source":"SOLAR1","bt":3.2,"bx_gsm":-2.5,"by_gsm":1.6,"bz_gsm":null},
				  {"time_tag":"2026-12-23T04:02:00","active":true,"source":"SOLAR1","bt":3.5,"bx_gsm":-2.4,"by_gsm":1.5,"bz_gsm":-1.25}
				]
				""";
		JsonNode root = objectMapper.readTree(json);
		InterplanetaryMagDto result = parser.parse(root);

		assertThat(result.observedAt()).isEqualTo("2026-12-23T04:04:00");
		assertThat(result.source()).isEqualTo("SOLAR1");
		assertThat(result.bt()).isEqualTo(3.13);
		assertThat(result.bx()).isEqualTo(-2.61);
		assertThat(result.by()).isEqualTo(1.72);
		assertThat(result.bz()).isEqualTo(0.27);
		assertThat(result.trend()).hasSize(2);
		assertThat(result.trend().get(0).time()).isEqualTo("2026-12-23T04:02:00");
		assertThat(result.trend().get(0).bz()).isEqualTo(-1.25);
		assertThat(result.trend().get(1).time()).isEqualTo("2026-12-23T04:04:00");
		assertThat(result.trend().get(1).bz()).isEqualTo(0.27);
	}

	@Test
	void returnsEmptyDtoForNullOrEmptyArray() throws Exception {
		assertThat(parser.parse(null).observedAt()).isEmpty();
		assertThat(parser.parse(null).trend()).isEmpty();
		assertThat(parser.parse(objectMapper.readTree("[]")).observedAt()).isEmpty();
		assertThat(parser.parse(objectMapper.readTree("[]")).trend()).isEmpty();
	}
}

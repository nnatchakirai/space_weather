package com.solaris.spaceweather.dto;

import java.util.List;
import java.util.Map;

public record SpaceWeatherSnapshotDto(
		String mode,
		String fetchedAt,
		String sourceStatus,
		String overallLevel,
		GeomagneticDto geomagnetic,
		SolarWindDto solarWind,
		ProbabilitiesDto probabilities,
		JejuMagnetismDto jejuMagnetism,
		List<SunspotDto> sunspots,
		Map<String, String> sectorImpacts,
		ForecastSummaryDto forecastSummary
) {
	public record GeomagneticDto(
			double kpCurrent,
			double kkCurrent,
			double kpMax24,
			double kkMax24,
			String observedAt,
			List<KpPointDto> recentSeries
	) {
	}

	public record KpPointDto(
			String time,
			double kp,
			double kk
	) {
	}

	public record SolarWindDto(
			double bulkSpeed,
			double protonDensity,
			double ionTemp,
			String lastUpdate,
			List<SolarWindPointDto> trend
	) {
	}

	public record SolarWindPointDto(
			String time,
			double speed,
			double density,
			double temp
	) {
	}

	public record ProbabilitiesDto(
			String updatedAt,
			List<DayProbDto> days
	) {
	}

	public record DayProbDto(
			int dayOffset,
			int r1,
			int r3,
			int s1,
			int s3,
			int g1,
			int g2
	) {
	}

	public record JejuMagnetismDto(
			String observedAt,
			double hx,
			double hy,
			double hz,
			double totalF,
			List<MagPointDto> trend
	) {
	}

	public record MagPointDto(
			String time,
			double totalF,
			double hx,
			double hy,
			double hz
	) {
	}

	public record SunspotDto(
			String number,
			String location,
			double latDeg,
			double lonDeg,
			String sizeChange,
			String magneticChange
	) {
	}

	public record ForecastSummaryDto(
			String dayTitle,
			String daySummary,
			String day3Title,
			String writer
	) {
	}
}

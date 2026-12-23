package com.parker.spaceweather.dto;

import java.util.List;
import java.util.Map;

public record SpaceWeatherSnapshotDto(
		String mode,
		String fetchedAt,
		String sourceStatus,
		String overallLevel,
		GeomagneticDto geomagnetic,
		SolarWindDto solarWind,
		InterplanetaryMagDto interplanetaryMag,
		ProbabilitiesDto probabilities,
		JejuMagnetismDto jejuMagnetism,
		IonosphereDto ionosphere,
		List<SunspotDto> sunspots,
		Map<String, String> sectorImpacts,
		ForecastSummaryDto forecastSummary,
		List<Day27PointDto> outlook27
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

	public record InterplanetaryMagDto(
			String observedAt,
			String source,
			double bt,
			double bx,
			double by,
			double bz,
			List<ImfPointDto> trend
	) {
	}

	public record ImfPointDto(
			String time,
			double bt,
			double bz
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

	public record IonosphereDto(
			String observedAt,
			int satelliteCount,
			double s4Avg,
			double s4Max,
			double s4Max24,
			double tecAvg,
			double tecMax,
			List<IonospherePointDto> trend
	) {
	}

	public record IonospherePointDto(
			String time,
			double s4Avg,
			double s4Max,
			double tecAvg
	) {
	}

	public record Day27PointDto(
			String date,
			int flux,
			double maxKp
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

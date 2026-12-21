package com.solaris.spaceweather.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "weather_snapshots")
public class WeatherSnapshotEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false)
	private Instant recordedAt;

	@Column(nullable = false)
	private double kpCurrent;

	@Column(nullable = false)
	private double kkCurrent;

	@Column(nullable = false)
	private double solarWindSpeed;

	@Column(nullable = false)
	private double protonDensity;

	@Column(nullable = false)
	private double jejuMagF;

	@Column(nullable = false)
	private int g1ProbDay1;

	@Column(nullable = false, length = 16)
	private String overallLevel;

	@Column(nullable = false, length = 16)
	private String sourceStatus;

	protected WeatherSnapshotEntity() {
	}

	public WeatherSnapshotEntity(
			Instant recordedAt,
			double kpCurrent,
			double kkCurrent,
			double solarWindSpeed,
			double protonDensity,
			double jejuMagF,
			int g1ProbDay1,
			String overallLevel,
			String sourceStatus
	) {
		this.recordedAt = recordedAt;
		this.kpCurrent = kpCurrent;
		this.kkCurrent = kkCurrent;
		this.solarWindSpeed = solarWindSpeed;
		this.protonDensity = protonDensity;
		this.jejuMagF = jejuMagF;
		this.g1ProbDay1 = g1ProbDay1;
		this.overallLevel = overallLevel;
		this.sourceStatus = sourceStatus;
	}

	public Long getId() {
		return id;
	}

	public Instant getRecordedAt() {
		return recordedAt;
	}

	public double getKpCurrent() {
		return kpCurrent;
	}

	public double getKkCurrent() {
		return kkCurrent;
	}

	public double getSolarWindSpeed() {
		return solarWindSpeed;
	}

	public double getProtonDensity() {
		return protonDensity;
	}

	public double getJejuMagF() {
		return jejuMagF;
	}

	public int getG1ProbDay1() {
		return g1ProbDay1;
	}

	public String getOverallLevel() {
		return overallLevel;
	}

	public String getSourceStatus() {
		return sourceStatus;
	}
}

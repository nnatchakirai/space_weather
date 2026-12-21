package com.solaris.spaceweather.service;

import com.solaris.spaceweather.client.KasaApiClient;
import com.solaris.spaceweather.domain.WeatherSnapshotEntity;
import com.solaris.spaceweather.dto.SpaceWeatherSnapshotDto;
import com.solaris.spaceweather.dto.SpaceWeatherSnapshotDto.DayProbDto;
import com.solaris.spaceweather.dto.SpaceWeatherSnapshotDto.ForecastSummaryDto;
import com.solaris.spaceweather.dto.SpaceWeatherSnapshotDto.GeomagneticDto;
import com.solaris.spaceweather.dto.SpaceWeatherSnapshotDto.JejuMagnetismDto;
import com.solaris.spaceweather.dto.SpaceWeatherSnapshotDto.KpPointDto;
import com.solaris.spaceweather.dto.SpaceWeatherSnapshotDto.MagPointDto;
import com.solaris.spaceweather.dto.SpaceWeatherSnapshotDto.ProbabilitiesDto;
import com.solaris.spaceweather.dto.SpaceWeatherSnapshotDto.SolarWindDto;
import com.solaris.spaceweather.dto.SpaceWeatherSnapshotDto.SolarWindPointDto;
import com.solaris.spaceweather.dto.SpaceWeatherSnapshotDto.SunspotDto;
import com.solaris.spaceweather.repository.WeatherSnapshotRepository;
import java.io.IOException;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicReference;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Service
public class SpaceWeatherService {

	private static final Logger log = LoggerFactory.getLogger(SpaceWeatherService.class);
	private static final ZoneId KST = ZoneId.of("Asia/Seoul");

	private final KasaApiClient kasaApiClient;
	private final WeatherSnapshotRepository snapshotRepository;
	private final AtomicReference<SpaceWeatherSnapshotDto> cachedLive = new AtomicReference<>();
	private final CopyOnWriteArrayList<SseEmitter> emitters = new CopyOnWriteArrayList<>();

	public SpaceWeatherService(KasaApiClient kasaApiClient, WeatherSnapshotRepository snapshotRepository) {
		this.kasaApiClient = kasaApiClient;
		this.snapshotRepository = snapshotRepository;
	}

	@EventListener(ApplicationReadyEvent.class)
	public void initOnReady() {
		Thread.ofVirtual().start(() -> {
			try {
				refreshLiveSnapshot();
			} catch (Exception e) {
				log.warn("Initial space weather fetch failed: {}", e.getMessage());
			}
		});
	}

	@Scheduled(fixedDelayString = "${solaris.kasa.refresh-interval-ms:300000}", initialDelayString = "${solaris.kasa.refresh-interval-ms:300000}")
	public void scheduledRefresh() {
		try {
			refreshLiveSnapshot();
		} catch (Exception e) {
			log.warn("Scheduled space weather refresh failed: {}", e.getMessage());
		}
	}

	public SpaceWeatherSnapshotDto getSnapshot(String mode) {
		if ("storm".equalsIgnoreCase(mode)) {
			return buildStormScenario();
		}
		SpaceWeatherSnapshotDto current = cachedLive.get();
		if (current == null) {
			current = refreshLiveSnapshot();
		}
		return current;
	}

	public synchronized SpaceWeatherSnapshotDto refreshLiveSnapshot() {
		SpaceWeatherSnapshotDto previous = cachedLive.get();
		SpaceWeatherSnapshotDto fetched = kasaApiClient.fetchLiveSnapshot();
		if ("FALLBACK".equals(fetched.sourceStatus()) && previous != null) {
			return previous;
		}
		cachedLive.set(fetched);
		persistSnapshot(fetched);
		broadcast(fetched);
		log.info("Space weather snapshot refreshed: status={}, level={}, kp={}, speed={}",
				fetched.sourceStatus(), fetched.overallLevel(),
				fetched.geomagnetic().kpCurrent(), fetched.solarWind().bulkSpeed());
		return fetched;
	}

	public List<WeatherSnapshotEntity> getRecentHistory() {
		return snapshotRepository.findTop24ByOrderByRecordedAtDesc();
	}

	public SseEmitter registerEmitter() {
		SseEmitter emitter = new SseEmitter(0L);
		emitters.add(emitter);
		emitter.onCompletion(() -> emitters.remove(emitter));
		emitter.onTimeout(() -> emitters.remove(emitter));
		emitter.onError(e -> emitters.remove(emitter));

		SpaceWeatherSnapshotDto current = cachedLive.get();
		if (current != null) {
			try {
				emitter.send(SseEmitter.event().name("space-weather").data(current));
			} catch (IOException e) {
				emitters.remove(emitter);
			}
		}
		return emitter;
	}

	private void persistSnapshot(SpaceWeatherSnapshotDto dto) {
		try {
			int g1Day1 = dto.probabilities().days().isEmpty() ? 0 : dto.probabilities().days().get(0).g1();
			snapshotRepository.save(new WeatherSnapshotEntity(
					Instant.now(),
					dto.geomagnetic().kpCurrent(),
					dto.geomagnetic().kkCurrent(),
					dto.solarWind().bulkSpeed(),
					dto.solarWind().protonDensity(),
					dto.jejuMagnetism().totalF(),
					g1Day1,
					dto.overallLevel(),
					dto.sourceStatus()
			));
		} catch (Exception e) {
			log.warn("Failed to persist snapshot to H2: {}", e.getMessage());
		}
	}

	private void broadcast(SpaceWeatherSnapshotDto dto) {
		List<SseEmitter> dead = new ArrayList<>();
		for (SseEmitter emitter : emitters) {
			try {
				emitter.send(SseEmitter.event().name("space-weather").data(dto));
			} catch (Exception e) {
				dead.add(emitter);
			}
		}
		emitters.removeAll(dead);
	}

	public SpaceWeatherSnapshotDto buildStormScenario() {
		String nowIso = ZonedDateTime.now(KST).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);
		DateTimeFormatter timeFmt = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
		DateTimeFormatter compactFmt = DateTimeFormatter.ofPattern("yyyyMMddHHmm");
		ZonedDateTime now = ZonedDateTime.now(KST);

		List<KpPointDto> kpSeries = new ArrayList<>();
		double[] kpVals = {3.3, 4.0, 4.7, 5.7, 6.7, 7.3, 8.0, 8.3};
		double[] kkVals = {2.7, 3.3, 4.0, 5.0, 6.0, 6.7, 7.2, 7.5};
		for (int i = 0; i < kpVals.length; i++) {
			String t = now.minusHours((kpVals.length - 1L - i) * 3L).format(timeFmt);
			kpSeries.add(new KpPointDto(t, kpVals[i], kkVals[i]));
		}

		List<SolarWindPointDto> windTrend = new ArrayList<>();
		for (int i = 0; i < 24; i++) {
			double ratio = i / 23.0;
			double wave = Math.sin(i * 0.7) * 18.0;
			double speed = Math.round((460.0 + ratio * 425.0 + wave) * 10.0) / 10.0;
			double density = Math.round((16.0 + ratio * 32.2 + Math.cos(i * 0.6) * 3.5) * 10.0) / 10.0;
			double temp = Math.round(95000.0 + ratio * 320000.0 + wave * 650.0);
			windTrend.add(new SolarWindPointDto(now.minusMinutes((23L - i) * 5L).format(compactFmt), speed, density, temp));
		}

		List<MagPointDto> magTrend = new ArrayList<>();
		for (int i = 0; i < 24; i++) {
			double osc = Math.sin(i * 0.9) * 115.0 + Math.cos(i * 1.7) * 55.0;
			magTrend.add(new MagPointDto(
					now.minusMinutes((23L - i) * 5L).format(compactFmt) + "00",
					Math.round((49200.0 + osc) * 100.0) / 100.0,
					Math.round((32110.0 + osc * 0.7) * 100.0) / 100.0,
					Math.round((-3580.0 + osc * 0.35) * 100.0) / 100.0,
					Math.round((37100.0 - osc * 0.5) * 100.0) / 100.0
			));
		}

		Map<String, String> impacts = new LinkedHashMap<>();
		impacts.put("satellite", "HIGH");
		impacts.put("aviation", "HIGH");
		impacts.put("navigation", "HIGH");
		impacts.put("power", "MODERATE");
		impacts.put("broadcast", "HIGH");

		return new SpaceWeatherSnapshotDto(
				"STORM",
				nowIso,
				"SIMULATION",
				"SEVERE",
				new GeomagneticDto(8.3, 7.5, 8.3, 7.5, now.format(timeFmt), kpSeries),
				new SolarWindDto(885.0, 48.2, 415000.0, now.format(compactFmt), windTrend),
				new ProbabilitiesDto(now.format(timeFmt), List.of(
						new DayProbDto(1, 95, 75, 85, 65, 95, 70),
						new DayProbDto(2, 80, 50, 70, 45, 80, 45),
						new DayProbDto(3, 55, 30, 45, 20, 55, 25)
				)),
				new JejuMagnetismDto(now.format(compactFmt) + "00", 31985.4, -3692.8, 37218.2, 49012.6, magTrend),
				List.of(
						new SunspotDto("4598", "N18W12", 18.0, -12.0, "급증(210→480)", "복잡(β-γ-δ)"),
						new SunspotDto("4599", "S14E08", -14.0, 8.0, "증가(150→320)", "상승(β-γ)"),
						new SunspotDto("4601", "N09E34", 9.0, 34.0, "증가(90→240)", "상승(β-γ)"),
						new SunspotDto("4602", "S22W38", -22.0, -38.0, "유지(140→145)", "복잡(β-δ)")
				),
				impacts,
				new ForecastSummaryDto(
						"G4 극심한 지자기 폭풍 시뮬레이션",
						"대규모 코로나 물질 방출(CME)이 지구 자기권에 도달한 가상 시나리오입니다. 태양풍 속도가 평소의 2배 이상으로 상승하고 위성·항공·GPS·단파통신 영향 가능성이 높아집니다.",
						"시뮬레이션 모드 (실황 데이터 아님)",
						"SOLARIS Simulator"
				)
		);
	}
}

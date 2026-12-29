package com.parker.spaceweather.service;

import com.parker.spaceweather.client.KasaApiClient;
import com.parker.spaceweather.domain.WeatherSnapshotEntity;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.Day27PointDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.DayProbDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.ForecastSummaryDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.GeomagneticDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.ImfPointDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.InterplanetaryMagDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.IonosphereDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.IonospherePointDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.JejuMagnetismDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.KpPointDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.MagPointDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.ProbabilitiesDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.SolarWindDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.SolarWindPointDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.SunspotDto;
import com.parker.spaceweather.repository.WeatherSnapshotRepository;
import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicReference;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Service
public class SpaceWeatherService {

	private static final Logger log = LoggerFactory.getLogger(SpaceWeatherService.class);

	private final KasaApiClient kasaApiClient;
	private final WeatherSnapshotRepository snapshotRepository;
	private final AtomicReference<SpaceWeatherSnapshotDto> cachedLive = new AtomicReference<>();
	private final CopyOnWriteArrayList<SseEmitter> emitters = new CopyOnWriteArrayList<>();

	private final Duration quickWait;

	public SpaceWeatherService(
			KasaApiClient kasaApiClient,
			WeatherSnapshotRepository snapshotRepository,
			@Value("${parker.kasa.quick-wait-ms:8000}") long quickWaitMs
	) {
		this.kasaApiClient = kasaApiClient;
		this.snapshotRepository = snapshotRepository;
		this.quickWait = Duration.ofMillis(quickWaitMs);
	}

	@EventListener(ApplicationReadyEvent.class)
	public void initOnReady() {
		Thread.ofVirtual().start(() -> {
			try {
				refresh(false);
			} catch (Exception e) {
				log.warn("Initial space weather fetch failed: {}", e.getMessage());
			}
		});
	}

	@Scheduled(fixedDelayString = "${parker.kasa.refresh-interval-ms:300000}", initialDelayString = "${parker.kasa.refresh-interval-ms:300000}")
	public void scheduledRefresh() {
		try {
			refresh(false);
		} catch (Exception e) {
			log.warn("Scheduled space weather refresh failed: {}", e.getMessage());
		}
	}

	/** Looks every second for failed feeds whose wait is over; it asks nothing while all is well. */
	@Scheduled(fixedDelay = 1000)
	public void retryFailedFeeds() {
		kasaApiClient.retryFailed(this::publish);
	}

	public SpaceWeatherSnapshotDto getSnapshot(String mode) {
		if ("storm".equalsIgnoreCase(mode)) {
			return buildStormScenario();
		}
		SpaceWeatherSnapshotDto current = cachedLive.get();
		if (current == null) {
			current = refresh(false);
		}
		return current;
	}

	/** Asks every feed again, whether or not it is due. */
	public SpaceWeatherSnapshotDto refreshLiveSnapshot() {
		return refresh(true);
	}

	/** Publishes what has arrived after a short wait. Feeds that are still downloading are added when they finish. */
	private synchronized SpaceWeatherSnapshotDto refresh(boolean force) {
		List<CompletableFuture<Void>> feeds = kasaApiClient.refresh(force);
		try {
			CompletableFuture.allOf(feeds.toArray(CompletableFuture[]::new))
					.get(quickWait.toMillis(), TimeUnit.MILLISECONDS);
		} catch (TimeoutException e) {
			log.info("Some feeds are still downloading; they are added when they arrive");
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		} catch (ExecutionException e) {
			log.warn("Space weather refresh ended early: {}", e.toString());
		}
		List<CompletableFuture<Void>> late = feeds.stream().filter(feed -> !feed.isDone()).toList();
		SpaceWeatherSnapshotDto previous = cachedLive.get();
		SpaceWeatherSnapshotDto published = publish();
		if (published != previous) {
			persistSnapshot(published);
		}
		late.forEach(feed -> feed.thenRunAsync(this::publish));
		return published;
	}

	private synchronized SpaceWeatherSnapshotDto publish() {
		SpaceWeatherSnapshotDto previous = cachedLive.get();
		SpaceWeatherSnapshotDto snapshot = kasaApiClient.snapshot();
		if ("FALLBACK".equals(snapshot.sourceStatus()) && previous != null) {
			return previous;
		}
		cachedLive.set(snapshot);
		broadcast(snapshot);
		log.info("Space weather snapshot refreshed: status={}, level={}, kp={}, speed={}",
				snapshot.sourceStatus(), snapshot.overallLevel(),
				snapshot.geomagnetic().kpCurrent(), snapshot.solarWind().bulkSpeed());
		return snapshot;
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
		String nowIso = ZonedDateTime.now(ZoneOffset.UTC).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);
		DateTimeFormatter timeFmt = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
		DateTimeFormatter isoFmt = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");
		DateTimeFormatter compactFmt = DateTimeFormatter.ofPattern("yyyyMMddHHmm");
		ZonedDateTime now = ZonedDateTime.now(ZoneOffset.UTC);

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

		List<ImfPointDto> imfTrend = new ArrayList<>();
		for (int i = 0; i < 24; i++) {
			double ratio = i / 23.0;
			double bt = Math.round((5.5 + ratio * 19.1) * 100.0) / 100.0;
			double bz = Math.round((2.0 - ratio * 20.4) * 100.0) / 100.0;
			imfTrend.add(new ImfPointDto(now.minusMinutes((23L - i) * 5L).format(isoFmt), bt, bz));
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

		List<IonospherePointDto> ionoTrend = new ArrayList<>();
		for (int i = 0; i < 24; i++) {
			double ratio = i / 23.0;
			double s4Avg = Math.round((0.18 + ratio * 0.42 + Math.sin(i * 0.8) * 0.05) * 1000.0) / 1000.0;
			double s4Max = Math.round((s4Avg + 0.19 + Math.cos(i * 0.6) * 0.04) * 1000.0) / 1000.0;
			double tecAvg = Math.round((24.0 + ratio * 30.0 + Math.sin(i * 0.5) * 2.5) * 10.0) / 10.0;
			ionoTrend.add(new IonospherePointDto(now.minusHours(23L - i).format(timeFmt), s4Avg, s4Max, tecAvg));
		}

		List<Day27PointDto> outlook27 = new ArrayList<>();
		for (int i = 0; i < 26; i++) {
			double decay = Math.exp(-i / 6.0);
			int flux = (int) Math.round(92 + decay * 95 + Math.sin(i * 0.4) * 6);
			double maxKp = Math.round((2.5 + decay * 5.8) * 100.0) / 100.0;
			outlook27.add(new Day27PointDto(now.plusDays(i).toLocalDate().toString(), flux, maxKp));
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
				new InterplanetaryMagDto(now.format(isoFmt), "SOLAR1", 24.6, 5.2, -15.4, -18.4, imfTrend),
				new ProbabilitiesDto(now.format(timeFmt), List.of(
						new DayProbDto(1, 95, 75, 85, 65, 95, 70),
						new DayProbDto(2, 80, 50, 70, 45, 80, 45),
						new DayProbDto(3, 55, 30, 45, 20, 55, 25)
				)),
				new JejuMagnetismDto(now.format(compactFmt) + "00", 31985.4, -3692.8, 37218.2, 49012.6, magTrend),
				new IonosphereDto(now.format(timeFmt), 9, 0.58, 0.84, 0.91, 52.4, 71.8, ionoTrend),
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
						"PARKER Simulator"
				),
				outlook27
		);
	}
}

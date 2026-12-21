package com.solaris.spaceweather.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import com.solaris.spaceweather.service.KasaDay3Parser;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class KasaApiClient {

	private static final Logger log = LoggerFactory.getLogger(KasaApiClient.class);
	private static final double MISSING_VALUE_THRESHOLD = -90000.0;
	private static final int MAX_TREND_POINTS = 30;
	private static final ZoneId KST = ZoneId.of("Asia/Seoul");

	private final String baseUrl;
	private final Duration requestTimeout;
	private final HttpClient httpClient;
	private final ObjectMapper objectMapper;
	private final KasaDay3Parser day3Parser;
	private final ExecutorService virtualExecutor = Executors.newVirtualThreadPerTaskExecutor();

	public KasaApiClient(
			@Value("${solaris.kasa.base-url:https://spaceweather.kasa.go.kr/api}") String baseUrl,
			@Value("${solaris.kasa.connect-timeout-ms:5000}") long connectTimeoutMs,
			@Value("${solaris.kasa.request-timeout-ms:8000}") long requestTimeoutMs,
			ObjectMapper objectMapper,
			KasaDay3Parser day3Parser
	) {
		this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
		this.requestTimeout = Duration.ofMillis(requestTimeoutMs);
		this.objectMapper = objectMapper;
		this.day3Parser = day3Parser;
		this.httpClient = HttpClient.newBuilder()
				.connectTimeout(Duration.ofMillis(connectTimeoutMs))
				.followRedirects(HttpClient.Redirect.NORMAL)
				.executor(virtualExecutor)
				.build();
	}

	public SpaceWeatherSnapshotDto fetchLiveSnapshot() {
		CompletableFuture<JsonNode> kindexF = fetchAsync("/kindex");
		CompletableFuture<JsonNode> probF = fetchAsync("/prob");
		CompletableFuture<JsonNode> aceSwF = fetchAsync("/ace/sw");
		CompletableFuture<JsonNode> dayF = fetchAsync("/forecast/day?count=1");
		CompletableFuture<JsonNode> day3F = fetchAsync("/forecast/day3?count=1");
		CompletableFuture<JsonNode> jejuF = fetchAsync("/magnetism/jeju");

		CompletableFuture.allOf(kindexF, probF, aceSwF, dayF, day3F, jejuF).join();

		JsonNode kindexNode = kindexF.join();
		JsonNode probNode = probF.join();
		JsonNode aceSwNode = aceSwF.join();
		JsonNode dayNode = dayF.join();
		JsonNode day3Node = day3F.join();
		JsonNode jejuNode = jejuF.join();

		int successCount = 0;
		for (JsonNode n : new JsonNode[]{kindexNode, probNode, aceSwNode, dayNode, day3Node, jejuNode}) {
			if (n != null && !n.path("Error").asBoolean(false)) {
				successCount++;
			}
		}

		String sourceStatus = successCount == 6 ? "LIVE" : (successCount > 0 ? "PARTIAL" : "FALLBACK");

		GeomagneticDto geo = parseGeomagnetic(kindexNode);
		ProbabilitiesDto probs = parseProbabilities(probNode);
		SolarWindDto solarWind = parseSolarWind(aceSwNode);
		JejuMagnetismDto jeju = parseJejuMagnetism(jejuNode);

		String dayTitle = "";
		String daySummary = "";
		String day3Title = "";
		String writer = "";
		List<SunspotDto> sunspots = List.of();
		Map<String, String> sectorImpacts = KasaDay3Parser.defaultSectorImpacts();

		if (dayNode != null && dayNode.path("list").isArray() && !dayNode.path("list").isEmpty()) {
			JsonNode first = dayNode.path("list").get(0);
			dayTitle = first.path("subject").asText("");
			daySummary = cleanSummary(first.path("content").asText(""));
			writer = first.path("writer").asText("");
		}

		if (day3Node != null && day3Node.path("list").isArray() && !day3Node.path("list").isEmpty()) {
			JsonNode first = day3Node.path("list").get(0);
			day3Title = first.path("subject").asText("");
			if (writer.isBlank()) {
				writer = first.path("writer").asText("");
			}
			String content = first.path("content").asText("");
			sunspots = day3Parser.parseSunspots(content);
			sectorImpacts = day3Parser.parseSectorImpacts(content);
		}

		if (sunspots.isEmpty() && "FALLBACK".equals(sourceStatus)) {
			sunspots = List.of(new SunspotDto("4592", "N17W42", 17.0, -42.0, "유지(10→10)", "유지(1→1)"));
		}

		String overallLevel = computeOverallLevel(geo.kpCurrent(), geo.kkCurrent(), solarWind.bulkSpeed(), probs);
		String fetchedAt = ZonedDateTime.now(KST).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);

		return new SpaceWeatherSnapshotDto(
				"LIVE",
				fetchedAt,
				sourceStatus,
				overallLevel,
				geo,
				solarWind,
				probs,
				jeju,
				sunspots,
				sectorImpacts,
				new ForecastSummaryDto(dayTitle, daySummary, day3Title, writer)
		);
	}

	private CompletableFuture<JsonNode> fetchAsync(String path) {
		return CompletableFuture.supplyAsync(() -> fetchJson(path), virtualExecutor);
	}

	private JsonNode fetchJson(String path) {
		try {
			HttpRequest request = HttpRequest.newBuilder()
					.uri(URI.create(baseUrl + path))
					.timeout(requestTimeout)
					.header("Accept", "application/json")
					.GET()
					.build();
			HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
			if (response.statusCode() != 200) {
				log.warn("KASA API {} returned status {}", path, response.statusCode());
				return null;
			}
			return objectMapper.readTree(response.body());
		} catch (Exception e) {
			log.warn("KASA API {} request failed: {}", path, e.getMessage());
			return null;
		}
	}

	private GeomagneticDto parseGeomagnetic(JsonNode root) {
		if (root == null || !root.has("Kindex")) {
			return new GeomagneticDto(2.0, 2.0, 3.0, 3.0, "", List.of());
		}
		JsonNode k = root.path("Kindex");
		List<KpPointDto> series = new ArrayList<>();
		JsonNode recent = k.path("Recent");
		if (recent.isArray()) {
			for (JsonNode item : recent) {
				series.add(new KpPointDto(
						item.path("Time").asText(""),
						item.path("Kp").asDouble(0.0),
						item.path("Kk").asDouble(0.0)
				));
			}
			Collections.reverse(series);
		}
		return new GeomagneticDto(
				k.path("CurrentP").asDouble(0.0),
				k.path("CurrentK").asDouble(0.0),
				k.path("Max24P").asDouble(0.0),
				k.path("Max24K").asDouble(0.0),
				k.path("Time").asText(""),
				series
		);
	}

	private ProbabilitiesDto parseProbabilities(JsonNode root) {
		if (root == null || !root.has("prob")) {
			return new ProbabilitiesDto("", List.of(
					new DayProbDto(1, 1, 1, 1, 1, 10, 1),
					new DayProbDto(2, 1, 1, 1, 1, 10, 1),
					new DayProbDto(3, 1, 1, 1, 1, 10, 1)
			));
		}
		JsonNode p = root.path("prob");
		List<DayProbDto> days = new ArrayList<>();
		for (int d = 1; d <= 3; d++) {
			days.add(new DayProbDto(
					d,
					parseIntSafe(p.path("R1D" + d).asText("0")),
					parseIntSafe(p.path("R3D" + d).asText("0")),
					parseIntSafe(p.path("S1D" + d).asText("0")),
					parseIntSafe(p.path("S3D" + d).asText("0")),
					parseIntSafe(p.path("G1MD" + d).asText("0")),
					parseIntSafe(p.path("G2MD" + d).asText("0"))
			));
		}
		return new ProbabilitiesDto(p.path("date").asText(""), days);
	}

	private SolarWindDto parseSolarWind(JsonNode root) {
		if (root == null || !root.path("Data").isArray()) {
			return new SolarWindDto(380.0, 10.0, 45000.0, "", List.of());
		}
		List<SolarWindPointDto> valid = new ArrayList<>();
		int windowLimit = Math.min(root.path("Data").size(), 240);
		for (int i = 0; i < windowLimit; i++) {
			JsonNode item = root.path("Data").get(i);
			double speed = item.path("BulkSpeed").asDouble(Double.NaN);
			double density = item.path("ProtonDensity").asDouble(Double.NaN);
			double temp = item.path("IonTemp").asDouble(Double.NaN);
			if (isValid(speed) && isValid(density) && isValid(temp) && speed > 0) {
				valid.add(new SolarWindPointDto(item.path("Time").asText(""), speed, density, temp));
			}
		}
		if (valid.isEmpty()) {
			return new SolarWindDto(380.0, 10.0, 45000.0, root.path("LastUpdate").asText(""), List.of());
		}
		SolarWindPointDto latest = valid.get(0);
		List<SolarWindPointDto> trend = downsampleAscending(valid, MAX_TREND_POINTS);
		return new SolarWindDto(
				round1(latest.speed()),
				round1(latest.density()),
				Math.round(latest.temp()),
				root.path("LastUpdate").asText(latest.time()),
				trend
		);
	}

	private JejuMagnetismDto parseJejuMagnetism(JsonNode root) {
		if (root == null || !root.path("Data").isArray()) {
			return new JejuMagnetismDto("", 32100.0, -3580.0, 37100.0, 49200.0, List.of());
		}
		List<MagPointDto> valid = new ArrayList<>();
		// Jeju emits 1-second samples (~50,400 items). Sample recent ~3 hours (10,800s) with stride for low memory/CPU.
		JsonNode data = root.path("Data");
		int maxLookback = Math.min(data.size(), 10800);
		int stride = Math.max(1, maxLookback / 120);
		for (int i = 0; i < maxLookback; i += stride) {
			JsonNode item = data.get(i);
			double hx = item.path("Raw_Hx").asDouble(Double.NaN);
			double hy = item.path("Raw_Hy").asDouble(Double.NaN);
			double hz = item.path("Raw_Hz").asDouble(Double.NaN);
			double f = item.path("Raw_F").asDouble(Double.NaN);
			if (isValid(hx) && isValid(hy) && isValid(hz) && isValid(f) && f > 0) {
				valid.add(new MagPointDto(item.path("Time").asText(""), round2(f), round2(hx), round2(hy), round2(hz)));
			}
		}
		if (valid.isEmpty()) {
			return new JejuMagnetismDto("", 32100.0, -3580.0, 37100.0, 49200.0, List.of());
		}
		MagPointDto latest = valid.get(0);
		List<MagPointDto> trend = downsampleAscending(valid, MAX_TREND_POINTS);
		return new JejuMagnetismDto(latest.time(), latest.hx(), latest.hy(), latest.hz(), latest.totalF(), trend);
	}

	private <T> List<T> downsampleAscending(List<T> newestFirst, int maxPoints) {
		if (newestFirst.size() <= maxPoints) {
			List<T> copy = new ArrayList<>(newestFirst);
			Collections.reverse(copy);
			return copy;
		}
		List<T> sampled = new ArrayList<>(maxPoints);
		for (int i = 0; i < maxPoints; i++) {
			int idx = (int) Math.round(i * (newestFirst.size() - 1.0) / (maxPoints - 1.0));
			sampled.add(newestFirst.get(idx));
		}
		Collections.reverse(sampled);
		return sampled;
	}

	private String computeOverallLevel(double kp, double kk, double speed, ProbabilitiesDto probs) {
		double maxK = Math.max(kp, kk);
		int g1 = probs.days().isEmpty() ? 0 : probs.days().get(0).g1();
		if (maxK >= 7.0 || speed >= 750.0) {
			return "SEVERE";
		}
		if (maxK >= 5.0 || speed >= 600.0 || g1 >= 60) {
			return "WARNING";
		}
		if (maxK >= 4.0 || speed >= 500.0 || g1 >= 30) {
			return "WATCH";
		}
		return "CALM";
	}

	private String cleanSummary(String raw) {
		if (raw == null) {
			return "";
		}
		return raw.replaceAll("<[^>]+>", " ")
				.replaceAll("(?<!\\s)(향후\\s*24시간)", " / $1")
				.replaceAll("\\s+", " ")
				.trim();
	}

	private boolean isValid(double v) {
		return Double.isFinite(v) && v > MISSING_VALUE_THRESHOLD;
	}

	private int parseIntSafe(String raw) {
		try {
			return Integer.parseInt(raw.trim());
		} catch (Exception e) {
			return 0;
		}
	}

	private double round1(double v) {
		return Math.round(v * 10.0) / 10.0;
	}

	private double round2(double v) {
		return Math.round(v * 100.0) / 100.0;
	}
}

package com.parker.spaceweather.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.Day27PointDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.DayProbDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.ForecastSummaryDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.GeomagneticDto;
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
import com.parker.spaceweather.service.KasaDay27Parser;
import com.parker.spaceweather.service.KasaDay3Parser;
import com.parker.spaceweather.service.NoaaImfParser;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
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

	private final String baseUrl;
	private final String noaaImfUrl;
	private final Duration requestTimeout;
	private final HttpClient httpClient;
	private final ObjectMapper objectMapper;
	private final KasaDay3Parser day3Parser;
	private final KasaDay27Parser day27Parser;
	private final NoaaImfParser noaaImfParser;
	private final ExecutorService virtualExecutor = Executors.newVirtualThreadPerTaskExecutor();

	public KasaApiClient(
			@Value("${parker.kasa.base-url:https://spaceweather.kasa.go.kr/api}") String baseUrl,
			@Value("${parker.noaa.imf-url:https://services.swpc.noaa.gov/json/rtsw/rtsw_mag_1m.json}") String noaaImfUrl,
			@Value("${parker.kasa.connect-timeout-ms:5000}") long connectTimeoutMs,
			@Value("${parker.kasa.request-timeout-ms:8000}") long requestTimeoutMs,
			ObjectMapper objectMapper,
			KasaDay3Parser day3Parser,
			KasaDay27Parser day27Parser,
			NoaaImfParser noaaImfParser
	) {
		this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
		this.noaaImfUrl = noaaImfUrl;
		this.requestTimeout = Duration.ofMillis(requestTimeoutMs);
		this.objectMapper = objectMapper;
		this.day3Parser = day3Parser;
		this.day27Parser = day27Parser;
		this.noaaImfParser = noaaImfParser;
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
		CompletableFuture<JsonNode> day27F = fetchAsync("/forecast/day27?count=1");
		CompletableFuture<JsonNode> jejuF = fetchAsync("/magnetism/jeju");
		CompletableFuture<JsonNode> ionoF = fetchAsync("/ionosphere/icheon");
		CompletableFuture<JsonNode> imfF = fetchAsyncUrl(noaaImfUrl, "NOAA IMF");

		CompletableFuture.allOf(kindexF, probF, aceSwF, dayF, day3F, day27F, jejuF, ionoF, imfF).join();

		JsonNode kindexNode = kindexF.join();
		JsonNode probNode = probF.join();
		JsonNode aceSwNode = aceSwF.join();
		JsonNode dayNode = dayF.join();
		JsonNode day3Node = day3F.join();
		JsonNode day27Node = day27F.join();
		JsonNode jejuNode = jejuF.join();
		JsonNode ionoNode = ionoF.join();
		JsonNode imfNode = imfF.join();

		int successCount = 0;
		for (JsonNode n : new JsonNode[]{kindexNode, probNode, aceSwNode, dayNode, day3Node, day27Node, jejuNode, ionoNode}) {
			if (n != null && !n.path("Error").asBoolean(false)) {
				successCount++;
			}
		}
		if (imfNode != null && imfNode.isArray() && !imfNode.isEmpty()) {
			successCount++;
		}

		String sourceStatus = successCount == 9 ? "LIVE" : (successCount > 0 ? "PARTIAL" : "FALLBACK");

		GeomagneticDto geo = parseGeomagnetic(kindexNode);
		ProbabilitiesDto probs = parseProbabilities(probNode);
		SolarWindDto solarWind = parseSolarWind(aceSwNode);
		InterplanetaryMagDto imf = noaaImfParser.parse(imfNode);
		JejuMagnetismDto jeju = parseJejuMagnetism(jejuNode);
		IonosphereDto ionosphere = parseIonosphere(ionoNode);

		String dayTitle = "";
		String daySummary = "";
		String day3Title = "";
		String writer = "";
		List<SunspotDto> sunspots = List.of();
		List<Day27PointDto> outlook27 = List.of();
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

		if (day27Node != null && day27Node.path("list").isArray() && !day27Node.path("list").isEmpty()) {
			outlook27 = day27Parser.parseForecast(day27Node.path("list").get(0).path("content").asText(""));
		}

		if (sunspots.isEmpty() && "FALLBACK".equals(sourceStatus)) {
			sunspots = List.of(new SunspotDto("4592", "N17W42", 17.0, -42.0, "유지(10→10)", "유지(1→1)"));
		}

		String overallLevel = computeOverallLevel(geo.kpCurrent(), geo.kkCurrent(), solarWind.bulkSpeed(), probs);
		String fetchedAt = Instant.now().truncatedTo(ChronoUnit.SECONDS).toString();

		return new SpaceWeatherSnapshotDto(
				"LIVE",
				fetchedAt,
				sourceStatus,
				overallLevel,
				geo,
				solarWind,
				imf,
				probs,
				jeju,
				ionosphere,
				sunspots,
				sectorImpacts,
				new ForecastSummaryDto(dayTitle, daySummary, day3Title, writer),
				outlook27
		);
	}

	private CompletableFuture<JsonNode> fetchAsync(String path) {
		return fetchAsyncUrl(baseUrl + path, "KASA API " + path);
	}

	private CompletableFuture<JsonNode> fetchAsyncUrl(String url, String label) {
		return CompletableFuture.supplyAsync(() -> fetchUrlJson(url, label), virtualExecutor);
	}

	private JsonNode fetchUrlJson(String url, String label) {
		try {
			HttpRequest request = HttpRequest.newBuilder()
					.uri(URI.create(url))
					.timeout(requestTimeout)
					.header("Accept", "application/json")
					.GET()
					.build();
			HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
			if (response.statusCode() != 200) {
				log.warn("{} returned status {}", label, response.statusCode());
				return null;
			}
			return objectMapper.readTree(response.body());
		} catch (Exception e) {
			log.warn("{} request failed: {}", label, e.getMessage());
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
		return new ProbabilitiesDto(KasaTimes.kstStampToUtc(p.path("date").asText("")), days);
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

	private IonosphereDto parseIonosphere(JsonNode root) {
		if (root == null || !root.path("Data").isArray()) {
			return emptyIonosphere();
		}
		TreeMap<String, List<JsonNode>> byTime = new TreeMap<>();
		double s4Max24 = 0.0;
		for (JsonNode item : root.path("Data")) {
			String time = item.path("Time").asText("");
			if (time.isBlank()) {
				continue;
			}
			byTime.computeIfAbsent(time, k -> new ArrayList<>()).add(item);
			double s4 = item.path("S4").asDouble(Double.NaN);
			if (isValid(s4) && s4 >= 0 && s4 > s4Max24) {
				s4Max24 = s4;
			}
		}
		if (byTime.isEmpty()) {
			return emptyIonosphere();
		}
		List<IonospherePointDto> pointsNewestFirst = new ArrayList<>();
		int latestSatCount = 0;
		double latestS4Avg = 0.0;
		double latestS4Max = 0.0;
		double latestTecAvg = 0.0;
		double latestTecMax = 0.0;
		String latestTime = byTime.lastKey();

		List<String> timesDesc = new ArrayList<>(byTime.keySet());
		Collections.reverse(timesDesc);
		int stride = Math.max(1, timesDesc.size() / 120);
		for (int i = 0; i < timesDesc.size(); i++) {
			String t = timesDesc.get(i);
			boolean isLatest = i == 0;
			if (!isLatest && i % stride != 0) {
				continue;
			}
			List<JsonNode> rows = byTime.get(t);
			double s4Sum = 0.0;
			int s4Count = 0;
			double s4Max = 0.0;
			double tecSum = 0.0;
			int tecCount = 0;
			double tecMax = 0.0;
			for (JsonNode row : rows) {
				double s4 = row.path("S4").asDouble(Double.NaN);
				if (isValid(s4) && s4 >= 0) {
					s4Sum += s4;
					s4Count++;
					if (s4 > s4Max) {
						s4Max = s4;
					}
				}
				double satTec = averageValidTec(row);
				if (satTec > 0) {
					tecSum += satTec;
					tecCount++;
					if (satTec > tecMax) {
						tecMax = satTec;
					}
				}
			}
			double s4Avg = s4Count > 0 ? s4Sum / s4Count : 0.0;
			double tecAvg = tecCount > 0 ? tecSum / tecCount : 0.0;
			pointsNewestFirst.add(new IonospherePointDto(t, round3(s4Avg), round3(s4Max), round1(tecAvg)));
			if (isLatest) {
				latestSatCount = rows.size();
				latestS4Avg = round3(s4Avg);
				latestS4Max = round3(s4Max);
				latestTecAvg = round1(tecAvg);
				latestTecMax = round1(tecMax);
			}
		}

		return new IonosphereDto(
				latestTime,
				latestSatCount,
				latestS4Avg,
				latestS4Max,
				round3(s4Max24),
				latestTecAvg,
				latestTecMax,
				downsampleAscending(pointsNewestFirst, MAX_TREND_POINTS)
		);
	}

	private IonosphereDto emptyIonosphere() {
		return new IonosphereDto("", 0, 0.0, 0.0, 0.0, 0.0, 0.0, List.of());
	}

	private double averageValidTec(JsonNode row) {
		double sum = 0.0;
		int count = 0;
		for (String field : new String[]{"TEC0", "TEC15", "TEC30", "TEC45"}) {
			double v = row.path(field).asDouble(Double.NaN);
			if (isValid(v) && v > 0) {
				sum += v;
				count++;
			}
		}
		return count > 0 ? sum / count : 0.0;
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

	private double round3(double v) {
		return Math.round(v * 1000.0) / 1000.0;
	}
}

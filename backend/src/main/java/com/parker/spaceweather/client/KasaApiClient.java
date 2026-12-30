package com.parker.spaceweather.client;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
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
import java.io.IOException;
import java.io.InputStream;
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
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.function.Function;
import java.util.zip.GZIPInputStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class KasaApiClient {

	private static final Logger log = LoggerFactory.getLogger(KasaApiClient.class);
	private static final double MISSING_VALUE_THRESHOLD = -90000.0;
	private static final int MAX_TREND_POINTS = 30;
	/** Jeju sends one row a second, about 5 MB for 14 hours. Only the newest 3 hours are used, so only those are read. */
	private static final int JEJU_ROWS = 10800;
	/** How long the last measurement may stand in while its feed keeps failing. */
	private static final Duration KEEP_MEASUREMENT = Duration.ofHours(1);

	private final String baseUrl;
	private final String noaaImfUrl;
	private final Duration requestTimeout;
	private final Duration downloadTimeout;
	private final HttpClient httpClient;
	private final ObjectMapper objectMapper;
	private final KasaDay3Parser day3Parser;
	private final KasaDay27Parser day27Parser;
	private final NoaaImfParser noaaImfParser;
	private final ExecutorService virtualExecutor = Executors.newVirtualThreadPerTaskExecutor();

	private final Feed<GeomagneticDto> kindex;
	private final Feed<ProbabilitiesDto> probabilities;
	private final Feed<SolarWindDto> solarWind;
	private final Feed<InterplanetaryMagDto> imf;
	private final Feed<JejuMagnetismDto> jeju;
	private final Feed<IonosphereDto> ionosphere;
	private final Feed<JsonNode> day;
	private final Feed<JsonNode> day3;
	private final Feed<JsonNode> day27;
	private final List<Feed<?>> feeds;

	public KasaApiClient(
			@Value("${parker.kasa.base-url:https://spaceweather.kasa.go.kr/api}") String baseUrl,
			@Value("${parker.noaa.imf-url:https://services.swpc.noaa.gov/json/rtsw/rtsw_mag_1m.json}") String noaaImfUrl,
			@Value("${parker.kasa.connect-timeout-ms:5000}") long connectTimeoutMs,
			@Value("${parker.kasa.request-timeout-ms:8000}") long requestTimeoutMs,
			@Value("${parker.kasa.download-timeout-ms:60000}") long downloadTimeoutMs,
			ObjectMapper objectMapper,
			KasaDay3Parser day3Parser,
			KasaDay27Parser day27Parser,
			NoaaImfParser noaaImfParser
	) {
		this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
		this.noaaImfUrl = noaaImfUrl;
		this.requestTimeout = Duration.ofMillis(requestTimeoutMs);
		this.downloadTimeout = Duration.ofMillis(downloadTimeoutMs);
		this.objectMapper = objectMapper;
		this.day3Parser = day3Parser;
		this.day27Parser = day27Parser;
		this.noaaImfParser = noaaImfParser;
		this.httpClient = HttpClient.newBuilder()
				.connectTimeout(Duration.ofMillis(connectTimeoutMs))
				.followRedirects(HttpClient.Redirect.NORMAL)
				.executor(virtualExecutor)
				.build();

		// Updated at least every few minutes. Kp and Kk belong here too: a new Kp appears first and its Kk follows later.
		this.kindex = frequent("/kindex", this::parseGeomagnetic);
		this.solarWind = frequent("/ace/sw", this::parseSolarWind);
		this.jeju = new Feed<>("/magnetism/jeju", KEEP_MEASUREMENT,
				() -> parseJejuMagnetism(fetchKasa("/magnetism/jeju", JEJU_ROWS)), (v, at) -> null);
		// A new quarter-hour is added every 15 minutes.
		this.ionosphere = new Feed<>("/ionosphere/icheon", KEEP_MEASUREMENT,
				() -> parseIonosphere(fetchKasa("/ionosphere/icheon")), (v, at) -> at.plus(Duration.ofMinutes(15)));
		this.imf = new Feed<>("NOAA IMF", KEEP_MEASUREMENT, () -> parseImf(fetchUrlJson(noaaImfUrl, "NOAA IMF")), (v, at) -> null);
		// Stamped about once a day so far, but it may be revised, so it is looked at every hour.
		this.probabilities = new Feed<>("/prob", Duration.ofDays(1),
				() -> parseProbabilities(fetchKasa("/prob")), (v, at) -> at.plus(Duration.ofHours(1)));
		this.day = forecast("/forecast/day?count=1", Duration.ofHours(3));
		this.day3 = forecast("/forecast/day3?count=1", Duration.ofDays(1));
		this.day27 = forecast("/forecast/day27?count=1", Duration.ofDays(7));
		this.feeds = List.of(kindex, probabilities, solarWind, day, day3, day27, jeju, ionosphere, imf);
	}

	private <T> Feed<T> frequent(String path, Function<JsonNode, T> parse) {
		return new Feed<>(path, KEEP_MEASUREMENT, () -> parse.apply(fetchKasa(path)), (v, at) -> null);
	}

	/** A forecast is asked for again once the next issue should be out, then every few minutes until it is. */
	private Feed<JsonNode> forecast(String path, Duration issuedEvery) {
		return new Feed<>(path, issuedEvery.multipliedBy(2), () -> firstListItem(fetchKasa(path)),
				(item, at) -> nextIssue(item.path("date").asText(""), issuedEvery, at));
	}

	static Instant nextIssue(String issuedKst, Duration issuedEvery, Instant askedAt) {
		Instant issued = KasaTimes.kstMinuteToInstant(issuedKst);
		if (issued == null || issued.isAfter(askedAt)) {
			return null;
		}
		return issued.plus(issuedEvery);
	}

	/**
	 * Asks every feed that is due, or all of them with {@code force}.
	 * Each result completes when its feed has answered, failed or run out of time; {@link #snapshot()} can be read before that.
	 */
	public List<CompletableFuture<Void>> refresh(boolean force) {
		Instant now = Instant.now();
		return feeds.stream().map(feed -> feed.refresh(now, force, virtualExecutor)).toList();
	}

	/** Asks again only the feeds that just failed and have waited long enough. {@code onArrived} runs for each that now answers. */
	public void retryFailed(Runnable onArrived) {
		Instant now = Instant.now();
		for (Feed<?> feed : feeds) {
			if (feed.isRetryDue(now)) {
				feed.refresh(now, false, virtualExecutor).thenRunAsync(() -> {
					if (feed.isOk()) {
						onArrived.run();
					}
				}, virtualExecutor);
			}
		}
	}

	/** Puts together the newest value of each feed. */
	public SpaceWeatherSnapshotDto snapshot() {
		Instant now = Instant.now();
		long okCount = feeds.stream().filter(Feed::isOk).count();
		String sourceStatus = okCount == feeds.size() ? "LIVE" : (okCount > 0 ? "PARTIAL" : "FALLBACK");

		GeomagneticDto geo = orElse(kindex.value(now), new GeomagneticDto(2.0, 2.0, 3.0, 3.0, "", List.of()));
		ProbabilitiesDto probs = orElse(probabilities.value(now), new ProbabilitiesDto("", List.of(
				new DayProbDto(1, 1, 1, 1, 1, 10, 1),
				new DayProbDto(2, 1, 1, 1, 1, 10, 1),
				new DayProbDto(3, 1, 1, 1, 1, 10, 1)
		)));
		SolarWindDto wind = orElse(solarWind.value(now), new SolarWindDto(380.0, 10.0, 45000.0, "", List.of()));
		InterplanetaryMagDto imfNow = orElse(imf.value(now), new InterplanetaryMagDto("", "", 0.0, 0.0, 0.0, 0.0, List.of()));
		JejuMagnetismDto jejuNow = orElse(jeju.value(now), new JejuMagnetismDto("", 32100.0, -3580.0, 37100.0, 49200.0, List.of()));
		IonosphereDto ionosphereNow = orElse(ionosphere.value(now), new IonosphereDto("", 0, 0.0, 0.0, 0.0, 0.0, 0.0, List.of()));
		JsonNode dayItem = day.value(now);
		JsonNode day3Item = day3.value(now);
		JsonNode day27Item = day27.value(now);

		String dayTitle = "";
		String daySummary = "";
		String day3Title = "";
		String writer = "";
		List<SunspotDto> sunspots = List.of();
		List<Day27PointDto> outlook27 = List.of();
		Map<String, String> sectorImpacts = KasaDay3Parser.defaultSectorImpacts();

		if (dayItem != null) {
			dayTitle = dayItem.path("subject").asText("");
			daySummary = cleanSummary(dayItem.path("content").asText(""));
			writer = dayItem.path("writer").asText("");
		}

		if (day3Item != null) {
			day3Title = day3Item.path("subject").asText("");
			if (writer.isBlank()) {
				writer = day3Item.path("writer").asText("");
			}
			String content = day3Item.path("content").asText("");
			sunspots = day3Parser.parseSunspots(content);
			sectorImpacts = day3Parser.parseSectorImpacts(content);
		}

		if (day27Item != null) {
			outlook27 = day27Parser.parseForecast(day27Item.path("content").asText(""));
		}

		if (sunspots.isEmpty() && "FALLBACK".equals(sourceStatus)) {
			sunspots = List.of(new SunspotDto("4592", "N17W42", 17.0, -42.0, "유지(10→10)", "유지(1→1)"));
		}

		String overallLevel = geomagneticLevel(geo.kpCurrent());
		String fetchedAt = now.truncatedTo(ChronoUnit.SECONDS).toString();

		return new SpaceWeatherSnapshotDto(
				"LIVE",
				fetchedAt,
				sourceStatus,
				overallLevel,
				geo,
				wind,
				imfNow,
				probs,
				jejuNow,
				ionosphereNow,
				sunspots,
				sectorImpacts,
				new ForecastSummaryDto(dayTitle, daySummary, day3Title, writer),
				outlook27
		);
	}

	private static <T> T orElse(T value, T standIn) {
		return value != null ? value : standIn;
	}

	private JsonNode fetchKasa(String path) {
		return fetchKasa(path, Integer.MAX_VALUE);
	}

	private JsonNode fetchKasa(String path, int maxRows) {
		JsonNode root = fetchUrlJson(baseUrl + path, "KASA API " + path, maxRows);
		return root != null && root.path("Error").asBoolean(false) ? null : root;
	}

	private static JsonNode firstListItem(JsonNode root) {
		return root == null ? null : root.path("list").get(0);
	}

	private InterplanetaryMagDto parseImf(JsonNode root) {
		InterplanetaryMagDto parsed = noaaImfParser.parse(root);
		return parsed.observedAt().isBlank() ? null : parsed;
	}

	private JsonNode fetchUrlJson(String url, String label) {
		return fetchUrlJson(url, label, Integer.MAX_VALUE);
	}

	/** The request timeout stops at the response headers, so the download as a whole gets a limit of its own. */
	private JsonNode fetchUrlJson(String url, String label, int maxRows) {
		Future<JsonNode> download = virtualExecutor.submit(() -> download(url, label, maxRows));
		try {
			return download.get(downloadTimeout.toMillis(), TimeUnit.MILLISECONDS);
		} catch (TimeoutException e) {
			log.warn("{} given up after {} ms", label, downloadTimeout.toMillis());
		} catch (ExecutionException e) {
			log.warn("{} request failed: {}", label, e.getCause().toString());
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		} finally {
			download.cancel(true);
		}
		return null;
	}

	private JsonNode download(String url, String label, int maxRows) throws IOException, InterruptedException {
		HttpRequest request = HttpRequest.newBuilder()
				.uri(URI.create(url))
				.timeout(requestTimeout)
				.header("Accept", "application/json")
				.header("Accept-Encoding", "gzip")
				.GET()
				.build();
		HttpResponse<InputStream> response = httpClient.send(request, HttpResponse.BodyHandlers.ofInputStream());
		try (InputStream raw = response.body()) {
			if (response.statusCode() != 200) {
				log.warn("{} returned status {}", label, response.statusCode());
				return null;
			}
			boolean gzip = response.headers().firstValue("Content-Encoding").orElse("").equalsIgnoreCase("gzip");
			InputStream body = gzip ? new GZIPInputStream(raw) : raw;
			return maxRows == Integer.MAX_VALUE ? objectMapper.readTree(body) : readNewestRows(body, maxRows);
		}
	}

	/** Reads a KASA answer up to the given number of "Data" rows, newest first, and leaves the rest undownloaded. */
	private JsonNode readNewestRows(InputStream body, int maxRows) throws IOException {
		ObjectNode root = objectMapper.createObjectNode();
		try (JsonParser parser = objectMapper.createParser(body)) {
			if (parser.nextToken() != JsonToken.START_OBJECT) {
				return null;
			}
			while (parser.nextToken() == JsonToken.FIELD_NAME) {
				String field = parser.currentName();
				if (parser.nextToken() != JsonToken.START_ARRAY || !field.equals("Data")) {
					root.set(field, parser.readValueAsTree());
					continue;
				}
				ArrayNode rows = root.putArray(field);
				while (parser.nextToken() != JsonToken.END_ARRAY) {
					rows.add(parser.<JsonNode>readValueAsTree());
					if (rows.size() >= maxRows) {
						return root;
					}
				}
			}
		}
		return root;
	}

	private GeomagneticDto parseGeomagnetic(JsonNode root) {
		if (root == null || !root.has("Kindex")) {
			return null;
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
			return null;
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
			return null;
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
			return null;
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
			return null;
		}
		List<MagPointDto> valid = new ArrayList<>();
		JsonNode data = root.path("Data");
		int maxLookback = Math.min(data.size(), JEJU_ROWS);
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
			return null;
		}
		MagPointDto latest = valid.get(0);
		List<MagPointDto> trend = downsampleAscending(valid, MAX_TREND_POINTS);
		return new JejuMagnetismDto(latest.time(), latest.hx(), latest.hy(), latest.hz(), latest.totalF(), trend);
	}

	private IonosphereDto parseIonosphere(JsonNode root) {
		if (root == null || !root.path("Data").isArray()) {
			return null;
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
			return null;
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

	/**
	 * The official KASA and NOAA storm grades G1 to G5, by the measured Kp. Below them, Kp 4 is "a little active", as NICT names it.
	 * Kp comes in thirds and counts as the nearest whole number (4.67 is "5-", so G1); only 9- (8.67) stays in G4.
	 */
	static String geomagneticLevel(double kp) {
		if (kp >= 9.0) {
			return "G5";
		}
		return switch ((int) Math.round(kp)) {
			case 9, 8 -> "G4";
			case 7 -> "G3";
			case 6 -> "G2";
			case 5 -> "G1";
			case 4 -> "ACTIVE";
			default -> "QUIET";
		};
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

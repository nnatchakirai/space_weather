package com.parker.spaceweather.client;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto;
import com.parker.spaceweather.service.KasaDay27Parser;
import com.parker.spaceweather.service.KasaDay3Parser;
import com.parker.spaceweather.service.NoaaImfParser;
import com.sun.net.httpserver.HttpServer;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.zip.GZIPOutputStream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Runs the client against a local stand-in for KASA and NOAA. */
class KasaApiClientTest {

	private static final String JEJU = "/api/magnetism/jeju";

	private final Map<String, String> bodies = new ConcurrentHashMap<>(Map.of(
			"/api/kindex", """
					{"Error":false,"Kindex":{"Time":"2026-12-24 06:00:00","CurrentP":5.67,"CurrentK":5.0,"Max24P":5.67,"Max24K":5.0,"Recent":[]}}""",
			"/api/prob", """
					{"Error":false,"prob":{"date":"2026-12-24 10:18:31","G1MD1":"50"}}""",
			"/api/ace/sw", """
					{"LastUpdate":"202612241006","Data":[{"Time":"202612241006","BulkSpeed":594.8,"ProtonDensity":2.5,"IonTemp":239700}]}""",
			"/api/forecast/day", """
					{"list":[{"date":"2026-12-24 18:00","subject":"1일 예보","content":"요약","writer":"예보관"}]}""",
			"/api/forecast/day3", """
					{"list":[{"date":"2026-12-24 11:00","subject":"3일 예보","content":"","writer":"예보관"}]}""",
			"/api/forecast/day27", """
					{"list":[{"date":"2026-12-22 11:00","subject":"27일 예보","content":"","writer":"예보관"}]}""",
			JEJU, """
					{"Data":[{"Time":"20261224101652","Raw_Hx":32054.9,"Raw_Hy":-3576.1,"Raw_Hz":37117.3,"Raw_F":49165.5}]}""",
			"/api/ionosphere/icheon", """
					{"Data":[{"Time":"2026-12-24 10:00:00","PRN":30,"S4":0.27,"TEC0":37.6}]}""",
			"/noaa", """
					[{"time_tag":"2026-12-24T09:59:00","active":true,"source":"SOLAR1","bt":7.61,"bx_gsm":-6.62,"by_gsm":2.98,"bz_gsm":-2.17}]"""
	));
	private final CountDownLatch testOver = new CountDownLatch(1);
	private volatile boolean jejuStalls;
	private volatile boolean gzip;
	private HttpServer server;
	private ExecutorService serverThreads;

	@BeforeEach
	void startServer() throws IOException {
		server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
		serverThreads = Executors.newVirtualThreadPerTaskExecutor();
		server.setExecutor(serverThreads);
		server.createContext("/", exchange -> {
			String path = exchange.getRequestURI().getPath();
			byte[] body = bodies.get(path).getBytes(StandardCharsets.UTF_8);
			if (gzip) {
				ByteArrayOutputStream packed = new ByteArrayOutputStream();
				try (GZIPOutputStream out = new GZIPOutputStream(packed)) {
					out.write(body);
				}
				body = packed.toByteArray();
				exchange.getResponseHeaders().add("Content-Encoding", "gzip");
			}
			exchange.sendResponseHeaders(200, body.length);
			if (path.equals(JEJU) && jejuStalls) {
				// Headers and a first piece arrive, then nothing more.
				exchange.getResponseBody().write(body, 0, 10);
				exchange.getResponseBody().flush();
				try {
					testOver.await();
				} catch (InterruptedException e) {
					Thread.currentThread().interrupt();
				}
			} else {
				exchange.getResponseBody().write(body);
			}
			exchange.close();
		});
		server.start();
	}

	@AfterEach
	void stopServer() {
		testOver.countDown();
		server.stop(0);
		serverThreads.close();
	}

	private KasaApiClient client(long downloadTimeoutMs) {
		String root = "http://localhost:" + server.getAddress().getPort();
		ObjectMapper mapper = new ObjectMapper();
		return new KasaApiClient(root + "/api", root + "/noaa", 2000, 2000, downloadTimeoutMs,
				mapper, new KasaDay3Parser(), new KasaDay27Parser(), new NoaaImfParser());
	}

	private static CompletableFuture<Void> all(List<CompletableFuture<Void>> feeds) {
		return CompletableFuture.allOf(feeds.toArray(CompletableFuture[]::new));
	}

	@Test
	void readsEveryFeed() throws Exception {
		KasaApiClient client = client(5000);
		all(client.refresh(false)).get(5, TimeUnit.SECONDS);
		SpaceWeatherSnapshotDto snapshot = client.snapshot();
		assertEquals("LIVE", snapshot.sourceStatus());
		assertEquals("WARNING", snapshot.overallLevel());
		assertEquals(594.8, snapshot.solarWind().bulkSpeed());
		assertEquals(-2.17, snapshot.interplanetaryMag().bz());
		assertEquals(49165.5, snapshot.jejuMagnetism().totalF());
		assertEquals("1일 예보", snapshot.forecastSummary().dayTitle());
	}

	@Test
	void aStalledDownloadHoldsBackNothingElseAndIsGivenUp() throws Exception {
		jejuStalls = true;
		KasaApiClient client = client(1500);
		CompletableFuture<Void> all = all(client.refresh(false));
		assertThrows(TimeoutException.class, () -> all.get(1000, TimeUnit.MILLISECONDS));

		SpaceWeatherSnapshotDto early = client.snapshot();
		assertEquals("PARTIAL", early.sourceStatus());
		assertEquals(594.8, early.solarWind().bulkSpeed());
		assertEquals(-2.17, early.interplanetaryMag().bz());

		all.get(5, TimeUnit.SECONDS);
		assertTrue(all.isDone());
	}

	@Test
	void readsOnlyTheNewestJejuRows() throws Exception {
		String row = "{\"Time\":\"%s\",\"Raw_Hx\":1.0,\"Raw_Hy\":1.0,\"Raw_Hz\":1.0,\"Raw_F\":%d}";
		// The tail is not valid JSON, so this passes only if reading stops at the newest 10,800 rows.
		bodies.put(JEJU, "{\"Error\":false,\"Data\":[" + String.format(row, "newest", 49000)
				+ ("," + String.format(row, "older", 48000)).repeat(10800) + ",broken");
		KasaApiClient client = client(5000);
		all(client.refresh(false)).get(5, TimeUnit.SECONDS);
		SpaceWeatherSnapshotDto snapshot = client.snapshot();
		assertEquals("LIVE", snapshot.sourceStatus());
		assertEquals("newest", snapshot.jejuMagnetism().observedAt());
	}

	@Test
	void readsCompressedAnswers() throws Exception {
		gzip = true;
		KasaApiClient client = client(5000);
		all(client.refresh(false)).get(5, TimeUnit.SECONDS);
		assertEquals("LIVE", client.snapshot().sourceStatus());
	}

	@Test
	void aFailedFeedKeepsItsLastValue() throws Exception {
		KasaApiClient client = client(5000);
		all(client.refresh(false)).get(5, TimeUnit.SECONDS);
		bodies.put("/api/ace/sw", "{\"Error\":true}");
		all(client.refresh(true)).get(5, TimeUnit.SECONDS);
		SpaceWeatherSnapshotDto snapshot = client.snapshot();
		assertEquals("PARTIAL", snapshot.sourceStatus());
		assertEquals(594.8, snapshot.solarWind().bulkSpeed());
		assertFalse(snapshot.solarWind().trend().isEmpty());
	}

	@Test
	void retriesOnlyTheFailedFeedAfterAShortWait() throws Exception {
		String good = bodies.put("/api/ace/sw", "{\"Error\":true}");
		KasaApiClient client = client(5000);
		all(client.refresh(false)).get(5, TimeUnit.SECONDS);
		assertEquals("PARTIAL", client.snapshot().sourceStatus());
		bodies.put("/api/ace/sw", good);

		AtomicInteger arrivals = new AtomicInteger();
		client.retryFailed(arrivals::incrementAndGet);
		assertEquals("PARTIAL", client.snapshot().sourceStatus());

		long giveUp = System.nanoTime() + TimeUnit.SECONDS.toNanos(15);
		while (arrivals.get() == 0 && System.nanoTime() < giveUp) {
			Thread.sleep(200);
			client.retryFailed(arrivals::incrementAndGet);
		}
		assertEquals(1, arrivals.get());
		assertEquals("LIVE", client.snapshot().sourceStatus());
		assertEquals(594.8, client.snapshot().solarWind().bulkSpeed());
	}
}

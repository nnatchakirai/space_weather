package com.parker.spaceweather.client;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

class FeedTest {

	private static final Instant T0 = Instant.parse("2026-12-24T10:00:00Z");

	private static Instant minutes(long m) {
		return T0.plus(Duration.ofMinutes(m));
	}

	@Test
	void neverAsksMoreOftenThanEveryFiveMinutes() {
		AtomicInteger calls = new AtomicInteger();
		Feed<Integer> feed = new Feed<>("t", Duration.ofHours(1), calls::incrementAndGet,
				(v, at) -> at.plus(Duration.ofMinutes(1)));
		feed.refresh(T0, false, Runnable::run);
		feed.refresh(minutes(4), false, Runnable::run);
		assertEquals(1, calls.get());
		feed.refresh(minutes(5), false, Runnable::run);
		assertEquals(2, calls.get());
	}

	@Test
	void followsASlowerProviderUnlessForced() {
		AtomicInteger calls = new AtomicInteger();
		Feed<Integer> feed = new Feed<>("t", Duration.ofHours(1), calls::incrementAndGet,
				(v, at) -> at.plus(Duration.ofHours(3)));
		feed.refresh(T0, false, Runnable::run);
		feed.refresh(minutes(179), false, Runnable::run);
		assertEquals(1, calls.get());
		feed.refresh(minutes(10), true, Runnable::run);
		assertEquals(2, calls.get());
	}

	@Test
	void keepsTheLastValueWhileFailingThenDropsIt() {
		AtomicReference<String> next = new AtomicReference<>("good");
		Feed<String> feed = new Feed<>("t", Duration.ofHours(1), next::get, (v, at) -> null);
		feed.refresh(T0, false, Runnable::run);
		next.set(null);
		feed.refresh(minutes(5), false, Runnable::run);
		assertFalse(feed.isOk());
		assertEquals("good", feed.value(minutes(5)));
		assertNull(feed.value(minutes(61)));
	}

	@Test
	void retriesSoonAfterAFailureThenFallsBackToFiveMinutes() {
		AtomicInteger calls = new AtomicInteger();
		Feed<String> feed = new Feed<>("t", Duration.ofHours(1), () -> {
			calls.incrementAndGet();
			return null;
		}, (v, at) -> null);
		Instant now = T0;
		assertFalse(feed.isRetryDue(now));
		feed.refresh(now, false, Runnable::run);
		for (Duration wait : Feed.RETRY_DELAYS) {
			assertFalse(feed.isRetryDue(now.plus(wait).minusSeconds(1)));
			now = now.plus(wait).plusSeconds(1);
			assertTrue(feed.isRetryDue(now));
			feed.refresh(now, false, Runnable::run);
		}
		assertEquals(1 + Feed.RETRY_DELAYS.size(), calls.get());
		assertEquals(now.plus(Feed.MIN_INTERVAL), feed.due());
		assertFalse(feed.isRetryDue(now.plus(Feed.MIN_INTERVAL)));
	}

	@Test
	void stopsRetryingOnceItAnswers() {
		AtomicReference<String> next = new AtomicReference<>();
		Feed<String> feed = new Feed<>("t", Duration.ofHours(1), next::get, (v, at) -> null);
		feed.refresh(T0, false, Runnable::run);
		next.set("good");
		Instant retry = T0.plusSeconds(6);
		feed.refresh(retry, false, Runnable::run);
		assertEquals("good", feed.value(retry));
		assertFalse(feed.isRetryDue(retry.plusSeconds(60)));
		assertEquals(retry.plus(Feed.MIN_INTERVAL), feed.due());
	}

	@Test
	void joinsAFetchThatIsStillRunning() {
		List<Runnable> started = new ArrayList<>();
		Feed<String> feed = new Feed<>("t", Duration.ofHours(1), () -> "late", (v, at) -> null);
		var first = feed.refresh(T0, false, started::add);
		var second = feed.refresh(minutes(5), true, started::add);
		assertEquals(1, started.size());
		assertFalse(second.isDone());
		started.get(0).run();
		assertTrue(first.isDone() && second.isDone());
		assertEquals("late", feed.value(minutes(5)));
	}

	@Test
	void waitsForTheNextForecastIssue() {
		// 18:00 in Korea is 09:00 UTC, so the next three-hourly issue is due at 12:00 UTC.
		assertEquals(Instant.parse("2026-12-24T12:00:00Z"),
				KasaApiClient.nextIssue("2026-12-24 18:00", Duration.ofHours(3), T0));
		assertNull(KasaApiClient.nextIssue("unknown", Duration.ofHours(3), T0));
		assertNull(KasaApiClient.nextIssue("2027-12-24 18:00", Duration.ofHours(3), T0));
	}
}

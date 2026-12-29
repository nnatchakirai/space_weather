package com.parker.spaceweather.client;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executor;
import java.util.function.BiFunction;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * One provider feed. It remembers its last good value and when it is worth asking again,
 * so a slow or broken feed never holds back the others.
 */
final class Feed<T> {

	/** No feed that answers is asked more often than this, however often its provider updates. */
	static final Duration MIN_INTERVAL = Duration.ofMinutes(5);

	/** Waits after each failure in a row. Once they are used up, a failing feed goes back to {@link #MIN_INTERVAL}. */
	static final List<Duration> RETRY_DELAYS = List.of(
			Duration.ofSeconds(5),
			Duration.ofSeconds(10),
			Duration.ofSeconds(20),
			Duration.ofSeconds(40),
			Duration.ofSeconds(60));

	private static final Logger log = LoggerFactory.getLogger(Feed.class);

	private final String name;
	private final Duration keepFor;
	private final Supplier<T> fetch;
	private final BiFunction<T, Instant, Instant> nextDue;

	private T value;
	private Instant valueAt;
	private boolean lastAttemptOk;
	private int failuresInARow;
	private Instant due = Instant.EPOCH;
	private CompletableFuture<Void> running;

	/**
	 * @param keepFor how long the last good value may stand in while the feed keeps failing
	 * @param fetch   gives a value, or null when the feed has nothing usable
	 * @param nextDue when the provider should have something newer, from the value and the time it was asked for
	 */
	Feed(String name, Duration keepFor, Supplier<T> fetch, BiFunction<T, Instant, Instant> nextDue) {
		this.name = name;
		this.keepFor = keepFor;
		this.fetch = fetch;
		this.nextDue = nextDue;
	}

	/** Starts a fetch when one is due, or always with {@code force}. A fetch still under way is joined, not repeated. */
	synchronized CompletableFuture<Void> refresh(Instant now, boolean force, Executor executor) {
		if (running != null) {
			return running;
		}
		if (!force && now.isBefore(due)) {
			return CompletableFuture.completedFuture(null);
		}
		CompletableFuture<Void> attempt = new CompletableFuture<>();
		running = attempt;
		executor.execute(() -> {
			T fetched = null;
			long startedNanos = System.nanoTime();
			try {
				fetched = fetch.get();
			} catch (RuntimeException e) {
				log.warn("{} could not be read: {}", name, e.toString());
			} finally {
				finish(fetched, now, Duration.ofNanos(System.nanoTime() - startedNanos));
				attempt.complete(null);
			}
		});
		return attempt;
	}

	private synchronized void finish(T fetched, Instant askedAt, Duration took) {
		running = null;
		lastAttemptOk = fetched != null;
		// Counted from when it was asked, so a slow download does not miss the next round.
		Instant floor = askedAt.plus(MIN_INTERVAL);
		due = floor;
		if (fetched == null) {
			failuresInARow++;
			if (canRetrySoon()) {
				// Counted from when it failed, so a slow time-out still leaves the provider a pause.
				due = askedAt.plus(took).plus(RETRY_DELAYS.get(failuresInARow - 1));
			}
		} else {
			failuresInARow = 0;
			value = fetched;
			valueAt = askedAt;
			Instant next = nextDue.apply(fetched, askedAt);
			if (next != null && next.isAfter(floor)) {
				due = next;
			}
		}
	}

	private boolean canRetrySoon() {
		return failuresInARow > 0 && failuresInARow <= RETRY_DELAYS.size();
	}

	/** Whether the feed failed a moment ago and its short wait is over. */
	synchronized boolean isRetryDue(Instant now) {
		return running == null && canRetrySoon() && !now.isBefore(due);
	}

	/** The last good value, or null when there is none or it is too old to stand in. */
	synchronized T value(Instant now) {
		if (value == null || (!lastAttemptOk && valueAt.plus(keepFor).isBefore(now))) {
			return null;
		}
		return value;
	}

	/** Whether the last finished attempt gave a value. */
	synchronized boolean isOk() {
		return lastAttemptOk;
	}

	synchronized Instant due() {
		return due;
	}
}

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
 * 제공처 자료 하나를 맡는다. 마지막으로 받은 정상 값과 다시 물어볼 때를 기억하므로,
 * 느리거나 고장 난 자료가 다른 자료를 붙잡아 두지 않는다.
 */
final class Feed<T> {

	/** 정상으로 응답하는 자료는 제공처가 아무리 자주 갱신해도 이 간격보다 자주 요청하지 않는다. */
	static final Duration MIN_INTERVAL = Duration.ofMinutes(5);

	/** 연속으로 실패할 때마다 기다리는 시간. 다 쓰고 나면 실패 중인 자료도 {@link #MIN_INTERVAL} 간격으로 돌아간다. */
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
	 * @param keepFor 계속 실패하는 동안 마지막 정상 값을 대신 쓸 수 있는 시간
	 * @param fetch   값을 돌려준다. 쓸 만한 자료가 없으면 null
	 * @param nextDue 받은 값과 요청한 시각으로 계산한, 제공처에 새 자료가 나올 시각
	 */
	Feed(String name, Duration keepFor, Supplier<T> fetch, BiFunction<T, Instant, Instant> nextDue) {
		this.name = name;
		this.keepFor = keepFor;
		this.fetch = fetch;
		this.nextDue = nextDue;
	}

	/** 때가 되었으면 가져오기를 시작하고, {@code force}이면 항상 시작한다. 이미 진행 중이면 새로 시작하지 않고 그 결과를 함께 기다린다. */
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
		// 요청한 시각부터 세므로, 내려받기가 느려도 다음 차례를 놓치지 않는다.
		Instant floor = askedAt.plus(MIN_INTERVAL);
		due = floor;
		if (fetched == null) {
			failuresInARow++;
			if (canRetrySoon()) {
				// 실패한 시각부터 세므로, 시간 초과가 늦게 나도 제공처에 쉴 틈을 준다.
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

	/** 방금 실패했고 짧은 대기 시간이 끝났는지 여부. */
	synchronized boolean isRetryDue(Instant now) {
		return running == null && canRetrySoon() && !now.isBefore(due);
	}

	/** 마지막 정상 값. 값이 없거나 대신 쓰기에 너무 오래되었으면 null. */
	synchronized T value(Instant now) {
		if (value == null || (!lastAttemptOk && valueAt.plus(keepFor).isBefore(now))) {
			return null;
		}
		return value;
	}

	/** 마지막으로 끝난 시도에서 값을 받았는지 여부. */
	synchronized boolean isOk() {
		return lastAttemptOk;
	}

	synchronized Instant due() {
		return due;
	}
}

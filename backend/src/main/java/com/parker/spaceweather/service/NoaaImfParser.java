package com.parker.spaceweather.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.ImfPointDto;
import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.InterplanetaryMagDto;
import java.util.ArrayList;
import java.util.List;
import java.util.TreeMap;
import org.springframework.stereotype.Component;

@Component
public class NoaaImfParser {

	private static final int MAX_LOOKBACK = 360;
	private static final int MAX_TREND_POINTS = 30;

	public InterplanetaryMagDto parse(JsonNode root) {
		if (root == null || !root.isArray()) {
			return empty();
		}

		TreeMap<String, JsonNode> byTime = collectValid(root, true);
		if (byTime.isEmpty()) {
			byTime = collectValid(root, false);
		}
		if (byTime.isEmpty()) {
			return empty();
		}

		List<JsonNode> ordered = new ArrayList<>(byTime.values());
		int fromIndex = Math.max(0, ordered.size() - MAX_LOOKBACK);
		List<JsonNode> recent = ordered.subList(fromIndex, ordered.size());

		JsonNode latest = recent.get(recent.size() - 1);
		List<ImfPointDto> trend = downsampleAscending(recent, MAX_TREND_POINTS);

		return new InterplanetaryMagDto(
				latest.path("time_tag").asText(""),
				latest.path("source").asText(""),
				round2(latest.path("bt").asDouble()),
				round2(latest.path("bx_gsm").asDouble()),
				round2(latest.path("by_gsm").asDouble()),
				round2(latest.path("bz_gsm").asDouble()),
				trend
		);
	}

	private TreeMap<String, JsonNode> collectValid(JsonNode root, boolean activeOnly) {
		TreeMap<String, JsonNode> map = new TreeMap<>();
		for (JsonNode item : root) {
			if (activeOnly && !item.path("active").asBoolean(false)) {
				continue;
			}
			String time = item.path("time_tag").asText("");
			if (time.isBlank()) {
				continue;
			}
			JsonNode btNode = item.path("bt");
			JsonNode bxNode = item.path("bx_gsm");
			JsonNode byNode = item.path("by_gsm");
			JsonNode bzNode = item.path("bz_gsm");
			// Check isNumber() explicitly so JSON null is skipped instead of coerced to 0.0.
			if (!btNode.isNumber() || !bxNode.isNumber() || !byNode.isNumber() || !bzNode.isNumber()) {
				continue;
			}
			double bt = btNode.asDouble();
			double bx = bxNode.asDouble();
			double by = byNode.asDouble();
			double bz = bzNode.asDouble();
			if (!Double.isFinite(bt) || bt < 0
					|| !Double.isFinite(bx) || !Double.isFinite(by) || !Double.isFinite(bz)) {
				continue;
			}
			map.put(time, item);
		}
		return map;
	}

	private List<ImfPointDto> downsampleAscending(List<JsonNode> ascending, int maxPoints) {
		if (ascending.size() <= maxPoints) {
			List<ImfPointDto> points = new ArrayList<>(ascending.size());
			for (JsonNode item : ascending) {
				points.add(toPoint(item));
			}
			return points;
		}
		List<ImfPointDto> sampled = new ArrayList<>(maxPoints);
		for (int i = 0; i < maxPoints; i++) {
			int idx = (int) Math.round(i * (ascending.size() - 1.0) / (maxPoints - 1.0));
			sampled.add(toPoint(ascending.get(idx)));
		}
		return sampled;
	}

	private ImfPointDto toPoint(JsonNode item) {
		return new ImfPointDto(
				item.path("time_tag").asText(""),
				round2(item.path("bt").asDouble()),
				round2(item.path("bz_gsm").asDouble())
		);
	}

	private InterplanetaryMagDto empty() {
		return new InterplanetaryMagDto("", "", 0.0, 0.0, 0.0, 0.0, List.of());
	}

	private double round2(double v) {
		return Math.round(v * 100.0) / 100.0;
	}
}

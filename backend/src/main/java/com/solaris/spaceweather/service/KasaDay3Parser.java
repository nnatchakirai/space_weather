package com.solaris.spaceweather.service;

import com.solaris.spaceweather.dto.SpaceWeatherSnapshotDto.SunspotDto;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

@Component
public class KasaDay3Parser {

	private static final Pattern SUNSPOT_ROW = Pattern.compile(
			"<tr>\\s*<td>\\s*(\\d{3,6})\\s*</td>\\s*<td>\\s*([NS]\\d{1,2}[EW]\\d{1,2})\\s*</td>\\s*<td>\\s*([^<]+?)\\s*</td>\\s*<td>\\s*([^<]+?)\\s*</td>\\s*</tr>",
			Pattern.CASE_INSENSITIVE
	);

	private static final Pattern COORD_PATTERN = Pattern.compile("^([NS])(\\d{1,2})([EW])(\\d{1,2})$");

	private static final Pattern SECTOR_SECTION = Pattern.compile(
			"분야별 영향 가능성</h4>.*?<table>.*?<tr>\\s*<td>([^<]+)</td>\\s*<td>([^<]+)</td>\\s*<td>([^<]+)</td>\\s*<td>([^<]+)</td>\\s*<td>([^<]+)</td>\\s*</tr>",
			Pattern.CASE_INSENSITIVE | Pattern.DOTALL
	);

	public List<SunspotDto> parseSunspots(String content) {
		List<SunspotDto> result = new ArrayList<>();
		if (content == null || content.isBlank()) {
			return result;
		}
		Matcher matcher = SUNSPOT_ROW.matcher(content);
		while (matcher.find()) {
			String number = matcher.group(1).trim();
			String location = matcher.group(2).trim().toUpperCase();
			String sizeChange = matcher.group(3).trim();
			String magneticChange = matcher.group(4).trim();
			double[] latLon = parseCoordinates(location);
			result.add(new SunspotDto(number, location, latLon[0], latLon[1], sizeChange, magneticChange));
		}
		return result;
	}

	public Map<String, String> parseSectorImpacts(String content) {
		Map<String, String> impacts = defaultSectorImpacts();
		if (content == null || content.isBlank()) {
			return impacts;
		}
		Matcher matcher = SECTOR_SECTION.matcher(content);
		if (matcher.find()) {
			impacts.put("satellite", mapImpactLevel(matcher.group(1)));
			impacts.put("aviation", mapImpactLevel(matcher.group(2)));
			impacts.put("navigation", mapImpactLevel(matcher.group(3)));
			impacts.put("power", mapImpactLevel(matcher.group(4)));
			impacts.put("broadcast", mapImpactLevel(matcher.group(5)));
		}
		return impacts;
	}

	public static Map<String, String> defaultSectorImpacts() {
		Map<String, String> map = new LinkedHashMap<>();
		map.put("satellite", "LOW");
		map.put("aviation", "LOW");
		map.put("navigation", "LOW");
		map.put("power", "LOW");
		map.put("broadcast", "LOW");
		return map;
	}

	private double[] parseCoordinates(String location) {
		Matcher m = COORD_PATTERN.matcher(location);
		if (!m.matches()) {
			return new double[]{0.0, 0.0};
		}
		double lat = Double.parseDouble(m.group(2));
		if ("S".equals(m.group(1))) {
			lat = -lat;
		}
		double lon = Double.parseDouble(m.group(4));
		if ("W".equals(m.group(3))) {
			lon = -lon;
		}
		return new double[]{lat, lon};
	}

	private String mapImpactLevel(String raw) {
		if (raw == null) {
			return "LOW";
		}
		String trimmed = raw.trim();
		if (trimmed.contains("높음") || trimmed.contains("매우")) {
			return "HIGH";
		}
		if (trimmed.contains("보통") || trimmed.contains("주의") || trimmed.contains("중간")) {
			return "MODERATE";
		}
		return "LOW";
	}
}

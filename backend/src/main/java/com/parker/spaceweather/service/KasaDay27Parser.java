package com.parker.spaceweather.service;

import com.parker.spaceweather.dto.SpaceWeatherSnapshotDto.Day27PointDto;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

@Component
public class KasaDay27Parser {

	private static final Pattern FIRST_TABLE = Pattern.compile(
			"<table[^>]*>(.*?)</table>",
			Pattern.CASE_INSENSITIVE | Pattern.DOTALL
	);

	// 날짜, 2.8GHz 전파 세기, 일 최대 Kp를 찾는다. "<td>시험null</td>"처럼 깨진 칸이 있어도 처리한다.
	private static final Pattern FORECAST_ROW = Pattern.compile(
			"<td>\\s*(\\d{4}-\\d{2}-\\d{2})\\s*</td>\\s*<td>\\s*(\\d+(?:\\.\\d+)?)\\s*</td>\\s*<td>\\s*(\\d+(?:\\.\\d+)?)\\s*</td>",
			Pattern.CASE_INSENSITIVE
	);

	public List<Day27PointDto> parseForecast(String content) {
		List<Day27PointDto> result = new ArrayList<>();
		if (content == null || content.isBlank()) {
			return result;
		}
		Matcher tableMatcher = FIRST_TABLE.matcher(content);
		if (!tableMatcher.find()) {
			return result;
		}
		Matcher rowMatcher = FORECAST_ROW.matcher(tableMatcher.group(1));
		while (rowMatcher.find()) {
			String date = rowMatcher.group(1).trim();
			int flux = (int) Math.round(Double.parseDouble(rowMatcher.group(2).trim()));
			double maxKp = Math.round(Double.parseDouble(rowMatcher.group(3).trim()) * 100.0) / 100.0;
			result.add(new Day27PointDto(date, flux, maxKp));
		}
		return result;
	}
}

package com.solaris.spaceweather.controller;

import com.solaris.spaceweather.domain.WeatherSnapshotEntity;
import com.solaris.spaceweather.dto.SpaceWeatherSnapshotDto;
import com.solaris.spaceweather.service.SpaceWeatherService;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*")
public class SpaceWeatherController {

	private final SpaceWeatherService spaceWeatherService;

	public SpaceWeatherController(SpaceWeatherService spaceWeatherService) {
		this.spaceWeatherService = spaceWeatherService;
	}

	@GetMapping("/health")
	public Map<String, Object> health() {
		return Map.of("status", "UP", "service", "solaris-backend", "timestamp", Instant.now().toString());
	}

	@GetMapping("/space-weather/live")
	public SpaceWeatherSnapshotDto getLive(@RequestParam(defaultValue = "live") String mode) {
		return spaceWeatherService.getSnapshot(mode);
	}

	@GetMapping("/space-weather/history")
	public List<WeatherSnapshotEntity> getHistory() {
		return spaceWeatherService.getRecentHistory();
	}

	@PostMapping("/space-weather/refresh")
	public SpaceWeatherSnapshotDto refresh() {
		return spaceWeatherService.refreshLiveSnapshot();
	}

	@GetMapping(value = "/space-weather/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
	public SseEmitter stream() {
		return spaceWeatherService.registerEmitter();
	}
}

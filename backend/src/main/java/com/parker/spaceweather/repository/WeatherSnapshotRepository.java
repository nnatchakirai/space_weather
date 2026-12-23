package com.parker.spaceweather.repository;

import com.parker.spaceweather.domain.WeatherSnapshotEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WeatherSnapshotRepository extends JpaRepository<WeatherSnapshotEntity, Long> {
	List<WeatherSnapshotEntity> findTop24ByOrderByRecordedAtDesc();
}

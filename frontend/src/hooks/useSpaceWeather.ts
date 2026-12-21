import { useCallback, useEffect, useRef, useState } from 'react';
import type { SpaceWeatherSnapshot, ViewMode } from '../types/spaceWeather';

export function useSpaceWeather() {
  const [mode, setMode] = useState<ViewMode>('live');
  const [liveSnapshot, setLiveSnapshot] = useState<SpaceWeatherSnapshot | null>(null);
  const [stormSnapshot, setStormSnapshot] = useState<SpaceWeatherSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const esRef = useRef<EventSource | null>(null);

  const fetchSnapshot = useCallback(async (targetMode: ViewMode) => {
    try {
      const res = await fetch(`/api/space-weather/live?mode=${targetMode}`);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data: SpaceWeatherSnapshot = await res.json();
      if (targetMode === 'storm') {
        setStormSnapshot(data);
      } else {
        setLiveSnapshot(data);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load space weather data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSnapshot('live');
    fetchSnapshot('storm');

    const es = new EventSource('/api/space-weather/stream');
    esRef.current = es;

    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);
    es.addEventListener('space-weather', (ev) => {
      try {
        const parsed: SpaceWeatherSnapshot = JSON.parse((ev as MessageEvent).data);
        if (parsed.mode === 'LIVE') {
          setLiveSnapshot(parsed);
          setLoading(false);
          setError(null);
        }
      } catch {
        // ignore malformed chunk
      }
    });

    return () => {
      es.close();
      esRef.current = null;
    };
  }, [fetchSnapshot]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/space-weather/refresh', { method: 'POST' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data: SpaceWeatherSnapshot = await res.json();
      setLiveSnapshot(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refresh failed');
    } finally {
      setRefreshing(false);
    }
  }, []);

  const snapshot = mode === 'storm' ? stormSnapshot : liveSnapshot;

  return {
    mode,
    setMode,
    snapshot,
    loading: loading && !snapshot,
    refreshing,
    sseConnected,
    error,
    refresh,
  };
}

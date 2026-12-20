import { useCallback, useEffect, useRef, useState } from "react";
import { runSimulation as requestSimulation } from "../services/simulationService";

const PLAYBACK_INTERVAL_MS = 650;

export function useSimulation() {
  const [scenario, setScenario] = useState("cpu-overload");
  const [result, setResult] = useState(null);
  const [playbackIndex, setPlaybackIndex] = useState(0);
  const [state, setState] = useState("idle");
  const [error, setError] = useState("");
  const requestId = useRef(0);
  const abortController = useRef(null);

  const reset = useCallback(() => {
    requestId.current += 1;
    abortController.current?.abort();
    abortController.current = null;
    setResult(null);
    setPlaybackIndex(0);
    setState("idle");
    setError("");
  }, []);

  const start = useCallback(async () => {
    requestId.current += 1;
    const activeRequestId = requestId.current;
    abortController.current?.abort();
    const controller = new AbortController();
    abortController.current = controller;
    setResult(null);
    setPlaybackIndex(0);
    setState("loading");
    setError("");

    try {
      const simulation = await requestSimulation(scenario, { signal: controller.signal });
      if (requestId.current !== activeRequestId) {
        return;
      }
      setResult(simulation);
      setState("playing");
      if (simulation.incident) {
        window.dispatchEvent(new Event("cloudops:incidents-changed"));
      }
    } catch (requestError) {
      if (requestId.current !== activeRequestId || requestError.name === "AbortError") {
        return;
      }
      setError(requestError.message);
      setState("error");
    }
  }, [scenario]);

  const pause = useCallback(() => {
    setState((current) => current === "playing" ? "paused" : current);
  }, []);

  const resume = useCallback(() => {
    setState((current) => current === "paused" ? "playing" : current);
  }, []);

  useEffect(() => {
    if (state !== "playing" || !result) {
      return undefined;
    }
    if (playbackIndex >= result.telemetry.length) {
      setState("completed");
      return undefined;
    }

    const timerId = window.setTimeout(
      () => setPlaybackIndex((index) => index + 1),
      PLAYBACK_INTERVAL_MS,
    );
    return () => window.clearTimeout(timerId);
  }, [playbackIndex, result, state]);

  useEffect(() => () => {
    requestId.current += 1;
    abortController.current?.abort();
  }, []);

  const telemetry = result?.telemetry.slice(0, playbackIndex) || [];
  const events = result?.events.filter(
    (event) => !event.telemetrySequence || event.telemetrySequence <= playbackIndex,
  ) || [];

  return {
    error,
    events,
    pause,
    playbackIndex,
    reset,
    result,
    resume,
    scenario,
    setScenario,
    start,
    state,
    telemetry,
  };
}

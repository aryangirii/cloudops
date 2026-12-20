import { useCallback, useEffect, useState } from "react";
import { getStats } from "../services/incidentService";

export function useIncidentStats() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setStats(await getStats());
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    window.addEventListener("cloudops:incidents-changed", refresh);
    return () => window.removeEventListener("cloudops:incidents-changed", refresh);
  }, [refresh]);

  return { error, loading, refresh, stats };
}

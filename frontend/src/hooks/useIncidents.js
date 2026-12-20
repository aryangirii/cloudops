import { useCallback, useEffect, useMemo, useState } from "react";
import { getStats, listIncidents } from "../services/incidentService";

function serializeParams(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }
  return search.toString();
}

export function useIncidents(params) {
  const paramsKey = useMemo(() => serializeParams(params), [params]);
  const [incidents, setIncidents] = useState([]);
  const [pagination, setPagination] = useState({ limit: 50, offset: 0 });
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestParams = useMemo(
    () => Object.fromEntries(new URLSearchParams(paramsKey)),
    [paramsKey],
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [listResult, statsResult] = await Promise.all([
        listIncidents(requestParams),
        getStats(),
      ]);
      setIncidents(listResult.incidents);
      setPagination(listResult.pagination);
      setStats(statsResult);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [requestParams]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    window.addEventListener("cloudops:incidents-changed", refresh);
    return () => window.removeEventListener("cloudops:incidents-changed", refresh);
  }, [refresh]);

  return { error, incidents, loading, pagination, refresh, stats };
}

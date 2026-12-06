import { useCallback, useEffect, useRef, useState } from "react";
import { repository } from "../services/database.js";

export function useAppData() {
  const [cases, setCases] = useState([]);
  const [regressions, setRegressions] = useState([]);
  const [assets, setAssets] = useState([]);
  const [catalogs, setCatalogs] = useState([]);
  const [dataReady, setDataReady] = useState(false);
  const [dataError, setDataError] = useState("");
  const [notice, setNotice] = useState("");
  const requestId = useRef(0);

  const loadData = useCallback(async () => {
    const current = ++requestId.current;
    setDataReady(false);
    setDataError("");
    try {
      const [items, runs, importedAssets, savedCatalogs] = await Promise.all([
        repository.getCases(),
        repository.getRegressions(),
        repository.getAssets(),
        repository.getCatalogs(),
      ]);
      if (current !== requestId.current) return;
      setCases(items);
      setRegressions(runs);
      setAssets(importedAssets);
      setCatalogs(savedCatalogs);
      setDataReady(true);
    } catch (error) {
      if (current !== requestId.current) return;
      setDataError(`Не удалось открыть локальную базу: ${error.message}`);
    }
  }, []);

  useEffect(() => {
    loadData();
    return () => {
      requestId.current += 1;
    };
  }, [loadData]);

  return {
    cases,
    setCases,
    regressions,
    setRegressions,
    assets,
    setAssets,
    catalogs,
    setCatalogs,
    dataReady,
    dataError,
    retryDataLoad: loadData,
    notice,
    setNotice,
  };
}

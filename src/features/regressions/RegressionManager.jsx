import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/useAuth.js";
import { useAppDialog } from "../../components/AppDialog.jsx";
import EmptyState from "../../components/common/EmptyState.jsx";
import { makeId, repository } from "../../services/database.js";
import { executionGroups } from "../../services/caseModel.js";
import { formatTestCount } from "../../utils/format.js";
import {
  runStatuses,
  runPlatformOptions,
  platformsForCatalog,
} from "./constants.js";
import RegressionResults from "./RegressionResults.jsx";
import { calculateRegressionStatistics } from "./statistics.js";

export default function RegressionManager({
  cases,
  catalogs,
  regressions,
  setRegressions,
  historyOnly,
  dataReady,
}) {
  const { confirm: showConfirm } = useAppDialog();
  const { canEdit } = useAuth();
  const [historyDetailOpen, setHistoryDetailOpen] = useState(false);
  const [historyView, setHistoryView] = useState("grid");
  const visibleRuns = regressions.filter((run) =>
    historyOnly
      ? run.status === "completed" && (canEdit || run.isPublished === true)
      : canEdit && run.status === "active",
  );
  const latestRun = historyOnly
    ? visibleRuns.reduce((latest, run) => {
        const time = Date.parse(run.completedAt || run.createdAt) || 0;
        const latestTime = latest
          ? Date.parse(latest.completedAt || latest.createdAt) || 0
          : -1;
        return time > latestTime ? run : latest;
      }, null)
    : null;
  const selectionMode = historyOnly ? "history" : "active";
  const selectionStorageKey = `qa-manager-selected-${selectionMode}-regression`;
  const [selectedIds, setSelectedIds] = useState(() => ({
    active: localStorage.getItem("qa-manager-selected-active-regression"),
    history: localStorage.getItem("qa-manager-selected-history-regression"),
  }));
  const selectedId = selectedIds[selectionMode] || null;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  function setSelectedId(id) {
    setSelectedIds((current) => ({ ...current, [selectionMode]: id }));
  }
  const [runMenuOpen, setRunMenuOpen] = useState(false);
  const runMenuRef = useRef(null);
  const [results, setResults] = useState([]);
  const [statusFilter, setStatusFilter] = useState(null);
  const [resultsLoading, setResultsLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [editRunOpen, setEditRunOpen] = useState(false);
  const [editRunName, setEditRunName] = useState("");
  const [editRunPlatforms, setEditRunPlatforms] = useState([]);
  const [name, setName] = useState("");
  const [runCatalog, setRunCatalog] = useState(
    cases.some((testCase) => testCase.catalogType === "mobile")
      ? "mobile"
      : cases[0]?.catalogType || "mobile",
  );
  const [runPlatforms, setRunPlatforms] = useState([]);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const selected =
    visibleRuns.find((run) => run.id === selectedId) || visibleRuns[0] || null;
  useEffect(() => {
    setStatusFilter(null);
  }, [selected?.id]);
  useEffect(() => {
    if (!catalogs.some((catalog) => catalog.id === runCatalog))
      setRunCatalog(
        catalogs.find((catalog) =>
          cases.some((item) => item.catalogType === catalog.id),
        )?.id ||
          catalogs[0]?.id ||
          "",
      );
  }, [catalogs, cases, runCatalog]);
  useEffect(() => {
    if (!dataReady) return;
    const runs = regressions.filter((run) =>
      selectionMode === "history"
        ? run.status === "completed" && (canEdit || run.isPublished === true)
        : canEdit && run.status === "active",
    );
    if (
      (!selectedId && runs.length) ||
      (selectedId && !runs.some((run) => run.id === selectedId))
    ) {
      setSelectedIds((current) => ({
        ...current,
        [selectionMode]: runs[0]?.id || null,
      }));
    }
  }, [dataReady, selectionMode, selectedId, regressions, canEdit]);
  useEffect(() => {
    if (selectedId) localStorage.setItem(selectionStorageKey, selectedId);
    else localStorage.removeItem(selectionStorageKey);
  }, [selectionStorageKey, selectedId]);
  useEffect(() => {
    if (!selected?.id) {
      setResults([]);
      setResultsLoading(false);
      return undefined;
    }
    let cancelled = false;
    setResultsLoading(true);
    repository
      .getResults(selected.id)
      .then((items) => {
        if (!cancelled) setResults(items);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setResultsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected?.id]);
  useEffect(() => {
    if (!runMenuOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!runMenuRef.current?.contains(event.target)) setRunMenuOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setRunMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [runMenuOpen]);

  async function createRun(event) {
    if (!canEdit) return;
    event.preventDefault();
    if (!name.trim()) return;
    if (!runPlatforms.length)
      return setError("Выберите хотя бы одну платформу.");
    const casesForRun = cases.filter(
      (testCase) => testCase.catalogType === runCatalog,
    );
    if (!casesForRun.length)
      return setError(
        "В выбранном каталоге пока нет тестов. Выберите другой каталог или добавьте проверки.",
      );
    setBusy(true);
    setError("");
    try {
      const now = new Date().toISOString();
      const catalog = catalogs.find((item) => item.id === runCatalog);
      const run = {
        id: makeId(),
        name: name.trim(),
        catalogType: runCatalog,
        catalogTitle: catalog?.label || runCatalog,
        platforms: [...runPlatforms],
        createdAt: now,
        status: "active",
        cases: casesForRun.map((item) => ({
          ...item,
          steps: (item.steps || []).map(({ platforms, ...step }) => ({
            ...step,
          })),
          snapshotAt: now,
        })),
      };
      await repository.saveRegression(run);
      setRegressions(await repository.getRegressions());
      setSelectedId(run.id);
      setName("");
      setCreateOpen(false);
    } catch (e) {
      setError(`Не удалось создать регресс: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }
  async function saveResult(
    testCase,
    platform,
    patch,
    attachmentChange = null,
  ) {
    if (!canEdit || !selected || selected.status !== "active") return false;
    const id = `${selected.id}:${testCase.id}:${platform}`;
    const update = {
      ...patch,
      id,
      regressionId: selected.id,
      caseId: testCase.id,
      platform,
      updatedAt: new Date().toISOString(),
    };
    try {
      const [result] = await repository.patchResults(
        [update],
        attachmentChange,
      );
      if (selectedIdRef.current === result.regressionId)
        setResults((old) => [...old.filter((item) => item.id !== id), result]);
      return true;
    } catch (saveError) {
      setError(`Не удалось сохранить результат: ${saveError.message}`);
      return false;
    }
  }
  async function saveGroupResults(testCases, platform, patch) {
    if (!canEdit) return;
    if (!selected || selected.status !== "active" || !testCases.length) return;
    const timestamp = new Date().toISOString();
    const updates = testCases.map((testCase) => {
      const id = `${selected.id}:${testCase.id}:${platform}`;
      return {
        ...patch,
        id,
        regressionId: selected.id,
        caseId: testCase.id,
        platform,
        updatedAt: timestamp,
      };
    });
    try {
      const saved = await repository.patchResults(updates);
      if (selectedIdRef.current === selected.id)
        setResults((current) => [
          ...current.filter(
            (item) => !updates.some((update) => update.id === item.id),
          ),
          ...saved,
        ]);
    } catch (saveError) {
      setError(`Не удалось сохранить результаты: ${saveError.message}`);
    }
  }
  async function finishRun() {
    if (!canEdit) return;
    if (
      !selected ||
      !(await showConfirm(
        `Завершить регресс «${selected.name}»? Его результаты останутся доступными в истории.`,
      ))
    )
      return;
    const updated = {
      ...selected,
      status: "completed",
      isPublished: false,
      completedAt: new Date().toISOString(),
    };
    try {
      await repository.saveRegression(updated);
      setRegressions(await repository.getRegressions());
      setSelectedId(null);
    } catch (finishError) {
      setError(`Не удалось завершить регресс: ${finishError.message}`);
    }
  }
  async function togglePublication() {
    if (!canEdit || !selected || selected.status !== "completed" || busy)
      return;
    const published = selected.isPublished === true;
    if (
      !(await showConfirm(
        published
          ? `Снять с публикации результаты регресса «${selected.name}»?`
          : `Опубликовать результаты регресса «${selected.name}» для гостей?`,
      ))
    )
      return;
    setBusy(true);
    setError("");
    try {
      await repository.saveRegression({ ...selected, isPublished: !published });
      setRegressions(await repository.getRegressions());
    } catch (publishError) {
      setError(`Не удалось изменить публикацию: ${publishError.message}`);
    } finally {
      setBusy(false);
    }
  }
  function openEditRun() {
    if (!canEdit) return;
    if (!selected) return;
    setEditRunName(selected.name || "");
    setEditRunPlatforms(selected.platforms || []);
    setError("");
    setEditRunOpen(true);
  }
  async function saveRunEdits(event) {
    if (!canEdit) return;
    event.preventDefault();
    if (!selected || !editRunName.trim())
      return setError("Введите название регресса.");
    if (!editRunPlatforms.length)
      return setError("Выберите хотя бы одну платформу.");
    setBusy(true);
    setError("");
    try {
      await repository.saveRegression({
        ...selected,
        name: editRunName.trim(),
        platforms: [...editRunPlatforms],
      });
      setRegressions(await repository.getRegressions());
      setEditRunOpen(false);
    } catch (saveError) {
      setError(`Не удалось сохранить регресс: ${saveError.message}`);
    } finally {
      setBusy(false);
    }
  }
  async function deleteRun() {
    if (!canEdit) return;
    if (
      !selected ||
      !(await showConfirm(
        `Удалить регресс «${selected.name}» и все его результаты? Это действие нельзя отменить.`,
      ))
    )
      return;
    try {
      await repository.deleteRegression(selected.id);
      setRegressions(await repository.getRegressions());
      setSelectedId(null);
      setResults([]);
      setError("");
      setEditRunOpen(false);
    } catch (deleteError) {
      setError(`Не удалось удалить регресс: ${deleteError.message}`);
    }
  }
  const runGroups = executionGroups(selected?.cases || [])
    .map((group) => {
      return { ...group, title: group.title || "", note: group.note || "" };
    })
    .filter((group) => group.steps.length);
  const allSteps = executionGroups(selected?.cases || [])
    .flatMap((group) => group.steps)
    .filter((step) => step.kind !== "heading" && step.kind !== "separator");
  const { counts, totalResultSlots, completionPercent } =
    calculateRegressionStatistics(allSteps, selected?.platforms, results);
  function openCreateRun() {
    if (!canEdit) return;
    setName(`Регресс ${new Date().toLocaleDateString("ru-RU")}`);
    const nextCatalog =
      catalogs.find((catalog) =>
        cases.some((testCase) => testCase.catalogType === catalog.id),
      ) || catalogs[0];
    setRunCatalog(nextCatalog?.id || "");
    setRunPlatforms([]);
    setError("");
    setCreateOpen(true);
  }
  async function exportExcel() {
    if (!canEdit || !selected || selected.status !== "completed" || exporting)
      return;
    setExporting(true);
    setError("");
    try {
      const { exportRegressionExcel } =
        await import("./regressionExcelExport.js");
      await exportRegressionExcel(selected);
    } catch (exportError) {
      setError(`Не удалось экспортировать регресс: ${exportError.message}`);
    } finally {
      setExporting(false);
    }
  }
  if (historyOnly && !historyDetailOpen)
    return (
      <>
        <div className="regressions-page-heading history-page-heading">
          <h1>История регрессов</h1>
          <div
            className="history-view-switch"
            role="group"
            aria-label="Вид истории"
          >
            <button
              type="button"
              className={`history-view-button ${historyView === "grid" ? "active" : ""}`}
              aria-label="Показать карточками"
              title="Карточки"
              aria-pressed={historyView === "grid"}
              onClick={() => setHistoryView("grid")}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <rect x="14" y="14" width="7" height="7" rx="1" />
              </svg>
            </button>
            <button
              type="button"
              className={`history-view-button ${historyView === "list" ? "active" : ""}`}
              aria-label="Показать списком"
              title="Список"
              aria-pressed={historyView === "list"}
              onClick={() => setHistoryView("list")}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 6h12M9 12h12M9 18h12" />
                <path d="M4 6h.01M4 12h.01M4 18h.01" strokeWidth="3" />
              </svg>
            </button>
          </div>
        </div>
        {!dataReady ? (
          <div className="panel run-details-panel run-loading-panel">
            <div className="app-loading-state" role="status">
              <span className="loading-indicator" />
              Загрузка истории…
            </div>
          </div>
        ) : visibleRuns.length ? (
          <div
            className={`history-run-list ${historyView === "list" ? "is-list" : ""}`}
          >
            {visibleRuns.map((run) => (
              <button
                type="button"
                className={`history-run-card ${run.id === latestRun?.id ? "is-latest" : ""}`}
                key={run.id}
                onClick={() => {
                  setSelectedId(run.id);
                  setHistoryDetailOpen(true);
                }}
              >
                <span className="history-run-card-title">{run.name}</span>
                {run.id === latestRun?.id && (
                  <span className="history-run-latest">Последний</span>
                )}
                <span className="history-run-card-date">
                  {run.completedAt
                    ? new Date(run.completedAt).toLocaleString("ru-RU")
                    : run.createdAt
                      ? new Date(run.createdAt).toLocaleString("ru-RU")
                      : "Дата не указана"}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="panel run-details-panel">
            <EmptyState
              icon="◷"
              title="История пока пуста"
              text="Завершённые прогоны появятся здесь."
            />
          </div>
        )}
      </>
    );
  return (
    <>
      <div className="regressions-page-heading">
        <h1>{historyOnly ? "История регрессов" : "Регрессы"}</h1>
        {canEdit && !historyOnly && (
          <button
            className="button button-primary"
            onClick={openCreateRun}
            disabled={!cases.length || !catalogs.length}
          >
            Новый регресс
          </button>
        )}
      </div>
      <div className="regression-layout">
        {!dataReady ? (
          <div className="panel run-details-panel run-loading-panel">
            <div className="app-loading-state" role="status">
              <span className="loading-indicator" />
              Загрузка регрессов…
            </div>
          </div>
        ) : selected && resultsLoading ? (
          <div className="panel run-details-panel run-loading-panel">
            <div className="app-loading-state" role="status">
              <span className="loading-indicator" />
              Загрузка результатов регресса…
            </div>
          </div>
        ) : selected ? (
          <div className="run-details-stack">
            <div className="panel run-overview-panel">
              <div className="run-detail-heading">
                <div>
                  <div className="run-title-line">
                    {visibleRuns.length > 1 ? (
                      <div
                        className="run-dropdown run-title-dropdown"
                        ref={runMenuRef}
                      >
                        <button
                          type="button"
                          className={`run-title-trigger ${runMenuOpen ? "open" : ""}`}
                          aria-label="Выбрать регресс"
                          aria-haspopup="listbox"
                          aria-expanded={runMenuOpen}
                          onClick={() => setRunMenuOpen((open) => !open)}
                        >
                          <h2>
                            {selected.name}
                            {selected.platforms?.length
                              ? ` · ${selected.platforms.join(", ")}`
                              : ""}
                          </h2>
                          <i aria-hidden="true" />
                        </button>
                        {runMenuOpen && (
                          <div
                            className="run-dropdown-menu"
                            role="listbox"
                            aria-label="Список регрессов"
                          >
                            {visibleRuns.map((run) => (
                              <button
                                type="button"
                                role="option"
                                aria-selected={selectedId === run.id}
                                className={`run-dropdown-option ${selectedId === run.id ? "active" : ""}`}
                                key={run.id}
                                onClick={() => {
                                  setSelectedId(run.id);
                                  setRunMenuOpen(false);
                                }}
                              >
                                <b>
                                  {run.name}
                                  {run.platforms?.length
                                    ? ` · ${run.platforms.join(", ")}`
                                    : ""}
                                </b>
                                <small>
                                  {run.catalogTitle ||
                                    catalogs.find(
                                      (catalog) =>
                                        catalog.id === run.catalogType,
                                    )?.shortLabel ||
                                    "Каталог"}
                                </small>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <h2>
                        {selected.name}
                        {selected.platforms?.length
                          ? ` · ${selected.platforms.join(", ")}`
                          : ""}
                      </h2>
                    )}
                  </div>
                  <p>
                    {new Date(selected.createdAt).toLocaleString("ru-RU")} ·{" "}
                    {formatTestCount((selected.cases || []).length)}
                  </p>
                </div>
                <div className="run-header-actions">
                  {historyOnly && (
                    <button
                      type="button"
                      className="button button-secondary run-header-icon"
                      aria-label="К списку регрессов"
                      title="К списку регрессов"
                      onClick={() => setHistoryDetailOpen(false)}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M19 12H5m7-7-7 7 7 7" />
                      </svg>
                    </button>
                  )}
                  {historyOnly &&
                    canEdit &&
                    selected.status === "completed" && (
                      <button
                        type="button"
                        className="button button-secondary run-header-download"
                        title="Скачать результаты"
                        disabled={exporting}
                        onClick={exportExcel}
                      >
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M12 3v12m-4-4 4 4 4-4M4 17v3h16v-3" />
                        </svg>
                        {exporting ? "Скачивание…" : "Скачать"}
                      </button>
                    )}
                  {canEdit && (
                    <button
                      type="button"
                      className={`button button-secondary finish-button ${historyOnly ? "run-header-icon" : ""}`}
                      aria-label={
                        historyOnly ? "Редактировать регресс" : undefined
                      }
                      title={historyOnly ? "Редактировать регресс" : undefined}
                      onClick={openEditRun}
                    >
                      {historyOnly ? (
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
                        </svg>
                      ) : (
                        "Редактировать"
                      )}
                    </button>
                  )}
                  {canEdit && selected.status === "completed" && (
                    <button
                      type="button"
                      className={`button button-secondary run-header-icon ${selected.isPublished === true ? "is-published" : ""}`}
                      aria-label={
                        selected.isPublished === true
                          ? "Снять с публикации"
                          : "Опубликовать результаты"
                      }
                      title={
                        selected.isPublished === true
                          ? "Снять с публикации"
                          : "Опубликовать результаты"
                      }
                      aria-pressed={selected.isPublished === true}
                      disabled={busy}
                      onClick={togglePublication}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="m5 12 4 4L19 6" />
                      </svg>
                    </button>
                  )}
                  {canEdit && !historyOnly && selected.status === "active" && (
                    <button
                      className="button button-secondary finish-button"
                      onClick={finishRun}
                    >
                      Завершить регресс
                    </button>
                  )}
                </div>
              </div>
              <div className="run-completion">
                <div className="run-completion-heading">
                  <span>Выполнение регресса</span>
                  <b>{completionPercent}%</b>
                </div>
                <div
                  className="run-completion-track"
                  role="progressbar"
                  aria-label="Выполнение регресса"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  aria-valuenow={completionPercent}
                >
                  <span style={{ width: `${completionPercent}%` }} />
                </div>
              </div>
              <div className="run-summary">
                {runStatuses.map((status, index) => (
                  <button
                    type="button"
                    className={`run-summary-card run-summary-${index} ${statusFilter?.includes(status) ? "is-active" : ""}`}
                    key={status}
                    aria-pressed={Boolean(statusFilter?.includes(status))}
                    onClick={() =>
                      setStatusFilter((current) => {
                        const selected = current || [];
                        const next = selected.includes(status)
                          ? selected.filter((item) => item !== status)
                          : [...selected, status];
                        return next.length ? next : null;
                      })
                    }
                  >
                    <span>{status}</span>
                    <b>{counts[status] || 0}</b>
                    <small>
                      {totalResultSlots
                        ? Math.round(
                            ((counts[status] || 0) / totalResultSlots) * 100,
                          )
                        : 0}
                      %
                    </small>
                  </button>
                ))}
              </div>
              {statusFilter && (
                <button
                  type="button"
                  className="button button-secondary run-filter-reset"
                  onClick={() => setStatusFilter(null)}
                >
                  Сбросить фильтр
                </button>
              )}
            </div>
            <div className="run-test-panel">
              <RegressionResults
                key={selected.id}
                groups={runGroups}
                results={results}
                selected={selected}
                statusFilter={statusFilter}
                onSave={saveResult}
                onSaveGroup={saveGroupResults}
              />
            </div>
          </div>
        ) : (
          <div className="panel run-details-panel">
            <EmptyState
              icon="◷"
              title={
                historyOnly ? "История пока пуста" : "Нет активных регрессов"
              }
              text={historyOnly ? "Завершённые прогоны появятся здесь." : ""}
            />
          </div>
        )}
        {error && <div className="form-error">{error}</div>}
        {canEdit && editRunOpen && selected && (
          <div
            className="modal-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setEditRunOpen(false);
            }}
          >
            <form className="edit-modal run-edit-modal" onSubmit={saveRunEdits}>
              <div className="modal-heading">
                <div>
                  <h2>Редактировать регресс</h2>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Закрыть"
                  onClick={() => setEditRunOpen(false)}
                >
                  ×
                </button>
              </div>
              <label className="field-label">
                Название регресса
                <input
                  autoFocus
                  value={editRunName}
                  onChange={(event) => setEditRunName(event.target.value)}
                />
              </label>
              <div className="field-label">
                Платформы
                <div className="platform-checks">
                  {runPlatformOptions.map((platform) => (
                    <label key={platform}>
                      <input
                        type="checkbox"
                        checked={editRunPlatforms.includes(platform)}
                        onChange={(event) =>
                          setEditRunPlatforms((current) =>
                            event.target.checked
                              ? [...current, platform]
                              : current.filter((item) => item !== platform),
                          )
                        }
                      />
                      {platform}
                    </label>
                  ))}
                </div>
              </div>
              {error && (
                <div className="form-error" role="alert">
                  {error}
                </div>
              )}
              <div className="modal-actions run-edit-actions">
                <button
                  type="button"
                  className="button button-danger"
                  onClick={deleteRun}
                >
                  Удалить регресс
                </button>
                <span className="modal-actions-spacer" />
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => setEditRunOpen(false)}
                >
                  Отмена
                </button>
                <button
                  className="button button-primary"
                  disabled={
                    busy || !editRunName.trim() || !editRunPlatforms.length
                  }
                >
                  {busy ? "Сохранение…" : "Сохранить"}
                </button>
              </div>
            </form>
          </div>
        )}
        {canEdit && createOpen && (
          <div
            className="modal-backdrop"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setCreateOpen(false);
            }}
          >
            <form className="edit-modal" onSubmit={createRun}>
              <div className="modal-heading">
                <div>
                  <h2>Новый регресс</h2>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setCreateOpen(false)}
                >
                  ×
                </button>
              </div>
              <label className="field-label">
                Каталог
                <select
                  value={runCatalog}
                  onChange={(e) => {
                    const nextCatalog = catalogs.find(
                      (catalog) => catalog.id === e.target.value,
                    );
                    setRunCatalog(e.target.value);
                    setRunPlatforms([]);
                  }}
                >
                  {catalogs.map((catalog) => {
                    const count = cases.filter(
                      (testCase) => testCase.catalogType === catalog.id,
                    ).length;
                    return (
                      <option
                        key={catalog.id}
                        value={catalog.id}
                        disabled={!count}
                      >
                        {catalog.label} · {formatTestCount(count)}
                      </option>
                    );
                  })}
                </select>
              </label>
              <label className="field-label">
                Название прогона
                <input
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <div className="field-label">
                Платформы
                <div className="platform-checks">
                  {runPlatformOptions.map((platform) => (
                    <label key={platform}>
                      <input
                        type="checkbox"
                        checked={runPlatforms.includes(platform)}
                        onChange={(e) =>
                          setRunPlatforms((current) =>
                            e.target.checked
                              ? [...current, platform]
                              : current.filter((item) => item !== platform),
                          )
                        }
                      />
                      {platform}
                    </label>
                  ))}
                </div>
              </div>
              {error && <div className="form-error">{error}</div>}
              <div className="modal-actions">
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => setCreateOpen(false)}
                >
                  Отмена
                </button>
                <button
                  className="button button-primary"
                  disabled={
                    busy ||
                    !name.trim() ||
                    !cases.some(
                      (testCase) => testCase.catalogType === runCatalog,
                    )
                  }
                >
                  {busy ? "Создание…" : "Создать регресс"}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </>
  );
}

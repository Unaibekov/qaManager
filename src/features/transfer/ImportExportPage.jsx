import React, { useState } from "react";
import { useAppDialog } from "../../components/AppDialog.jsx";
import { repository } from "../../services/database.js";
import CatalogArchivePage from "./CatalogArchivePage.jsx";

export default function ImportExportPage({
  cases,
  setCases,
  regressions,
  setRegressions,
  assets,
  setAssets,
  catalogs,
  setCatalogs,
}) {
  const { confirm: showConfirm } = useAppDialog();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function downloadBackup() {
    try {
      const backup = await repository.getBackup();
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(backup, null, 2)], {
          type: "application/json",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `qa-manager-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setError("");
      setMessage("Резервная копия сохранена.");
    } catch (downloadError) {
      setMessage("");
      setError(`Не удалось создать копию: ${downloadError.message}`);
    }
  }
  async function restoreBackup(file) {
    if (!file) return;
    setError("");
    setMessage("");
    try {
      const data = JSON.parse(await file.text());
      if (
        data.format !== "qa-regression-manager-backup" ||
        !Array.isArray(data.cases) ||
        !Array.isArray(data.regressions) ||
        !Array.isArray(data.results)
      )
        throw new Error("Формат файла не распознан.");
      if (
        !(await showConfirm(
          `Восстановить полную копию: ${data.cases.length} тестов и ${data.regressions.length} регрессов? Текущие данные будут заменены.`,
        ))
      )
        return;
      await repository.saveBackup(data);
      const [nextCases, nextAssets, nextCatalogs, nextRegressions] =
        await Promise.all([
          repository.getCases(),
          repository.getAssets(),
          repository.getCatalogs(),
          repository.getRegressions(),
        ]);
      setCases(nextCases);
      setAssets(nextAssets);
      setCatalogs(nextCatalogs);
      setRegressions(nextRegressions);
      setMessage("Полная резервная копия восстановлена.");
    } catch (restoreError) {
      setError(`Не удалось восстановить копию: ${restoreError.message}`);
    }
  }
  return (
    <div className="transfer-layout transfer-layout-backups">
      <div className="transfer-side-stack">
        <div className="panel backup-panel">
          <div className="panel-heading">
            <div>
              <h2>Полная резервная копия</h2>
              <p>
                Включает каталоги, тесты, вложения, регрессы и результаты
                прогонов.
              </p>
            </div>
            <span className="backup-icon">▣</span>
          </div>
          <div className="backup-summary">
            <span>
              <b>{cases.length.toLocaleString("ru-RU")}</b>
              <small>тестов</small>
            </span>
            <span>
              <b>{regressions.length.toLocaleString("ru-RU")}</b>
              <small>регрессов</small>
            </span>
            <span>
              <b>{assets.length.toLocaleString("ru-RU")}</b>
              <small>вложений</small>
            </span>
          </div>
          <div className="backup-actions">
            <button
              className="button button-secondary"
              onClick={downloadBackup}
            >
              Скачать полную копию
            </button>
            <label className="button button-secondary restore-button">
              Импортировать полную копию
              <input
                type="file"
                accept=".json,application/json"
                onChange={(event) => {
                  restoreBackup(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
            </label>
          </div>
          <small className="backup-hint">
            Импорт заменяет все локальные данные, включая историю регрессов.
          </small>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          {message && (
            <div className="import-success" role="status">
              {message}
            </div>
          )}
        </div>
        <CatalogArchivePage
          cases={cases}
          catalogs={catalogs}
          assets={assets}
          setCases={setCases}
          setCatalogs={setCatalogs}
          setAssets={setAssets}
        />
      </div>
    </div>
  );
}

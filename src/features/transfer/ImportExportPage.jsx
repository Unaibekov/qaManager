import React, { useState } from "react";
import { useAppDialog } from "../../components/AppDialog.jsx";
import { repository } from "../../services/database.js";

const sections = [
  { id: "catalog", label: "Каталог" },
  { id: "knowledge", label: "База знаний" },
  { id: "history", label: "История регрессов" },
  { id: "full", label: "Полная копия" },
];

export default function ImportExportPage({
  setCases,
  setRegressions,
  setAssets,
  setCatalogs,
}) {
  const { confirm: showConfirm } = useAppDialog();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function exportSection(section) {
    setError("");
    setMessage("");
    try {
      const data = await repository.exportSection(section);
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `qa-manager-${section}-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage("Файл экспортирован.");
    } catch (exportError) {
      setError(`Не удалось экспортировать данные: ${exportError.message}`);
    }
  }

  async function importSection(section, file) {
    if (!file) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const data = JSON.parse(await file.text());
      const confirmation =
        section === "full"
          ? "Объединить полную копию с текущими данными? Изменённые тесты будут сохранены как отдельные версии."
          : "Импортировать выбранный раздел? Совпадающие записи будут обновлены, остальные сохранятся.";
      if (!(await showConfirm(confirmation))) return;
      await repository.importSection(section, data);
      const [cases, assets, catalogs, regressions] = await Promise.all([
        repository.getCases(),
        repository.getAssets(),
        repository.getCatalogs(),
        repository.getRegressions(),
      ]);
      setCases(cases);
      setAssets(assets);
      setCatalogs(catalogs);
      setRegressions(regressions);
      setMessage("Импорт завершён.");
    } catch (importError) {
      setError(`Не удалось импортировать данные: ${importError.message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="transfer-layout transfer-layout-backups">
      <div className="transfer-side-stack">
        <section className="panel transfer-section">
          <h2>Экспорт</h2>
          <div className="transfer-section-actions">
            {sections.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                className="button button-secondary"
                disabled={busy}
                onClick={() => exportSection(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </section>
        <section className="panel transfer-section">
          <h2>Импорт</h2>
          <div className="transfer-section-actions">
            {sections.map(({ id, label }) => (
              <label
                key={id}
                className="button button-secondary archive-import-button"
              >
                {label}
                <input
                  type="file"
                  accept=".json,application/json"
                  disabled={busy}
                  onChange={(event) => {
                    importSection(id, event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
              </label>
            ))}
          </div>
          <small className="backup-hint">
            Полная копия объединяется с текущими данными без их удаления.
          </small>
        </section>
      </div>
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
  );
}

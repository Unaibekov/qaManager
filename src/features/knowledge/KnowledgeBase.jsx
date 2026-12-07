import React, { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/useAuth.js";
import { useAppDialog } from "../../components/AppDialog.jsx";
import { makeId, repository } from "../../services/database.js";
import { fileAsDataUrl } from "../../utils/files.js";
import KnowledgeEntry from "./KnowledgeEntry.jsx";
import KnowledgeEntryEditor from "./KnowledgeEntryEditor.jsx";

const defaultTabs = [
  { id: "knowledge-accounts", label: "Учетные записи" },
  { id: "knowledge-details", label: "Реквизиты" },
  { id: "knowledge-mocks", label: "Моки" },
];

export default function KnowledgeBase() {
  const { canEdit } = useAuth();
  const { confirm: showConfirm, prompt: showPrompt } = useAppDialog();
  const [tabs, setTabs] = useState([]);
  const [activeTab, setActiveTab] = useState(null);
  const [entries, setEntries] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [entryDraft, setEntryDraft] = useState(null);
  const entrySession = useRef(0);
  const [entryActiveTab, setEntryActiveTab] = useState("details");
  const [entryDragOver, setEntryDragOver] = useState(false);
  const [logEditorDraft, setLogEditorDraft] = useState(null);
  const [logPreview, setLogPreview] = useState(null);
  const [tabEditOpen, setTabEditOpen] = useState(false);
  const [tabDrafts, setTabDrafts] = useState([]);
  const [tabEditError, setTabEditError] = useState("");
  const [collapsedEntries, setCollapsedEntries] = useState(() => new Set());
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    repository
      .getSetting("knowledge-base")
      .then((saved) => {
        if (cancelled) return;
        const value = saved?.value || {};
        const savedTabs = Array.isArray(value.tabs)
          ? value.tabs
          : Array.isArray(value.entries) && value.entries.length
            ? defaultTabs
            : [];
        setTabs(savedTabs);
        setEntries(Array.isArray(value.entries) ? value.entries : []);
        setActiveTab(
          value.activeTab && savedTabs.some((tab) => tab.id === value.activeTab)
            ? value.activeTab
            : savedTabs[0]?.id || null,
        );
        setLoaded(true);
      })
      .catch((loadError) => {
        if (!cancelled)
          setError(`Не удалось загрузить базу знаний: ${loadError.message}`);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (loaded && canEdit)
      repository
        .setSetting("knowledge-base", { tabs, activeTab, entries })
        .catch((saveError) =>
          setError(`Не удалось сохранить базу знаний: ${saveError.message}`),
        );
  }, [loaded, tabs, activeTab, entries, canEdit]);
  async function addTab() {
    if (!canEdit) return;
    const label = await showPrompt("Название вкладки", "Новая вкладка");
    if (!label?.trim()) return;
    const tab = { id: makeId(), label: label.trim() };
    setTabs((current) => [...current, tab]);
    setActiveTab(tab.id);
  }
  function openTabEditor() {
    if (!canEdit) return;
    setTabDrafts(tabs.map((tab) => ({ ...tab })));
    setTabEditError("");
    setTabEditOpen(true);
  }
  function moveTab(index, offset) {
    if (!canEdit) return;
    const target = index + offset;
    if (target < 0 || target >= tabDrafts.length) return;
    setTabDrafts((current) => {
      const reordered = [...current];
      [reordered[index], reordered[target]] = [
        reordered[target],
        reordered[index],
      ];
      return reordered;
    });
  }
  async function removeTab(tab) {
    if (!canEdit) return;
    if (
      !(await showConfirm(`Удалить вкладку «${tab.label}»?`, "Удалить вкладку"))
    )
      return;
    setTabDrafts((current) => current.filter((item) => item.id !== tab.id));
  }
  function saveTabEdits(event) {
    if (!canEdit) return;
    event.preventDefault();
    const updatedTabs = tabDrafts.map((tab) => ({
      ...tab,
      label: tab.label.trim(),
    }));
    if (updatedTabs.some((tab) => !tab.label))
      return setTabEditError("Название вкладки не может быть пустым.");
    setTabs(updatedTabs);
    if (!updatedTabs.some((tab) => tab.id === activeTab))
      setActiveTab(updatedTabs[0]?.id || null);
    setTabEditOpen(false);
    setTabEditError("");
  }
  function saveEntry(event) {
    if (!canEdit) return;
    event.preventDefault();
    if (!entryDraft?.title.trim()) return setError("Введите название записи.");
    const record = {
      ...entryDraft,
      title: entryDraft.title.trim(),
      content: entryDraft.content.trim(),
      updatedAt: new Date().toISOString(),
    };
    setEntries((current) =>
      entryDraft.id
        ? current.map((item) => (item.id === record.id ? record : item))
        : [...current, { ...record, id: makeId(), tabId: activeTab }],
    );
    setEntryDraft(null);
    setError("");
  }
  async function addFiles(event, type) {
    if (!canEdit) return;
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (type === "log") {
      if (files[0]) loadLogForEditing(files[0]);
      return;
    }
    await addAttachmentFiles(files, type);
  }
  const loadLogForEditing = useCallback(
    async (file) => {
      if (!canEdit) return;
      const session = entrySession.current;
      try {
        const content = await file.text();
        if (entrySession.current !== session) return;
        setLogEditorDraft({
          name:
            file.name ||
            `log-${(entryDraft?.attachments || []).filter((item) => item.type === "log").length + 1}.txt`,
          content,
        });
        setError("");
      } catch {
        if (entrySession.current === session)
          setError("Не удалось прочитать файл лога.");
      }
    },
    [entryDraft, canEdit],
  );
  function saveKnowledgeLog() {
    if (!canEdit) return;
    if (!logEditorDraft?.content.trim()) return;
    const attachment = {
      id: makeId(),
      type: "log",
      name:
        logEditorDraft.name.trim() ||
        `log-${(entryDraft.attachments || []).filter((item) => item.type === "log").length + 1}.txt`,
      content: logEditorDraft.content,
      mimeType: "text/plain",
      addedAt: new Date().toISOString(),
    };
    setEntryDraft((current) => ({
      ...current,
      attachments: [...(current.attachments || []), attachment],
    }));
    setLogEditorDraft(null);
    setError("");
  }
  const addAttachmentFiles = useCallback(
    async (files, type) => {
      if (!canEdit) return;
      const session = entrySession.current;
      try {
        const additions = [];
        for (const file of files) {
          if (file.size > 20 * 1024 * 1024)
            throw new Error(`Файл «${file.name}» больше 20 МБ.`);
          additions.push(
            type === "photo"
              ? {
                  id: makeId(),
                  type,
                  name: file.name,
                  mimeType: file.type || "image/*",
                  dataUrl: await fileAsDataUrl(file),
                }
              : {
                  id: makeId(),
                  type,
                  name: file.name,
                  mimeType: file.type || "text/plain",
                  content: await file.text(),
                },
          );
        }
        if (entrySession.current !== session) return;
        setEntryDraft((current) =>
          current
            ? {
                ...current,
                attachments: [...(current.attachments || []), ...additions],
              }
            : current,
        );
        setError("");
      } catch (fileError) {
        if (entrySession.current === session)
          setError(`Не удалось прикрепить файл: ${fileError.message}`);
      }
    },
    [canEdit],
  );
  useEffect(() => {
    if (
      !canEdit ||
      !entryDraft ||
      !["photos", "logs"].includes(entryActiveTab) ||
      (entryActiveTab === "logs" && logEditorDraft)
    )
      return undefined;
    function handleAttachmentPaste(event) {
      const items = Array.from(event.clipboardData?.items || []);
      if (entryActiveTab === "photos") {
        const image = items
          .find((item) => item.type.startsWith("image/"))
          ?.getAsFile();
        if (!image) return;
        event.preventDefault();
        const extension =
          image.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
        addAttachmentFiles(
          [
            new File(
              [image],
              image.name ||
                `screenshot-${(entryDraft.attachments || []).filter((file) => file.type === "photo").length + 1}.${extension}`,
              { type: image.type },
            ),
          ],
          "photo",
        );
        return;
      }
      const file = items
        .find(
          (item) =>
            item.kind === "file" &&
            (item.type.startsWith("text/") || item.type === "application/json"),
        )
        ?.getAsFile();
      const text = event.clipboardData?.getData("text/plain");
      if (file) {
        event.preventDefault();
        loadLogForEditing(file);
      } else if (text) {
        event.preventDefault();
        const count =
          (entryDraft.attachments || []).filter((item) => item.type === "log")
            .length + 1;
        setLogEditorDraft({ name: `log-${count}.txt`, content: text });
      }
    }
    window.addEventListener("paste", handleAttachmentPaste);
    return () => window.removeEventListener("paste", handleAttachmentPaste);
  }, [
    canEdit,
    entryDraft,
    entryActiveTab,
    logEditorDraft,
    loadLogForEditing,
    addAttachmentFiles,
  ]);
  function handleEntryFilesDrop(event) {
    if (!canEdit) return;
    event.preventDefault();
    setEntryDragOver(false);
    const type = entryActiveTab === "photos" ? "photo" : "log";
    const files = Array.from(event.dataTransfer.files || []).filter((file) =>
      type === "photo"
        ? file.type.startsWith("image/")
        : file.type.startsWith("text/") ||
          file.type === "application/json" ||
          /\.(txt|log|json)$/i.test(file.name),
    );
    if (files.length) {
      if (type === "log") loadLogForEditing(files[0]);
      else addAttachmentFiles(files, type);
    }
  }
  function formatKnowledgeLog(content) {
    try {
      return JSON.stringify(JSON.parse(content), null, 2);
    } catch {
      return content || "";
    }
  }
  async function deleteEntry(entry) {
    if (!canEdit) return;
    if (
      !(await showConfirm(`Удалить запись «${entry.title}»?`, "Удалить запись"))
    )
      return;
    setEntries((current) => current.filter((item) => item.id !== entry.id));
  }
  function moveEntry(entry, offset) {
    if (!canEdit) return;
    setEntries((current) => {
      const tabEntries = current.filter((item) => item.tabId === entry.tabId);
      const index = tabEntries.findIndex((item) => item.id === entry.id);
      const target = index + offset;
      if (index < 0 || target < 0 || target >= tabEntries.length)
        return current;
      const reordered = [...current];
      const sourceIndex = reordered.findIndex((item) => item.id === entry.id);
      const targetIndex = reordered.findIndex(
        (item) => item.id === tabEntries[target].id,
      );
      [reordered[sourceIndex], reordered[targetIndex]] = [
        reordered[targetIndex],
        reordered[sourceIndex],
      ];
      return reordered;
    });
  }
  const activeEntries = entries.filter((entry) => entry.tabId === activeTab);
  const allEntriesCollapsed =
    activeEntries.length > 0 &&
    activeEntries.every((entry) => collapsedEntries.has(entry.id));
  return (
    <div className="knowledge-page">
      <div className="knowledge-page-heading">
        <h1>База знаний</h1>
        {canEdit && (
          <div className="knowledge-heading-actions">
            <button
              type="button"
              className="button button-secondary knowledge-add-button"
              onClick={openTabEditor}
              disabled={!tabs.length}
            >
              Редактировать
            </button>
            <button
              type="button"
              className="button button-secondary knowledge-add-button"
              onClick={addTab}
            >
              Добавить
            </button>
          </div>
        )}
      </div>
      {tabs.length > 0 && (
        <div
          className="knowledge-tabs-bar"
          role="tablist"
          aria-label="Разделы базы знаний"
          onWheel={(event) => {
            if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
              event.currentTarget.scrollLeft += event.deltaY;
              event.preventDefault();
            }
          }}
        >
          {tabs.map((tab) => (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`knowledge-tab ${activeTab === tab.id ? "active" : ""}`}
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}
      {loaded && tabs.length === 0 && (
        <div className="knowledge-empty">В базе знаний пока нет разделов.</div>
      )}
      {activeTab && (
        <section
          className="knowledge-content"
          aria-label="Информация выбранного раздела"
        >
          <div className="knowledge-content-heading">
            <h2>{tabs.find((tab) => tab.id === activeTab)?.label}</h2>
            <div className="knowledge-content-actions">
              <button
                type="button"
                className="button button-secondary knowledge-content-collapse-button"
                disabled={!activeEntries.length}
                onClick={() =>
                  setCollapsedEntries((current) => {
                    const next = new Set(current);
                    activeEntries.forEach((entry) =>
                      allEntriesCollapsed
                        ? next.delete(entry.id)
                        : next.add(entry.id),
                    );
                    return next;
                  })
                }
              >
                {allEntriesCollapsed ? "Развернуть все" : "Свернуть все"}
              </button>
              {canEdit && (
                <button
                  type="button"
                  className="button button-secondary knowledge-content-add-button"
                  onClick={() => {
                    entrySession.current += 1;
                    setError("");
                    setLogEditorDraft(null);
                    setEntryActiveTab("details");
                    setEntryDraft({ title: "", content: "", attachments: [] });
                  }}
                >
                  Добавить
                </button>
              )}
            </div>
          </div>
          {activeEntries.length ? (
            <div className="knowledge-entry-list">
              {activeEntries.map((entry, index) => (
                <KnowledgeEntry
                  key={entry.id}
                  entry={entry}
                  collapsed={collapsedEntries.has(entry.id)}
                  onToggle={() =>
                    setCollapsedEntries((current) => {
                      const next = new Set(current);
                      next.has(entry.id)
                        ? next.delete(entry.id)
                        : next.add(entry.id);
                      return next;
                    })
                  }
                  onMoveUp={() => moveEntry(entry, -1)}
                  onMoveDown={() => moveEntry(entry, 1)}
                  canMoveUp={index > 0}
                  canMoveDown={index < activeEntries.length - 1}
                  onEdit={() => {
                    entrySession.current += 1;
                    setError("");
                    setLogEditorDraft(null);
                    setEntryActiveTab("details");
                    setEntryDraft({
                      ...entry,
                      attachments: entry.attachments || [],
                    });
                  }}
                  onDelete={() => deleteEntry(entry)}
                  onPreview={setLogPreview}
                  formatLog={formatKnowledgeLog}
                />
              ))}
            </div>
          ) : (
            <div className="knowledge-empty">
              В этом разделе пока нет информации.
            </div>
          )}
        </section>
      )}
      {error && (
        <div className="form-error knowledge-error" role="alert">
          {error}
        </div>
      )}
      {canEdit && tabEditOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setTabEditOpen(false);
          }}
        >
          <form
            className="edit-modal knowledge-tabs-editor-modal"
            onSubmit={saveTabEdits}
          >
            <div className="modal-heading">
              <div>
                <h2>Редактирование вкладок</h2>
                <p>Переименуйте вкладки или измените их порядок.</p>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Закрыть"
                onClick={() => setTabEditOpen(false)}
              >
                ×
              </button>
            </div>
            <ol className="knowledge-tab-editor-list">
              {tabDrafts.map((tab, index) => (
                <li key={tab.id}>
                  <input
                    aria-label={`Название вкладки ${index + 1}`}
                    value={tab.label}
                    onChange={(event) =>
                      setTabDrafts((current) =>
                        current.map((item) =>
                          item.id === tab.id
                            ? { ...item, label: event.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                  <div className="knowledge-tab-editor-actions">
                    <button
                      type="button"
                      className="button button-secondary"
                      aria-label={`Переместить ${tab.label} выше`}
                      title="Переместить выше"
                      disabled={index === 0}
                      onClick={() => moveTab(index, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="button button-secondary"
                      aria-label={`Переместить ${tab.label} ниже`}
                      title="Переместить ниже"
                      disabled={index === tabDrafts.length - 1}
                      onClick={() => moveTab(index, 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="button button-danger"
                      onClick={() => removeTab(tab)}
                    >
                      Удалить
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            {tabEditError && (
              <div className="form-error" role="alert">
                {tabEditError}
              </div>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={() => setTabEditOpen(false)}
              >
                Отмена
              </button>
              <button className="button button-primary">Сохранить</button>
            </div>
          </form>
        </div>
      )}
      {canEdit && entryDraft && (
        <KnowledgeEntryEditor
          entryDraft={entryDraft}
          setEntryDraft={setEntryDraft}
          saveEntry={saveEntry}
          showConfirm={showConfirm}
          entryActiveTab={entryActiveTab}
          setEntryActiveTab={setEntryActiveTab}
          entryDragOver={entryDragOver}
          setEntryDragOver={setEntryDragOver}
          handleEntryFilesDrop={handleEntryFilesDrop}
          addFiles={addFiles}
          logEditorDraft={logEditorDraft}
          setLogEditorDraft={setLogEditorDraft}
          saveKnowledgeLog={saveKnowledgeLog}
          error={error}
        />
      )}
      {logPreview && (
        <div
          className="modal-backdrop knowledge-preview-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setLogPreview(null);
          }}
        >
          <section
            className="edit-modal knowledge-preview-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="knowledge-preview-title"
          >
            <div className="modal-heading">
              <div>
                <h2 id="knowledge-preview-title">
                  {logPreview.type === "photo"
                    ? "Просмотр фото"
                    : "Просмотр лога"}
                </h2>
                <p>{logPreview.name}</p>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Закрыть"
                onClick={() => setLogPreview(null)}
              >
                ×
              </button>
            </div>
            {logPreview.type === "photo" ? (
              <img
                className="knowledge-preview-image"
                src={logPreview.dataUrl}
                alt={logPreview.name}
              />
            ) : (
              <pre className="knowledge-preview-log">
                {formatKnowledgeLog(logPreview.content)}
              </pre>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={() => setLogPreview(null)}
              >
                Закрыть
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

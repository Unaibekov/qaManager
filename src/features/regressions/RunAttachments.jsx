import React, { useCallback, useEffect, useRef, useState } from "react";
import { useAppDialog } from "../../components/AppDialog.jsx";
import { makeId } from "../../services/database.js";
import { useAuth } from "../auth/useAuth.js";
import LogViewer from "./LogViewer.jsx";

export default function RunAttachments({
  attachments,
  comment,
  disabled,
  onAdd,
  onRemove,
  onCommentChange,
}) {
  const { canEdit } = useAuth();
  const { confirm: showConfirm, alert: showAlert } = useAppDialog();
  const logTextareaRef = useRef(null);
  const logDropzoneRef = useRef(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("comments");
  const [commentValue, setCommentValue] = useState(comment || "");
  const [preview, setPreview] = useState(null);
  const [editingLog, setEditingLog] = useState(false);
  const [logName, setLogName] = useState("log.txt");
  const [logText, setLogText] = useState("");
  const [logDragOver, setLogDragOver] = useState(false);
  const [logFileError, setLogFileError] = useState("");
  const [savingLog, setSavingLog] = useState(false);
  const pendingLogId = useRef(null);
  const originalLog = useRef(null);
  const [photoDragOver, setPhotoDragOver] = useState(false);
  const photos = attachments.filter(
    (item) =>
      item.type === "photo" ||
      (!item.type && item.mimeType?.startsWith("image/")),
  );
  const logs = attachments.filter(
    (item) =>
      item.type === "log" ||
      (!item.type && !item.mimeType?.startsWith("image/")),
  );
  useEffect(() => setCommentValue(comment || ""), [comment]);
  useEffect(() => {
    if (modalOpen && activeTab === "logs" && !editingLog && !disabled)
      logDropzoneRef.current?.focus();
  }, [modalOpen, activeTab, editingLog, disabled]);
  useEffect(() => {
    if (!canEdit || !modalOpen || activeTab !== "photos" || disabled)
      return undefined;
    function handlePhotoPaste(event) {
      const imageItem = Array.from(event.clipboardData?.items || []).find(
        (item) => item.type.startsWith("image/"),
      );
      const image = imageItem?.getAsFile();
      if (!image) return;
      event.preventDefault();
      const extension =
        image.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
      const file = new File(
        [image],
        image.name || `screenshot-${photos.length + 1}.${extension}`,
        { type: image.type },
      );
      onAdd({ type: "photo", file });
    }
    window.addEventListener("paste", handlePhotoPaste);
    return () => window.removeEventListener("paste", handlePhotoPaste);
  }, [modalOpen, activeTab, disabled, onAdd, photos.length, canEdit]);
  const photoInputId = React.useId();
  const logInputId = React.useId();
  function handlePhotoDrop(event) {
    event.preventDefault();
    setPhotoDragOver(false);
    if (disabled) return;
    const file = Array.from(event.dataTransfer.files || []).find((item) =>
      item.type.startsWith("image/"),
    );
    if (file) onAdd({ type: "photo", file });
  }
  async function handleLogFileDrop(event) {
    event.preventDefault();
    setLogDragOver(false);
    if (disabled) return;
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    await loadLogFile(file);
  }
  async function loadLogFile(file) {
    try {
      if (!originalLog.current) pendingLogId.current = null;
      setLogName(file.name || `log-${logs.length + 1}.txt`);
      setLogText(await file.text());
      setLogFileError("");
      setPreview(null);
      setEditingLog(true);
    } catch {
      setLogFileError(
        "Не удалось прочитать файл. Попробуйте выбрать текстовый лог.",
      );
    }
  }
  const handleLogClipboardPaste = useCallback(
    (event) => {
      const clipboardItem = Array.from(event.clipboardData?.items || [])
        .find(
          (item) =>
            item.kind === "file" &&
            (item.type.startsWith("text/") || item.type === "application/json"),
        )
        ?.getAsFile();
      const text = event.clipboardData?.getData("text/plain");
      if (!clipboardItem && !text) return;
      pendingLogId.current = null;
      event.preventDefault();
      event.stopPropagation();
      setPreview(null);
      setLogFileError("");
      if (clipboardItem) {
        setLogName(clipboardItem.name || `log-${logs.length + 1}.txt`);
        clipboardItem
          .text()
          .then(setLogText)
          .catch(() =>
            setLogFileError("Не удалось прочитать файл из буфера обмена."),
          );
      } else {
        setLogName(`log-${logs.length + 1}.txt`);
        setLogText(text);
      }
      setEditingLog(true);
    },
    [logs.length],
  );
  useEffect(() => {
    if (
      !canEdit ||
      !modalOpen ||
      activeTab !== "logs" ||
      editingLog ||
      disabled
    )
      return undefined;
    window.addEventListener("paste", handleLogClipboardPaste);
    return () => window.removeEventListener("paste", handleLogClipboardPaste);
  }, [
    modalOpen,
    activeTab,
    editingLog,
    disabled,
    handleLogClipboardPaste,
    canEdit,
  ]);
  async function handleLogPaste(event) {
    const clipboardFile = Array.from(event.clipboardData?.items || [])
      .find(
        (item) =>
          item.kind === "file" &&
          (item.type.startsWith("text/") || item.type === "application/json"),
      )
      ?.getAsFile();
    if (clipboardFile) {
      event.preventDefault();
      try {
        setLogName(clipboardFile.name || `log-${logs.length + 1}.txt`);
        setLogText(await clipboardFile.text());
        setLogFileError("");
      } catch {
        setLogFileError("Не удалось прочитать файл из буфера обмена.");
      }
      return;
    }
    const text = event.clipboardData?.getData("text/plain");
    if (!text) return;
    event.preventDefault();
    const textarea = logTextareaRef.current;
    const start = textarea?.selectionStart ?? logText.length;
    const end = textarea?.selectionEnd ?? logText.length;
    setLogText(
      (current) => `${current.slice(0, start)}${text}${current.slice(end)}`,
    );
    setLogFileError("");
    window.requestAnimationFrame(() =>
      textarea?.setSelectionRange(start + text.length, start + text.length),
    );
  }
  async function saveLog(event) {
    event.preventDefault();
    if (!canEdit || disabled || !logText.trim() || savingLog) return;
    setSavingLog(true);
    pendingLogId.current ||= makeId();
    try {
      const saved = await onAdd({
        ...(originalLog.current || {}),
        id: pendingLogId.current,
        type: "log",
        name: logName.trim() || `log-${logs.length + 1}.txt`,
        content: logText,
        mimeType: "text/plain",
        addedAt: originalLog.current?.addedAt || new Date().toISOString(),
      });
      if (!saved) {
        setLogFileError("Не удалось сохранить лог. Попробуйте ещё раз.");
        return;
      }
      pendingLogId.current = null;
      originalLog.current = null;
      setLogFileError("");
      setEditingLog(false);
      setLogText("");
    } catch {
      setLogFileError("Не удалось сохранить лог. Попробуйте ещё раз.");
    } finally {
      setSavingLog(false);
    }
  }
  async function confirmRemoveLog(log) {
    if (!(await showConfirm(`Удалить лог «${log.name}»?`))) return;
    if (await onRemove(log.id)) setPreview(null);
  }
  function editSavedLog(log) {
    if (!canEdit || disabled) return;
    originalLog.current = log;
    pendingLogId.current = log.id;
    setLogName(log.name || "log.txt");
    setLogText(log.content || "");
    setLogFileError("");
    setPreview(null);
    setEditingLog(true);
  }
  if (!canEdit)
    return (
      <>
        <button
          type="button"
          className="run-attachment-add"
          aria-label="Просмотр комментариев и вложений"
          onClick={() => setModalOpen(true)}
        >
          ◉
          {attachments.length > 0 && (
            <span className="run-attachment-count">{attachments.length}</span>
          )}
        </button>
        {modalOpen && (
          <div className="modal-backdrop run-attachment-backdrop">
            <section
              className="edit-modal run-attachment-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Комментарии и вложения"
            >
              <div className="modal-heading">
                <h2>Комментарии и вложения</h2>
                <button
                  className="icon-button"
                  type="button"
                  onClick={() => setModalOpen(false)}
                >
                  ×
                </button>
              </div>
              <p>{comment || "Нет комментария"}</p>
              {photos.map((photo) => (
                <div key={photo.id}>
                  <b>{photo.name}</b>
                  <img
                    style={{ maxWidth: "100%" }}
                    src={photo.dataUrl}
                    alt={photo.name}
                  />
                </div>
              ))}
              {logs.map((log) => (
                <div key={log.id}>
                  <b>{log.name}</b>
                  <LogViewer content={log.content} />
                </div>
              ))}
              <div className="modal-actions">
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={() => setModalOpen(false)}
                >
                  Закрыть
                </button>
              </div>
            </section>
          </div>
        )}
      </>
    );
  return (
    <>
      <button
        type="button"
        className="run-attachment-add"
        aria-label="Дополнительно"
        disabled={disabled}
        title="Дополнительно"
        onClick={() => {
          setModalOpen(true);
          setActiveTab("comments");
          setPreview(null);
          setEditingLog(false);
          originalLog.current = null;
          pendingLogId.current = null;
        }}
      >
        <span aria-hidden="true">＋</span>
        {attachments.length > 0 && (
          <span className="run-attachment-count">{attachments.length}</span>
        )}
      </button>
      {modalOpen && (
        <div
          className="modal-backdrop run-attachment-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setModalOpen(false);
          }}
        >
          <section
            className={`edit-modal run-attachment-modal ${activeTab === "logs" && editingLog ? "is-editing-log" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="run-attachment-title"
          >
            <div className="modal-heading">
              <div>
                <h2 id="run-attachment-title">Комментарии, скрины, логи</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Закрыть"
                onClick={() => setModalOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="run-attachment-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "comments"}
                className={activeTab === "comments" ? "active" : ""}
                onClick={() => {
                  setActiveTab("comments");
                  setPreview(null);
                  setEditingLog(false);
                  originalLog.current = null;
                  pendingLogId.current = null;
                }}
              >
                Комментарии
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "photos"}
                className={activeTab === "photos" ? "active" : ""}
                onClick={() => {
                  setActiveTab("photos");
                  setPreview(null);
                  setEditingLog(false);
                  originalLog.current = null;
                  pendingLogId.current = null;
                }}
              >
                Скрины <span>{photos.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "logs"}
                className={activeTab === "logs" ? "active" : ""}
                onClick={() => {
                  setActiveTab("logs");
                  setPreview(null);
                  setEditingLog(false);
                  originalLog.current = null;
                  pendingLogId.current = null;
                }}
              >
                Логи <span>{logs.length}</span>
              </button>
            </div>
            {activeTab === "comments" && (
              <div className="run-attachment-panel run-comment-panel">
                <label className="field-label">
                  Комментарий
                  <textarea
                    rows="5"
                    value={commentValue}
                    disabled={disabled}
                    onChange={(event) => setCommentValue(event.target.value)}
                    onBlur={() => {
                      if (commentValue !== (comment || ""))
                        onCommentChange(commentValue);
                    }}
                    placeholder="Комментарий..."
                  />
                </label>
              </div>
            )}
            {activeTab === "photos" &&
              (preview ? (
                <div className="run-photo-preview">
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => setPreview(null)}
                  >
                    ← К списку фото
                  </button>
                  <img src={preview.dataUrl} alt={preview.name} />
                  <div>
                    <b>{preview.name}</b>
                    <button
                      type="button"
                      className="button button-danger"
                      disabled={disabled}
                      onClick={() => {
                        onRemove(preview.id);
                        setPreview(null);
                      }}
                    >
                      Удалить
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className={`run-attachment-panel run-photo-drop-area ${photoDragOver ? "is-drag-over" : ""}`}
                  onDragEnter={(event) => {
                    event.preventDefault();
                    setPhotoDragOver(true);
                  }}
                  onDragOver={(event) => {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "copy";
                    setPhotoDragOver(true);
                  }}
                  onDragLeave={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget))
                      setPhotoDragOver(false);
                  }}
                  onDrop={handlePhotoDrop}
                >
                  <div className="run-photo-dropzone">
                    <span>Добавь, перетащи или вставь из буфера</span>
                    <label
                      className={`button button-secondary run-photo-upload ${disabled ? "disabled" : ""}`}
                      htmlFor={photoInputId}
                    >
                      Выбрать фото
                      <input
                        id={photoInputId}
                        type="file"
                        accept="image/*"
                        disabled={disabled}
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (file) onAdd({ type: "photo", file });
                          event.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                  {photos.length > 0 && (
                    <div className="run-photo-grid">
                      {photos.map((photo) => (
                        <div className="run-photo-card" key={photo.id}>
                          <button
                            type="button"
                            className="run-photo-open"
                            onClick={() => setPreview(photo)}
                          >
                            <img src={photo.dataUrl} alt={photo.name} />
                            <span title={photo.name}>{photo.name}</span>
                          </button>
                          <button
                            type="button"
                            className="run-attachment-remove"
                            aria-label={`Удалить ${photo.name}`}
                            disabled={disabled}
                            onClick={() => onRemove(photo.id)}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            {activeTab === "logs" &&
              (preview ? (
                <div className="run-log-preview">
                  <div className="run-log-preview-heading">
                    <button
                      type="button"
                      className="button button-secondary"
                      onClick={() => setPreview(null)}
                    >
                      ← К списку логов
                    </button>
                    <b>{preview.name}</b>
                    {!disabled && (
                      <button
                        type="button"
                        className="button button-secondary"
                        onClick={() => editSavedLog(preview)}
                      >
                        Редактировать
                      </button>
                    )}
                    <button
                      type="button"
                      className="button button-danger"
                      disabled={disabled}
                      onClick={() => confirmRemoveLog(preview)}
                    >
                      Удалить
                    </button>
                  </div>
                  <LogViewer content={preview.content} />
                </div>
              ) : (
                <div
                  className={`run-attachment-panel ${!editingLog ? `run-log-drop-area ${logDragOver ? "is-drag-over" : ""}` : ""}`}
                  onDragEnter={(event) => {
                    if (!editingLog) {
                      event.preventDefault();
                      setLogDragOver(true);
                    }
                  }}
                  onDragOver={(event) => {
                    if (!editingLog) {
                      event.preventDefault();
                      event.dataTransfer.dropEffect = "copy";
                      setLogDragOver(true);
                    }
                  }}
                  onDragLeave={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget))
                      setLogDragOver(false);
                  }}
                  onDrop={!editingLog ? handleLogFileDrop : undefined}
                >
                  {editingLog ? (
                    <form
                      id="run-log-editor-form"
                      className="run-log-editor"
                      onSubmit={saveLog}
                    >
                      <label className="field-label">
                        Название файла
                        <input
                          value={logName}
                          onChange={(event) => setLogName(event.target.value)}
                        />
                      </label>
                      <label className="field-label">
                        Текст лога
                        <textarea
                          ref={logTextareaRef}
                          autoFocus
                          value={logText}
                          onChange={(event) => setLogText(event.target.value)}
                          onPaste={handleLogPaste}
                          onDragEnter={(event) => {
                            event.preventDefault();
                            setLogDragOver(true);
                          }}
                          onDragOver={(event) => {
                            event.preventDefault();
                            event.dataTransfer.dropEffect = "copy";
                            setLogDragOver(true);
                          }}
                          onDragLeave={() => setLogDragOver(false)}
                          onDrop={handleLogFileDrop}
                          className={logDragOver ? "is-drag-over" : ""}
                          placeholder="Вставьте лог или перетащите файл сюда…"
                        />
                        {logFileError && (
                          <small className="run-log-file-error" role="alert">
                            {logFileError}
                          </small>
                        )}
                      </label>
                    </form>
                  ) : (
                    <>
                      <div
                        ref={logDropzoneRef}
                        className="run-log-dropzone"
                        tabIndex={0}
                        onPaste={handleLogClipboardPaste}
                      >
                        <span>Добавь, перетащи или вставь из буфера</span>
                        <label
                          className={`button button-secondary run-log-upload ${disabled ? "disabled" : ""}`}
                          htmlFor={logInputId}
                        >
                          Выбрать файл
                          <input
                            id={logInputId}
                            type="file"
                            accept=".txt,.log,.json,text/plain,application/json"
                            disabled={disabled}
                            onChange={(event) => {
                              const file = event.target.files?.[0];
                              if (file) loadLogFile(file);
                              event.target.value = "";
                            }}
                          />
                        </label>
                        {logFileError && (
                          <small className="run-log-file-error" role="alert">
                            {logFileError}
                          </small>
                        )}
                      </div>
                      {logs.length > 0 && (
                        <ul className="run-log-list">
                          {logs.map((log) => (
                            <li key={log.id}>
                              <button
                                type="button"
                                className="run-log-open"
                                onClick={() => setPreview(log)}
                              >
                                <span className="run-log-file-icon">LOG</span>
                                <span>
                                  <b>{log.name}</b>
                                  <small>
                                    {log.content
                                      ? `${log.content.length.toLocaleString("ru-RU")} символов`
                                      : "Файл лога"}
                                  </small>
                                </span>
                              </button>
                              <button
                                type="button"
                                className="run-attachment-remove"
                                aria-label={`Удалить ${log.name}`}
                                disabled={disabled}
                                onClick={() => confirmRemoveLog(log)}
                              >
                                ×
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </div>
              ))}
            <div
              className={`modal-actions run-attachment-footer ${activeTab === "logs" && editingLog ? "is-editing-log" : ""}`}
            >
              {activeTab === "logs" && editingLog && (
                <>
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => {
                      pendingLogId.current = null;
                      originalLog.current = null;
                      setEditingLog(false);
                    }}
                  >
                    Отмена
                  </button>
                  <button
                    type="submit"
                    form="run-log-editor-form"
                    className="button button-primary"
                    disabled={!logText.trim() || savingLog}
                  >
                    Сохранить лог
                  </button>
                </>
              )}
              <button
                type="button"
                className="button button-secondary"
                onClick={() => setModalOpen(false)}
              >
                Закрыть
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

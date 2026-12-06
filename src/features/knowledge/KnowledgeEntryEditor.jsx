import React from "react";

export default function KnowledgeEntryEditor({
  entryDraft,
  setEntryDraft,
  saveEntry,
  showConfirm,
  entryActiveTab,
  setEntryActiveTab,
  entryDragOver,
  setEntryDragOver,
  handleEntryFilesDrop,
  addFiles,
  logEditorDraft,
  setLogEditorDraft,
  saveKnowledgeLog,
  error,
}) {
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setEntryDraft(null);
      }}
    >
      <form className="edit-modal knowledge-entry-modal" onSubmit={saveEntry}>
        <div className="modal-heading">
          <div>
            <h2>{entryDraft.id ? "Изменить запись" : "Новая запись"}</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Закрыть"
            onClick={() => setEntryDraft(null)}
          >
            ×
          </button>
        </div>
        {(() => {
          const attachments = entryDraft.attachments || [];
          const photos = attachments.filter((file) => file.type === "photo");
          const logs = attachments.filter((file) => file.type === "log");
          const removeFile = async (fileId) => {
            const file = attachments.find((item) => item.id === fileId);
            if (
              file?.type === "log" &&
              !(await showConfirm(`Удалить лог «${file.name}»?`, "Удалить лог"))
            )
              return;
            setEntryDraft((current) => ({
              ...current,
              attachments: (current.attachments || []).filter(
                (item) => item.id !== fileId,
              ),
            }));
          };
          return (
            <>
              <div
                className="knowledge-entry-tabs"
                role="tablist"
                aria-label="Поля и вложения записи"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={entryActiveTab === "details"}
                  className={entryActiveTab === "details" ? "active" : ""}
                  onClick={() => setEntryActiveTab("details")}
                >
                  Описание
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={entryActiveTab === "photos"}
                  className={entryActiveTab === "photos" ? "active" : ""}
                  onClick={() => setEntryActiveTab("photos")}
                >
                  Фото <span>{photos.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={entryActiveTab === "logs"}
                  className={entryActiveTab === "logs" ? "active" : ""}
                  onClick={() => setEntryActiveTab("logs")}
                >
                  Логи <span>{logs.length}</span>
                </button>
              </div>
              {entryActiveTab === "details" && (
                <div className="knowledge-entry-tab-panel" role="tabpanel">
                  <label className="field-label">
                    Название
                    <input
                      autoFocus
                      value={entryDraft.title}
                      onChange={(event) =>
                        setEntryDraft((current) => ({
                          ...current,
                          title: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label className="field-label">
                    Информация
                    <textarea
                      rows="8"
                      value={entryDraft.content}
                      onChange={(event) =>
                        setEntryDraft((current) => ({
                          ...current,
                          content: event.target.value,
                        }))
                      }
                    />
                  </label>
                </div>
              )}
              {entryActiveTab === "photos" && (
                <div className="knowledge-entry-tab-panel" role="tabpanel">
                  <div
                    className={`knowledge-attachment-dropzone ${entryDragOver ? "is-drag-over" : ""}`}
                    onDragEnter={(event) => {
                      event.preventDefault();
                      setEntryDragOver(true);
                    }}
                    onDragOver={(event) => {
                      event.preventDefault();
                      event.dataTransfer.dropEffect = "copy";
                      setEntryDragOver(true);
                    }}
                    onDragLeave={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget))
                        setEntryDragOver(false);
                    }}
                    onDrop={handleEntryFilesDrop}
                  >
                    <span>Добавь, перетащи или вставь из буфера</span>
                    <label className="button button-secondary">
                      Выбрать фото
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={(event) => addFiles(event, "photo")}
                      />
                    </label>
                  </div>
                  <div className="knowledge-draft-attachments">
                    {photos.map((file) => (
                      <div className="knowledge-draft-photo" key={file.id}>
                        <img src={file.dataUrl} alt={file.name} />
                        <span title={file.name}>{file.name}</span>
                        <button
                          type="button"
                          className="icon-button danger"
                          aria-label={`Убрать ${file.name}`}
                          onClick={() => removeFile(file.id)}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {entryActiveTab === "logs" && (
                <div className="knowledge-entry-tab-panel" role="tabpanel">
                  {logEditorDraft ? (
                    <div className="knowledge-log-editor">
                      <label className="field-label">
                        Название файла
                        <input
                          value={logEditorDraft.name}
                          onChange={(event) =>
                            setLogEditorDraft((current) => ({
                              ...current,
                              name: event.target.value,
                            }))
                          }
                        />
                      </label>
                      <label className="field-label">
                        Текст лога
                        <textarea
                          className="knowledge-log-editor-text"
                          rows="12"
                          value={logEditorDraft.content}
                          onChange={(event) =>
                            setLogEditorDraft((current) => ({
                              ...current,
                              content: event.target.value,
                            }))
                          }
                          placeholder="Вставьте лог или JSON…"
                        />
                      </label>
                      <div className="knowledge-log-editor-actions">
                        <button
                          type="button"
                          className="button button-secondary"
                          onClick={() => setLogEditorDraft(null)}
                        >
                          Отмена
                        </button>
                        <button
                          type="button"
                          className="button button-primary"
                          disabled={!logEditorDraft.content.trim()}
                          onClick={saveKnowledgeLog}
                        >
                          Сохранить лог
                        </button>
                        <button
                          type="button"
                          className="button button-secondary"
                          onClick={() => setEntryDraft(null)}
                        >
                          Закрыть
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div
                        className={`knowledge-attachment-dropzone ${entryDragOver ? "is-drag-over" : ""}`}
                        onDragEnter={(event) => {
                          event.preventDefault();
                          setEntryDragOver(true);
                        }}
                        onDragOver={(event) => {
                          event.preventDefault();
                          event.dataTransfer.dropEffect = "copy";
                          setEntryDragOver(true);
                        }}
                        onDragLeave={(event) => {
                          if (
                            !event.currentTarget.contains(event.relatedTarget)
                          )
                            setEntryDragOver(false);
                        }}
                        onDrop={handleEntryFilesDrop}
                      >
                        <span>Добавь, перетащи или вставь из буфера</span>
                        <label className="button button-secondary">
                          Выбрать файл
                          <input
                            type="file"
                            accept=".txt,.log,.json,text/plain,application/json"
                            onChange={(event) => addFiles(event, "log")}
                          />
                        </label>
                      </div>
                      <div className="knowledge-draft-files">
                        {logs.map((file) => (
                          <div key={file.id}>
                            <span>{file.name}</span>
                            <button
                              type="button"
                              className="icon-button danger"
                              aria-label={`Убрать ${file.name}`}
                              onClick={() => removeFile(file.id)}
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          );
        })()}
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        {!(logEditorDraft && entryActiveTab === "logs") && (
          <div className="modal-actions">
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setEntryDraft(null)}
            >
              Отмена
            </button>
            <button
              className="button button-primary"
              disabled={!entryDraft.title.trim() || Boolean(logEditorDraft)}
            >
              Сохранить
            </button>
          </div>
        )}
      </form>
    </div>
  );
}

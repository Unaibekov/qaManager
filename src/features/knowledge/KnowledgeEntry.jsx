import React from "react";
import { useAuth } from "../auth/useAuth.js";

export default function KnowledgeEntry({
  entry,
  collapsed,
  onToggle,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
  onEdit,
  onDelete,
  onPreview,
  formatLog,
}) {
  const { canEdit } = useAuth();
  return (
    <article className={`knowledge-entry ${collapsed ? "is-collapsed" : ""}`}>
      <div className="knowledge-entry-heading">
        <button
          type="button"
          className="knowledge-entry-toggle case-collapse-toggle"
          aria-expanded={!collapsed}
          onClick={onToggle}
        >
          <span className="case-collapse-title">{entry.title}</span>
        </button>
        {canEdit && (
          <div className="knowledge-entry-controls">
            <button
              type="button"
              className="icon-button"
              aria-label={`Переместить «${entry.title}» выше`}
              title="Переместить выше"
              disabled={!canMoveUp}
              onClick={onMoveUp}
            >
              ↑
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label={`Переместить «${entry.title}» ниже`}
              title="Переместить ниже"
              disabled={!canMoveDown}
              onClick={onMoveDown}
            >
              ↓
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label={`Изменить «${entry.title}»`}
              title="Изменить"
              onClick={onEdit}
            >
              ✎
            </button>
            <button
              type="button"
              className="icon-button danger"
              aria-label={`Удалить «${entry.title}»`}
              title="Удалить"
              onClick={onDelete}
            >
              ×
            </button>
          </div>
        )}
      </div>
      {!collapsed && (
        <>
          {entry.content && <p>{entry.content}</p>}
          {entry.attachments?.length > 0 && (
            <div className="knowledge-attachments">
              {entry.attachments.map((file) =>
                file.type === "photo" ? (
                  <button
                    type="button"
                    className="knowledge-photo"
                    key={file.id}
                    onClick={() => onPreview({ ...file, type: "photo" })}
                  >
                    <img src={file.dataUrl} alt={file.name} />
                    <span>{file.name}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="knowledge-log"
                    key={file.id}
                    onClick={() => onPreview(file)}
                  >
                    <span className="run-log-file-icon">LOG</span>
                    <span>{file.name}</span>
                  </button>
                ),
              )}
            </div>
          )}
        </>
      )}
    </article>
  );
}

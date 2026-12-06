import React from "react";

export default function EmptyState({ icon, title, text, action, onAction }) {
  return (
    <div className="empty-state">
      <span className="empty-icon">{icon}</span>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action && (
        <button className="button button-secondary" onClick={onAction}>
          {action}
        </button>
      )}
    </div>
  );
}

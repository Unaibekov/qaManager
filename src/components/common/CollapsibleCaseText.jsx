import React, { useState } from "react";

export default function CollapsibleCaseText({
  text = "",
  content,
  renderText,
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <>
      {renderText ? renderText(text) : text}
      {content?.trim() && (
        <>
          <button
            type="button"
            className="case-text-toggle"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? "Свернуть список" : "Показать список"}
          </button>
          {expanded && (
            <span className="case-accordion-content">
              {renderText ? renderText(content) : content}
            </span>
          )}
        </>
      )}
    </>
  );
}

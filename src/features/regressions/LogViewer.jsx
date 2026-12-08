import React, { useMemo, useState } from "react";

function findFoldableLines(lines) {
  const stack = [];
  const tags = [];
  const ranges = new Map();
  let quote = "";
  let blockComment = false;
  const pairs = { "}": "{", "]": "[", ")": "(" };
  lines.forEach((line, index) => {
    const tag = line.match(/^\s*<(\/)?([a-zA-Z][\w:.-]*)\b[^>]*>/);
    if (tag && !/\/\s*>$/.test(tag[0])) {
      if (!tag[1] && !line.includes(`</${tag[2]}>`))
        tags.push({ name: tag[2], line: index });
      else if (tag[1] && tags.at(-1)?.name === tag[2]) {
        const start = tags.pop().line;
        if (index > start + 1)
          ranges.set(start, Math.max(ranges.get(start) ?? 0, index));
      }
    }
    let escaped = false;
    for (let i = 0; i < line.length; i += 1) {
      const char = line[i];
      const next = line[i + 1];
      if (blockComment) {
        if (char === "*" && next === "/") {
          blockComment = false;
          i += 1;
        }
        continue;
      }
      if (quote) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === quote) quote = "";
        continue;
      }
      if (char === "/" && next === "/") break;
      if (char === "/" && next === "*") {
        blockComment = true;
        i += 1;
        continue;
      }
      if (char === '"' || char === "'" || char === "`") {
        quote = char;
        continue;
      }
      if (char === "{" || char === "[" || char === "(")
        stack.push({ char, line: index });
      else if (pairs[char] && stack.at(-1)?.char === pairs[char]) {
        const start = stack.pop().line;
        if (index > start + 1)
          ranges.set(start, Math.max(ranges.get(start) ?? 0, index));
      }
    }
    if (quote !== "`") quote = "";
  });
  return ranges;
}

function TextLogViewer({ content }) {
  const [collapsed, setCollapsed] = useState(() => new Set());
  const lines = useMemo(() => content.split("\n"), [content]);
  const ranges = useMemo(() => findFoldableLines(lines), [lines]);
  let hiddenUntil = -1;
  return (
    <div className="run-log-content text-log-viewer">
      {lines.map((line, index) => {
        if (index < hiddenUntil) return null;
        const end = ranges.get(index);
        const isCollapsed = collapsed.has(index) && end !== undefined;
        if (isCollapsed) hiddenUntil = end;
        return (
          <div className="text-log-line" key={index}>
            {end !== undefined ? (
              <button
                type="button"
                className="text-log-fold"
                aria-expanded={!isCollapsed}
                aria-label={`${isCollapsed ? "Развернуть" : "Свернуть"} блок на строке ${index + 1}`}
                onClick={() =>
                  setCollapsed((current) => {
                    const next = new Set(current);
                    next.has(index) ? next.delete(index) : next.add(index);
                    return next;
                  })
                }
              >
                {isCollapsed ? "▸" : "▾"}
              </button>
            ) : (
              <span className="text-log-fold-spacer" />
            )}
            <span>
              {line || "\u200b"}
              {isCollapsed && <span className="text-log-ellipsis"> … </span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function JsonNode({ name, value, root = false }) {
  const container = value !== null && typeof value === "object";
  const label =
    name === undefined ? null : (
      <>
        <span className="json-key">{JSON.stringify(name)}</span>:{" "}
      </>
    );
  if (!container) {
    return (
      <div className="json-value">
        {label}
        <span className={`json-${value === null ? "null" : typeof value}`}>
          {JSON.stringify(value)}
        </span>
      </div>
    );
  }
  const array = Array.isArray(value);
  const entries = Object.entries(value);
  return (
    <details open={root ? true : undefined}>
      <summary>
        {label}
        <span className="json-bracket">
          {array ? "[" : "{"} … {array ? "]" : "}"}
        </span>{" "}
        <span className="json-count">{entries.length}</span>
      </summary>
      <div className="json-children">
        {entries.map(([key, item]) => (
          <JsonNode key={key} name={array ? undefined : key} value={item} />
        ))}
      </div>
    </details>
  );
}

export default function LogViewer({ content = "" }) {
  let value;
  try {
    value = JSON.parse(content);
  } catch {
    return <TextLogViewer key={content} content={content} />;
  }
  return (
    <div className="run-log-content json-viewer">
      <JsonNode value={value} root />
    </div>
  );
}

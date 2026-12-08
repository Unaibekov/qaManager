import React, { useEffect, useRef, useState } from "react";
import { runStatusTone } from "./constants.js";
import { useAuth } from "../auth/useAuth.js";

export default function StatusPicker({
  value,
  options,
  label,
  disabled,
  onChange,
  onMarkAll,
}) {
  const [open, setOpen] = useState(false);
  const { canEdit } = useAuth();
  const pickerRef = useRef(null);
  const tone = runStatusTone[value] || "unchecked";
  useEffect(() => {
    if (!open) return undefined;
    const closeOtherPickers = (event) => {
      if (event.type === "keydown" && event.key !== "Escape") return;
      if (
        event.type === "pointerdown" &&
        pickerRef.current?.contains(event.target)
      )
        return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", closeOtherPickers);
    document.addEventListener("keydown", closeOtherPickers);
    return () => {
      document.removeEventListener("pointerdown", closeOtherPickers);
      document.removeEventListener("keydown", closeOtherPickers);
    };
  }, [open]);
  if (!canEdit)
    return (
      <span
        className={`status-picker-trigger run-status-select-${tone}`}
        aria-label={label}
      >
        {value}
      </span>
    );
  return (
    <div ref={pickerRef} className={`status-picker ${open ? "open" : ""}`}>
      <button
        type="button"
        className={`status-picker-trigger run-status-select-${tone}`}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        <span>{value}</span>
        <i aria-hidden="true" />
      </button>
      {open && (
        <div
          className="status-picker-menu"
          role="listbox"
          aria-label={`Статус: ${label}`}
        >
          {options.map((option) => (
            <div
              className={`status-picker-option-row ${option === value ? "selected" : ""}`}
              key={option}
            >
              <button
                type="button"
                role="option"
                aria-selected={option === value}
                className="status-picker-option"
                onClick={() => {
                  onChange(option);
                  setOpen(false);
                }}
              >
                {option}
              </button>
              {option === "Успешно" && (
                <button
                  type="button"
                  className="status-picker-all"
                  disabled={disabled}
                  title="Отметить все кейсы этого теста как успешные"
                  onClick={() => {
                    onMarkAll();
                    setOpen(false);
                  }}
                >
                  ВСЕ
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

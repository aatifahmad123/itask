import { useEffect, useRef, useState } from "react";
import { formatDate, parseDisplayDate } from "./ui";

interface Props {
  id: string;
  value: string; // YYYY-MM-DD (what the API uses), or "" when empty/invalid
  onChange: (iso: string) => void;
}

/**
 * Date field that always shows and accepts DD/MM/YYYY, regardless of browser locale.
 * Type the date (slashes are added automatically) or pick it from the calendar button.
 */
export default function DateInput({ id, value, onChange }: Props) {
  const [text, setText] = useState(value ? formatDate(value) : "");
  const pickerRef = useRef<HTMLInputElement>(null);

  // Keep the text in sync when the value is changed from outside (e.g. the form is reset).
  useEffect(() => {
    if (value && parseDisplayDate(text) !== value) setText(formatDate(value));
    if (!value && parseDisplayDate(text)) setText("");
  }, [value]);

  const handleType = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 8);
    const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean);
    const next = parts.join("/");
    setText(next);
    onChange(parseDisplayDate(next) ?? "");
  };

  return (
    <div className="relative">
      <input
        id={id}
        className="input pr-10"
        inputMode="numeric"
        placeholder="DD/MM/YYYY"
        value={text}
        onChange={(e) => handleType(e.target.value)}
      />
      <button
        type="button"
        className="icon-btn absolute right-1 top-1/2 -translate-y-1/2"
        aria-label="Open calendar"
        onClick={() => pickerRef.current?.showPicker?.()}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      </button>
      {/* Hidden native picker: only used for its calendar popup. */}
      <input
        ref={pickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden
        className="pointer-events-none absolute bottom-0 right-0 h-0 w-0 opacity-0"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setText(e.target.value ? formatDate(e.target.value) : "");
        }}
      />
    </div>
  );
}

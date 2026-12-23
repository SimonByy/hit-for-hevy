"use client";

import { Search, X } from "lucide-react";

/** A search field that reads as one at a glance: icon, clear outline and a button to empty it. */
export function SearchField({
  value,
  onChange,
  placeholder,
  label = placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label?: string;
}) {
  return (
    <div className="flex h-11 items-center gap-2 rounded-[10px] border border-secondary glass:border-separator bg-group px-3 focus-within:border-accent">
      <Search size={18} strokeWidth={2.25} className="shrink-0 text-label" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        enterKeyHint="search"
        className="h-full min-w-0 flex-1 bg-transparent text-[17px] text-label outline-none placeholder:text-secondary [&::-webkit-search-cancel-button]:hidden"
      />
      {value !== "" ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="-mr-3 flex h-11 w-11 items-center justify-center text-secondary"
        >
          <X size={18} strokeWidth={2} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

import React, { useId, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslation } from "react-i18next";

interface CollapsibleNotesProps {
  text: string;
  label: string;
  icon?: React.ReactNode;
}

/**
 * Notes on an itinerary card. Collapsed it takes exactly one line:
 * label, the first line of the note, and a toggle when there is more.
 */
export default function CollapsibleNotes({
  text,
  label,
}: CollapsibleNotesProps) {
  const { t } = useTranslation();
  const [isExpanded, setIsExpanded] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const disclosureId = useId().replace(/:/g, "");
  const triggerId = `note-${disclosureId}-trigger`;
  const panelId = `note-${disclosureId}-panel`;

  const firstLine = text.split("\n").find((line) => line.trim()) ?? text;
  // Short single-line notes fit as-is; anything longer gets a toggle.
  const canToggle = text.length > 25 || text.includes("\n");

  const handleToggle = () => {
    if (isExpanded && panelRef.current?.contains(document.activeElement)) {
      triggerRef.current?.focus();
    }
    setIsExpanded((prev) => !prev);
  };

  const labelChip = (
    <span className="shrink-0 text-xs font-semibold text-slate-500">{label}</span>
  );

  if (!canToggle) {
    return (
      <div className="editorial-card-soft mt-2 flex min-h-10 items-center gap-2 rounded-[16px] border border-slate-100/60 bg-slate-50/50 px-3.5 py-2">
        {labelChip}
        <span className="min-w-0 flex-1 truncate text-sm text-slate-700">{text}</span>
      </div>
    );
  }

  return (
    <div className="editorial-card-soft mt-2 rounded-[16px] border border-slate-100/60 bg-slate-50/50">
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        aria-expanded={isExpanded}
        aria-controls={panelId}
        title={isExpanded ? undefined : firstLine}
        onClick={(event) => {
          event.stopPropagation();
          handleToggle();
        }}
        className="flex min-h-10 w-full items-center gap-2 rounded-[16px] px-3.5 py-2 text-left hover:bg-slate-100/50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-400/30"
      >
        {labelChip}
        <span className="min-w-0 flex-1 truncate text-sm text-slate-700">
          {isExpanded ? "" : firstLine}
        </span>
        <span className="sr-only">
          {isExpanded
            ? t("disclosure.hide_label", { label })
            : t("disclosure.show_label", { label })}
        </span>
        {isExpanded ? (
          <ChevronUp size={14} aria-hidden="true" className="shrink-0 stroke-[3] text-sky-700" />
        ) : (
          <ChevronDown size={14} aria-hidden="true" className="shrink-0 stroke-[3] text-sky-700" />
        )}
      </button>
      <div ref={panelRef} id={panelId} aria-labelledby={triggerId} hidden={!isExpanded} className="px-3.5 pb-3">
        <p className="text-sm leading-6 text-slate-700 whitespace-pre-line text-pretty">
          {text}
        </p>
      </div>
    </div>
  );
}

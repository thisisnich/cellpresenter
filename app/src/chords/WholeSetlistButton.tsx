import { t } from "../i18n";

// Switches the chords between the song on air and the whole setlist.
export function WholeSetlistButton({ on, onChange, compact = false }: { on: boolean; onChange: (on: boolean) => void; compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      aria-pressed={on}
      title={t("chords.wholeSetlistHelp")}
      className={`${on ? "cp-btn-live" : "cp-btn"} ${compact ? "h-8" : "h-10"} px-3 py-0`}
    >
      {t("chords.wholeSetlist")}
    </button>
  );
}

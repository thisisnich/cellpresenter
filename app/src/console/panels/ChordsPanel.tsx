import { useMemo } from "react";
import { ChordControls } from "../../chords/ChordControls";
import { ChordSheet } from "../../chords/ChordSheet";
import { useSongPrefs, useViewPrefs } from "../../chords/prefs";
import { SetlistSheet } from "../../chords/SetlistSheet";
import { TextSizeButtons } from "../../chords/TextSizeButtons";
import { useLiveSong } from "../../chords/useLiveSong";
import { WholeSetlistButton } from "../../chords/WholeSetlistButton";
import { hasChords, sheetOf } from "../../domain/chordSheet";
import { t } from "../../i18n";
import { useConsole } from "../ConsoleContext";
import { useLive } from "../LiveContext";

// The song on air as a chord sheet, or every song of the open setlist, for
// a worship leader at the console.
export function ChordsPanel() {
  const { state, send, showItem } = useLive();
  const { setlist } = useConsole();
  const [view, setView] = useViewPrefs();
  const song = useLiveSong(state);
  const [prefs, setPrefs] = useSongPrefs(song?.id ?? null);
  const sheet = useMemo(() => (song ? sheetOf(song, prefs) : []), [song, prefs]);
  const aligned = state && sheet.length === state.slides.length;
  const whole = view.wholeSetlist;
  const fontScale = view.fontScale * 0.95;

  return (
    <div className="flex h-full flex-col bg-cp-panel font-ui text-[13px] text-cp-text">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-cp px-4 py-2.5">
        <h1 className="m-0 text-lg font-semibold">{whole ? (setlist?.name ?? t("panel.setlist")) : song?.title}</h1>
        <div className="flex flex-wrap items-end gap-3" data-guide="chord-controls">
          {!whole && song && <ChordControls songKey={song.key} semitones={prefs.semitones} capo={prefs.capo} onChange={setPrefs} compact />}
          <WholeSetlistButton on={whole} onChange={(wholeSetlist) => setView({ wholeSetlist })} compact />
          <TextSizeButtons scale={view.fontScale} onChange={(fontScale) => setView({ fontScale })} compact />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {whole ? (
          <SetlistSheet
            setlistId={setlist?.id ?? state?.setlist_id ?? null}
            version={setlist}
            state={state}
            fontScale={fontScale}
            surface="bg-cp-panel"
            onShow={(setlistId, itemId, slide) => void showItem(setlistId, itemId, slide ?? 0, slide === undefined)}
          />
        ) : song ? (
          <>
            {!hasChords(song) && <p className="m-0 px-3 pb-2 text-cp-muted">{t("chords.noChords")}</p>}
            <ChordSheet
              slides={sheet}
              current={aligned ? state.slide_index : -1}
              fontScale={fontScale}
              surface="bg-cp-panel"
              onPick={aligned ? (index) => void send({ type: "go_to", index }) : undefined}
            />
          </>
        ) : (
          <p className="m-0 mx-auto max-w-[36ch] p-6 text-center text-cp-muted">{t("chords.panelEmpty")}</p>
        )}
      </div>
    </div>
  );
}

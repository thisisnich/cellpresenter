import { useEffect, useMemo, useState } from "react";
import { hasChords, keyInfo, sheetOf } from "../domain/chordSheet";
import type { LiveState } from "../generated/LiveState";
import type { SetlistSummary } from "../generated/SetlistSummary";
import { t } from "../i18n";
import { api, ApiError, controlPinSet, setControlPin, type LiveCommand } from "../lib/api";
import { useLiveState } from "../lib/useLiveState";
import { PinGate } from "../remote/PinGate";
import { ChordControls } from "./ChordControls";
import { ChordSheet } from "./ChordSheet";
import { useSongPrefs, useViewPrefs } from "./prefs";
import { SetlistSheet } from "./SetlistSheet";
import { TextSizeButtons } from "./TextSizeButtons";
import { useLiveSong } from "./useLiveSong";
import { WholeSetlistButton } from "./WholeSetlistButton";

const onThisComputer = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);

// Musicians' view (/chords): the song on air as a chord sheet that follows
// the live slide, or the whole setlist to practise from. Reading needs no
// PIN; changing slides from a phone does. Key, capo and text size are set
// per device.
export default function ChordsApp() {
  const { state, patch, status } = useLiveState();
  const song = useLiveSong(state);
  const [prefs, setPrefs] = useSongPrefs(song?.id ?? null);
  const [view, setView] = useViewPrefs();
  const [showSettings, setShowSettings] = useState(false);
  const sheet = useMemo(() => (song ? sheetOf(song, prefs) : []), [song, prefs]);
  // Only trust the slide index once the sheet matches what's on air.
  const aligned = state && sheet.length === state.slides.length;
  const info = song ? keyInfo(song.key, prefs) : null;
  // The computer running the app, or a phone with the PIN, can change
  // slides; other musicians' phones only follow.
  const [canControl, setCanControl] = useState(onThisComputer || controlPinSet());
  const [askPin, setAskPin] = useState<false | "new" | "changed">(false);
  const [failed, setFailed] = useState(false);
  const run = async (call: () => Promise<LiveState>) => {
    try {
      patch(await call());
      setFailed(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setControlPin(null);
        setCanControl(false);
        setAskPin("changed");
      } else setFailed(true);
    }
  };
  const send = (command: LiveCommand) => void run(() => api.liveCommand(command));

  // Whole setlist: the one picked here, else the one on air, else the
  // latest, so a musician can practise before the service starts.
  const whole = view.wholeSetlist;
  const [setlists, setSetlists] = useState<SetlistSummary[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const liveSetlist = state?.setlist_id ?? null;
  useEffect(() => {
    if (whole) api.listSetlists().then(setSetlists).catch(() => undefined);
  }, [whole, liveSetlist]);
  const setlistId = picked ?? liveSetlist ?? setlists[0]?.id ?? null;
  // Setlist edits aren't announced to phones: look again whenever what's on
  // air changes.
  const version = state ? `${state.session} ${state.item_id} ${state.slides.map((s) => s.text).join("\u0000")}` : "";

  if (askPin) {
    return (
      <PinGate
        reason={askPin === "changed" ? "changed" : undefined}
        onPaired={() => {
          setCanControl(true);
          setAskPin(false);
          setShowSettings(false);
        }}
        onCancel={() => setAskPin(false)}
      />
    );
  }

  return (
    <main className="flex h-dvh flex-col bg-cp-bg font-ui text-cp-text">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b-cp bg-cp-chrome px-3 py-2">
        <div className="min-w-0">
          <h1 className="m-0 truncate text-lg font-semibold">{state?.title || t("remote.nothingOnAir")}</h1>
          <p className="m-0 text-sm text-cp-muted">
            {info?.sounding && t("chords.inKey", { key: info.sounding })}
            {info?.shapes && ` · ${t("chords.capoShapes", { capo: prefs.capo, key: info.shapes })}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span role="img" className={`size-2 rounded-full ${status === "open" ? "bg-cp-ok" : "bg-cp-danger"}`} aria-label={t(`connection.${status}`)} />
          <WholeSetlistButton on={whole} onChange={(wholeSetlist) => setView({ wholeSetlist })} />
          <TextSizeButtons scale={view.fontScale} onChange={(fontScale) => setView({ fontScale })} />
          <button type="button" onClick={() => setShowSettings((s) => !s)} aria-expanded={showSettings} className="cp-btn h-10 px-3">
            {t("chords.settings")}
          </button>
        </div>
      </header>

      {showSettings && (
        <div className="flex flex-wrap items-end gap-4 border-b-cp bg-cp-panel px-3 py-3">
          {song && !whole && <ChordControls songKey={song.key} semitones={prefs.semitones} capo={prefs.capo} onChange={setPrefs} />}
          <label className="flex h-11 items-center gap-2">
            <input type="checkbox" checked={view.lyricsOnly} onChange={(e) => setView({ lyricsOnly: e.target.checked })} className="size-5 accent-[var(--cp-live)]" />
            {t("chords.lyricsOnly")}
          </label>
          {whole && setlists.length > 0 && (
            <label className="flex flex-col gap-1">
              <span className="cp-label">{t("chords.pickSetlist")}</span>
              <select
                value={setlistId ?? ""}
                onChange={(e) => setPicked(e.target.value)}
                className="h-11 max-w-full rounded-cp border-cp bg-cp-bg px-2 text-cp-text"
              >
                {setlists.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!canControl && (
            <button type="button" onClick={() => setAskPin("new")} title={t("chords.controlHelp")} className="cp-btn h-11 px-3">
              {t("chords.control")}
            </button>
          )}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-2 pb-3">
        {!state && <p className="p-4 text-cp-muted">{t("connection.connecting")}</p>}
        {whole && state && (
          <SetlistSheet
            setlistId={setlistId}
            version={version}
            state={state}
            fontScale={view.fontScale}
            lyricsOnly={view.lyricsOnly}
            onShow={
              canControl
                ? (setlist_id, item_id, slide) =>
                    void run(() => api.showItem({ setlist_id, item_id, slide_index: slide ?? 0, title: slide === undefined }))
                : undefined
            }
          />
        )}
        {!whole && state && !state.song_id && state.slides.length > 0 && (
          // An announcement: just its words.
          <p className="m-0 p-4 text-xl whitespace-pre-line">{state.slides[state.slide_index]?.text}</p>
        )}
        {!whole && state && state.slides.length === 0 && <p className="p-4 text-cp-muted">{t("display.waiting")}</p>}
        {!whole && song && sheet.length > 0 && (
          <>
            {!hasChords(song) && !view.lyricsOnly && <p className="m-0 px-3 pb-2 text-sm text-cp-muted">{t("chords.noChords")}</p>}
            <ChordSheet
              slides={sheet}
              current={aligned ? state.slide_index : -1}
              fontScale={view.fontScale}
              lyricsOnly={view.lyricsOnly}
              onPick={aligned && canControl ? (index) => send({ type: "go_to", index }) : undefined}
            />
          </>
        )}
      </div>

      {canControl && state && (
        <footer className="flex flex-col gap-1 border-t-cp bg-cp-chrome p-2">
          {failed && (
            <p role="alert" className="m-0 text-sm text-cp-danger">
              {t("remote.failed")}
            </p>
          )}
          <div className="grid grid-cols-4 gap-2">
            <button type="button" disabled={!state.setlist_id} onClick={() => send({ type: "prev_item" })} className="cp-btn h-12 px-1">
              {t("transport.prevSong")}
            </button>
            <button type="button" onClick={() => send({ type: "prev" })} className="cp-btn h-12 px-1 font-semibold">
              {t("transport.prev")}
            </button>
            <button type="button" onClick={() => send({ type: "next" })} className="cp-btn-live h-12 px-1">
              {t("transport.next")}
            </button>
            <button type="button" disabled={!state.setlist_id} onClick={() => send({ type: "next_item" })} className="cp-btn h-12 px-1">
              {t("transport.nextSong")}
            </button>
          </div>
        </footer>
      )}
    </main>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { hasChords, sheetOf } from "../domain/chordSheet";
import { withArrangement } from "../domain/played";
import type { LiveState } from "../generated/LiveState";
import type { Setlist } from "../generated/Setlist";
import type { SetlistItem } from "../generated/SetlistItem";
import type { Song } from "../generated/Song";
import { t } from "../i18n";
import { api } from "../lib/api";
import { ChordControls } from "./ChordControls";
import { ChordSheet } from "./ChordSheet";
import { useSongPrefs, useStripPrefs } from "./prefs";

interface Loaded {
  setlist: Setlist;
  songs: Map<string, Song>;
}

/** A setlist with its full songs, reloaded when `version` changes. */
function useSetlistSongs(id: string | null, version: unknown): { loaded: Loaded | null; failed: boolean } {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    const load = async () => {
      const setlist = await api.getSetlist(id);
      const ids = [...new Set(setlist.items.flatMap((i) => (i.kind === "song" && !i.missing ? [i.song_id] : [])))];
      const songs = await Promise.all(ids.map((songId) => api.getSong(songId).catch(() => null)));
      if (cancelled) return;
      setLoaded({ setlist, songs: new Map(songs.flatMap((s) => (s ? [[s.id, s] as const] : []))) });
      setFailed(false);
    };
    load().catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [id, version]);
  // While reloading, keep showing the same setlist; never another one.
  return { loaded: loaded && loaded.setlist.id === id ? loaded : null, failed };
}

// Every song of a setlist on one page, in order, each in the key and capo
// picked for it on this device. The song on air is highlighted and followed.
export function SetlistSheet({
  setlistId,
  version,
  state,
  fontScale,
  lyricsOnly = false,
  surface = "bg-cp-bg",
  onShow,
}: {
  setlistId: string | null;
  /** Anything that changes when the setlist or its songs may have. */
  version: unknown;
  state: LiveState | null;
  fontScale: number;
  lyricsOnly?: boolean;
  surface?: string;
  /** Put an item on air (where this device may control); no slide: from its start. */
  onShow?: (setlistId: string, itemId: string, slide?: number) => void;
}) {
  const { loaded, failed } = useSetlistSongs(setlistId, version);
  const stripPrefs = useStripPrefs();
  const note = (text: string) => <p className="m-0 p-4 text-cp-muted">{text}</p>;
  if (!setlistId) return note(t("chords.noSetlist"));
  if (!loaded) return note(failed ? t("chords.setlistFailed") : t("connection.connecting"));
  const { setlist, songs } = loaded;
  if (setlist.items.length === 0) return note(t("chords.setlistEmpty"));
  return (
    <div className="flex flex-col gap-8 pt-3 pb-[40vh]">
      {setlist.items.map((item, i) => (
        <SetlistEntry
          key={item.id}
          item={item}
          number={i + 1}
          song={item.kind === "song" ? (songs.get(item.song_id) ?? null) : null}
          live={state?.setlist_id === setlist.id && state.item_id === item.id ? state : null}
          fontScale={fontScale}
          lyricsOnly={lyricsOnly}
          surface={surface}
          stripPrefs={stripPrefs}
          onShow={onShow && ((slide) => onShow(setlist.id, item.id, slide))}
        />
      ))}
    </div>
  );
}

function SetlistEntry({
  item,
  number,
  song,
  live,
  fontScale,
  lyricsOnly,
  surface,
  stripPrefs,
  onShow,
}: {
  item: SetlistItem;
  number: number;
  song: Song | null;
  /** The live state when this item is on air. */
  live: LiveState | null;
  fontScale: number;
  lyricsOnly: boolean;
  surface: string;
  stripPrefs: ReturnType<typeof useStripPrefs>;
  onShow?: (slide?: number) => void;
}) {
  const [prefs, setPrefs] = useSongPrefs(song?.id ?? null);
  const arrangement = item.kind === "song" ? item.arrangement : null;
  // In this setlist's order, so the slides match what goes on air.
  const sheet = useMemo(() => (song ? sheetOf(withArrangement(song, arrangement), prefs) : []), [song, arrangement, prefs]);
  const aligned = live !== null && !live.title_card && live.slides.length === sheet.length;
  const missing = item.kind === "song" && !song;
  // The sheet follows its live slide; with none (a title slide, an
  // announcement), bring the item itself into view.
  const entry = useRef<HTMLElement>(null);
  const followItem = live !== null && !aligned;
  useEffect(() => {
    if (!followItem) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    entry.current?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  }, [followItem]);
  const title = (missing ? t("setlist.missingSong") : item.title) || t("setlist.announcement");
  const heading = (
    <>
      <span className="mr-2 font-mono text-sm text-cp-muted">{number}</span>
      {title}
    </>
  );
  return (
    <article ref={entry} aria-current={live ? "true" : undefined}>
      <header className="flex flex-wrap items-end justify-between gap-3 border-b-cp px-3 pb-2">
        <h2 className={`m-0 text-xl font-semibold ${missing ? "text-cp-muted" : ""}`}>
          {onShow && !missing ? (
            <button
              type="button"
              onClick={() => onShow()}
              title={t("chords.showSong", { title })}
              className="cursor-pointer rounded-cp-sm text-left hover:bg-cp-hover"
            >
              {heading}
            </button>
          ) : (
            heading
          )}
          {live && <span className="ml-2 font-mono text-xs font-bold text-cp-live">{t("slides.live")}</span>}
        </h2>
        {song && !lyricsOnly && <ChordControls songKey={song.key} semitones={prefs.semitones} capo={prefs.capo} onChange={setPrefs} compact />}
      </header>
      {song && (
        <>
          {!hasChords(song) && !lyricsOnly && <p className="m-0 px-3 py-2 text-sm text-cp-muted">{t("chords.noChords")}</p>}
          <ChordSheet
            slides={sheet}
            current={aligned ? live.slide_index : -1}
            fontScale={fontScale}
            lyricsOnly={lyricsOnly}
            surface={surface}
            stripPrefs={stripPrefs}
            tail={false}
            onPick={onShow}
          />
        </>
      )}
    </article>
  );
}

/**
 * FIESTA lab (development only, /fiesta-lab): the real TV and phone screens
 * without a room. This page runs the party (the real engine and dictionaries)
 * with fake players that answer by themselves; the TV and the phone are
 * iframes of this same page (?view=tv / ?view=phone), so each one has its
 * own real viewport (desktop, phone, TV sizes…). They talk over a
 * BroadcastChannel, like the room's broadcast.
 */
import { useEffect, useMemo, useRef, useState } from "react";

import useFiestaStore, { INITIAL_FIESTA, type FiestaRunState } from "../../../store/useFiestaStore";
import useGameStore from "../../../store/useGameStore";
import {
  advanceFiesta,
  chooseGameFiesta,
  controlFiesta,
  changeGameFiesta,
  practiceFiesta,
  stopPracticeFiesta,
  giveCaptainFiesta,
  labRun,
  resetFiesta,
  setFiestaPaused,
  setLabAdvanceSink,
  startFiesta,
} from "../../../modes/fiesta/controller";
import { goToGame } from "../../../modes/fiesta/engine";
import { GAMES } from "../../../modes/fiesta/registry";
import { labDispatch, setLabActionSink, type ActionMessage } from "../../../modes/fiesta/room";
import { shareUnchanged } from "../../../modes/fiesta/share";
import type { FiestaAction, FiestaChoose, FiestaControl, FiestaCount, FiestaGameId, FiestaList, FiestaMod, FiestaPlayer } from "../../../modes/fiesta/types";
import { FIESTA_COUNTS } from "../../../modes/fiesta/types";
import FiestaSign from "../FiestaSign";
import FiestaTv from "../FiestaTv";
import FiestaPhone from "../FiestaPhone";
import PageScene from "../../../atoms/PageScene";
import { botAction } from "./bots";
import { fakePodium } from "./podium";
import "./lab.scss";

// Each lab page has its own channel (two labs open at once don't mix)
const CHANNEL = `fiesta-lab-${new URLSearchParams(window.location.search).get("ch") ?? Math.random().toString(36).slice(2, 8)}`;
const CH_ID = CHANNEL.slice("fiesta-lab-".length);
const ME: FiestaPlayer = { id: 1, name: "TÚ" };
const BOTS: FiestaPlayer[] = [
  { id: 2, name: "ANA" },
  { id: 3, name: "LEO" },
  { id: 4, name: "MAR" },
  { id: 5, name: "RAÚL" },
  // Up to 12 players (some long names, to see them fit)
  { id: 6, name: "ALEJANDRA" },
  { id: 7, name: "BEA" },
  { id: 8, name: "MAXIMILIANO" },
  { id: 9, name: "JO" },
  { id: 10, name: "CONCEPCIÓN" },
  { id: 11, name: "PEPE" },
  { id: 12, name: "SOFI" },
];

type Msg =
  | { t: "state"; run: Omit<FiestaRunState, "deadline">; msLeft: number }
  | { t: "action"; m: ActionMessage }
  | { t: "advance"; what?: "practice" | "stopPractice" | "changeGame" | { captain: number } | { choose: FiestaGameId } | { control: FiestaControl } }
  | { t: "hello" };

const runKeys = (Object.keys(INITIAL_FIESTA) as (keyof FiestaRunState)[]).filter((k) => k !== "deadline");
const snapshot = (): Msg => {
  const s = useFiestaStore.getState();
  const run = Object.fromEntries(runKeys.map((k) => [k, s[k]])) as Omit<FiestaRunState, "deadline">;
  return { t: "state", run, msLeft: s.deadline - Date.now() };
};

// ── The screens (inside the iframes) ──────────────────────────────────────

function LabView({ view }: { view: "tv" | "phone" }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const ch = new BroadcastChannel(CHANNEL);
    const g = useGameStore.getState();
    g.setPlayers("multi");
    g.setRole(view === "tv" ? "host" : "player");
    g.setPlayerId(view === "tv" ? null : ME.id);
    ch.onmessage = (e: MessageEvent<Msg>) => {
      if (e.data.t !== "state") return;
      // (as the phones in a room: what didn't change keeps its objects)
      const now = useFiestaStore.getState();
      const run = Object.fromEntries(
        Object.entries(e.data.run).map(([k, v]) => [k, shareUnchanged(now[k as keyof typeof now], v)]),
      );
      useFiestaStore.getState().patch({ ...run, deadline: Date.now() + e.data.msLeft });
      setReady(true);
    };
    setLabActionSink((m) => ch.postMessage({ t: "action", m } satisfies Msg));
    setLabAdvanceSink((what) => ch.postMessage({ t: "advance", what } satisfies Msg));
    ch.postMessage({ t: "hello" } satisfies Msg);
    return () => {
      setLabActionSink(null);
      setLabAdvanceSink(null);
      ch.close();
    };
  }, [view]);
  if (!ready) return null;
  return (
    <main>
      <PageScene scene="fiesta" />
      <div className="container pos-rel">{view === "tv" ? <FiestaTv /> : <FiestaPhone />}</div>
      {/* (in the app, FiestaScreen puts them over both) */}
      <FiestaSign />
    </main>
  );
}

// ── The control page (runs the party) ─────────────────────────────────────

const SIZES = {
  tv: [
    { key: "1280", w: 1280, h: 720 },
    { key: "1600", w: 1600, h: 900 },
    { key: "1920", w: 1920, h: 1080 },
    { key: "movil-h", w: 844, h: 390 },
  ],
  phone: [
    { key: "vertical", w: 390, h: 844 },
    { key: "pequeño", w: 360, h: 740 },
    { key: "iPhone SE", w: 375, h: 667 },
    { key: "mínimo", w: 320, h: 568 },
    { key: "horizontal", w: 844, h: 390 },
  ],
};

/** An iframe at its real size, scaled down to fit */
function Frame({ src, w, h, maxW, title }: { src: string; w: number; h: number; maxW: number; title: string }) {
  const scale = Math.min(1, maxW / w);
  return (
    <div className="fiesta-lab__frame" style={{ width: w * scale, height: h * scale }}>
      <iframe title={title} src={src} width={w} height={h} style={{ transform: `scale(${scale})` }} />
      <small>
        {title} · {w}×{h} {scale < 1 ? `(al ${Math.round(scale * 100)} %)` : ""}
      </small>
    </div>
  );
}

function LabControl() {
  const phase = useFiestaStore((s) => s.phase);
  const mod = useFiestaStore((s) => s.mod);
  const game = useFiestaStore((s) => s.game);
  const index = useFiestaStore((s) => s.index);
  const plan = useFiestaStore((s) => s.plan);
  const roundNo = useFiestaStore((s) => s.roundNo);
  const rounds = useFiestaStore((s) => s.rounds);
  const hold = useFiestaStore((s) => s.hold);
  const [list, setList] = useState<FiestaList>("mezcla");
  const [count, setCount] = useState<FiestaCount>(10);
  const [choose, setChoose] = useState<FiestaChoose>("reel");
  const [bots, setBots] = useState(3);
  const [accuracy, setAccuracy] = useState(0.6);
  const [botsOn, setBotsOn] = useState(true);
  const [paused, setPaused] = useState(false);
  const [tvSize, setTvSize] = useState("1600");
  const [phoneSize, setPhoneSize] = useState("vertical");
  const [pick, setPick] = useState<FiestaGameId>("existe");
  const [width, setWidth] = useState(() => window.innerWidth);
  const leftRef = useRef(0);
  const players = useMemo(() => [ME, ...BOTS.slice(0, bots)], [bots]);

  const start = () => {
    setPaused(false);
    resetFiesta();
    useFiestaStore.getState().patch({ list, count, choose, maxPlayers: 12 });
    void startFiesta(players);
  };

  // The party, sent to the screens; their actions and «continue» back
  useEffect(() => {
    const g = useGameStore.getState();
    g.setRoomCode("");
    g.setRole("host");
    g.setPlayers("multi");
    const ch = new BroadcastChannel(CHANNEL);
    let timer: ReturnType<typeof setTimeout> | null = null;
    const send = () => {
      timer = null;
      ch.postMessage(snapshot());
    };
    const unsub = useFiestaStore.subscribe(() => {
      if (!timer) timer = setTimeout(send, 60);
    });
    const resend = setInterval(send, 1000);
    ch.onmessage = (e: MessageEvent<Msg>) => {
      const m = e.data;
      if (m.t === "hello") send();
      else if (m.t === "action") labDispatch(m.m.from, m.m.action);
      else if (m.t === "advance") {
        if (m.what === "practice") practiceFiesta();
        else if (m.what === "stopPractice") stopPracticeFiesta();
        else if (m.what === "changeGame") changeGameFiesta();
        else if (typeof m.what === "object" && "choose" in m.what) chooseGameFiesta(m.what.choose);
        else if (typeof m.what === "object" && "control" in m.what) controlFiesta(m.what.control);
        else if (typeof m.what === "object") giveCaptainFiesta(m.what.captain);
        else advanceFiesta();
      }
    };
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    start();
    return () => {
      unsub();
      clearInterval(resend);
      if (timer) clearTimeout(timer);
      ch.close();
      window.removeEventListener("resize", onResize);
      resetFiesta();
    };
    // (once: the buttons restart it)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The fake players answer by themselves
  useEffect(() => {
    if (!botsOn || paused) return;
    const id = setInterval(() => {
      const s = useFiestaStore.getState();
      for (const b of s.players.filter((p) => p.id !== ME.id)) {
        const moves = botAction(s, b.id, accuracy);
        for (const [from, action] of moves) labDispatch(from, action as FiestaAction);
      }
    }, 650);
    return () => clearInterval(id);
  }, [botsOn, paused, accuracy]);

  const togglePause = () => {
    if (!paused) {
      leftRef.current = Math.max(0, useFiestaStore.getState().deadline - Date.now());
      setFiestaPaused(true);
    } else {
      const left = leftRef.current;
      labRun((s, c) => ({ ...s, deadline: c.now + left }));
      setFiestaPaused(false);
    }
    setPaused(!paused);
  };

  /** Straight to a game: the roulette lands on it (its rules again) */
  /** The end screen with a made-up party (no game is played) */
  const [podiumOf, setPodiumOf] = useState<FiestaList>("todos");
  const showPodium = () => {
    const s = useFiestaStore.getState();
    if (!s.players.length) return;
    setFiestaPaused(true);
    // Straight into the store: the party's real end (closing the room) never runs
    useFiestaStore.getState().patch(fakePodium(s, podiumOf));
  };

  /** This game's twist, by hand (none: takes it off) */
  const setMod = (mod: FiestaMod | null) => labRun((s) => ({ ...s, mod }));
  /** Remontada: you last (the bots ahead) and the roulette again: you pick */
  const comeback = () =>
    labRun((s, c) => {
      const scores = Object.fromEntries(s.players.map((p, i) => [p.id, p.id === ME.id ? 0 : 300 + i * 100]));
      return goToGame({ ...s, scores, index: Math.max(1, s.index) }, Math.max(1, s.index), c);
    });

  const jump = (id: FiestaGameId) => {
    labRun((s, c) => {
      const plan = [...s.plan];
      plan[s.index] = id;
      return goToGame({ ...s, plan, seen: s.seen.filter((g) => g !== id) }, s.index, c);
    });
  };

  const tv = SIZES.tv.find((x) => x.key === tvSize)!;
  const phone = SIZES.phone.find((x) => x.key === phoneSize)!;
  const area = Math.max(320, width - 64);
  const phoneW = Math.min(phone.w, 420);
  const tvMax = Math.max(320, area - phoneW - 48);

  return (
    <div className="fiesta-lab">
      <header className="fiesta-lab__bar">
        <strong>FIESTA LAB</strong>
        <span>
          {phase} · juego {index + 1}/{plan.length} {game ? `· ${game}` : ""} {rounds > 1 ? `· ronda ${roundNo}/${rounds}` : ""}
          {hold ? " · esperando «continuar»" : ""}
        </span>
        <label>
          Lista
          <select value={list} onChange={(e) => setList(e.target.value as FiestaList)}>
            <option value="mezcla">mezcla</option>
            <option value="juntos">juntos</option>
            <option value="todos">todos</option>
          </select>
        </label>
        <label>
          Juegos
          <select value={count} onChange={(e) => setCount(Number(e.target.value) as FiestaCount)}>
            {FIESTA_COUNTS.map((n) => (
              <option key={n} value={n}>
                {n || "todos"}
              </option>
            ))}
          </select>
        </label>
        <label>
          Se eligen
          <select value={choose} onChange={(e) => setChoose(e.target.value as FiestaChoose)}>
            <option value="reel">con la ruleta</option>
            <option value="hand">a mano</option>
          </select>
        </label>
        <label>
          Bots
          <select value={bots} onChange={(e) => setBots(Number(e.target.value))}>
            {BOTS.map((_, i) => i + 1).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <button type="button" onClick={start}>
          Reiniciar fiesta
        </button>
        <span className="fiesta-lab__sep" />
        <label>
          Podio
          <select value={podiumOf} onChange={(e) => setPodiumOf(e.target.value as FiestaList)}>
            <option value="todos">todos contra todos</option>
            <option value="juntos">juntos</option>
            <option value="mezcla">mezcla</option>
          </select>
        </label>
        <button type="button" onClick={showPodium}>
          Ver podio
        </button>
        <span className="fiesta-lab__sep" />
        <label>
          Ir a
          <select value={pick} onChange={(e) => setPick(e.target.value as FiestaGameId)}>
            {(Object.keys(GAMES) as FiestaGameId[]).map((id) => (
              <option key={id} value={id}>
                {id} ({GAMES[id].kind === "short" ? "corto" : "largo"})
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => jump(pick)}>
          Ir
        </button>
        <button type="button" onClick={() => advanceFiesta()} disabled={!hold}>
          Continuar
        </button>
        <label>
          Giro
          <select
            value={mod ?? ""}
            onChange={(e) => setMod((e.target.value || null) as FiestaMod | null)}
          >
            <option value="">ninguno</option>
            {(["doble", "expres", "rayo", "fuego", "remontada"] as FiestaMod[]).map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={comeback}>
          Remontada (eliges tú)
        </button>
        <button type="button" onClick={() => labRun((s, c) => ({ ...s, deadline: c.now }))} disabled={hold}>
          Acabar fase ya
        </button>
        <button type="button" onClick={togglePause}>
          {paused ? "Reanudar reloj" : "Pausar reloj"}
        </button>
        <span className="fiesta-lab__sep" />
        <label>
          <input type="checkbox" checked={botsOn} onChange={(e) => setBotsOn(e.target.checked)} /> Bots juegan
        </label>
        <label>
          Aciertan
          <select value={accuracy} onChange={(e) => setAccuracy(Number(e.target.value))}>
            <option value={0}>nunca</option>
            <option value={0.3}>30 %</option>
            <option value={0.6}>60 %</option>
            <option value={0.95}>casi siempre</option>
          </select>
        </label>
        <span className="fiesta-lab__sep" />
        <label>
          Tele
          <select value={tvSize} onChange={(e) => setTvSize(e.target.value)}>
            {SIZES.tv.map((x) => (
              <option key={x.key} value={x.key}>
                {x.key} ({x.w}×{x.h})
              </option>
            ))}
          </select>
        </label>
        <label>
          Móvil
          <select value={phoneSize} onChange={(e) => setPhoneSize(e.target.value)}>
            {SIZES.phone.map((x) => (
              <option key={x.key} value={x.key}>
                {x.key} ({x.w}×{x.h})
              </option>
            ))}
          </select>
        </label>
        <a href={`/fiesta-lab?view=tv&ch=${CH_ID}`} target="_blank" rel="noreferrer">
          Tele a pantalla completa ↗
        </a>
        <a href={`/fiesta-lab?view=phone&ch=${CH_ID}`} target="_blank" rel="noreferrer">
          Móvil en pestaña ↗
        </a>
      </header>
      <div className="fiesta-lab__screens">
        <Frame key={tvSize} src={`/fiesta-lab?view=tv&ch=${CH_ID}`} w={tv.w} h={tv.h} maxW={tvMax} title="TELE" />
        <Frame key={phoneSize} src={`/fiesta-lab?view=phone&ch=${CH_ID}`} w={phone.w} h={phone.h} maxW={phoneW} title="MÓVIL (TÚ)" />
      </div>
    </div>
  );
}

export default function FiestaLab() {
  const view = new URLSearchParams(window.location.search).get("view");
  if (view === "tv" || view === "phone") return <LabView view={view} />;
  return <LabControl />;
}

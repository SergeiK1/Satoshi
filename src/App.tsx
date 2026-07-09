import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { LogicalSize } from "@tauri-apps/api/dpi";
import {
  CharacterPreview,
  GardenFrame,
  MiningScene,
  OrePreview,
  PickaxePreview,
  SceneState,
} from "./Character";
import {
  CHARACTERS,
  ORES,
  PICKAXES,
  THEMES,
  ThemeId,
  findCharacter,
  findOre,
  findPickaxe,
  oreForTheme,
  pickaxeForTheme,
} from "./characters";
import "./App.css";

interface Settings {
  address: string;
  character: string;
  ore: string;
  pickaxe: string;
  theme: string;
  throttle: number;
  rpc_url: string;
  rpc_user: string;
  rpc_pass: string;
}

type Screen = "loading" | "wallet" | "picker" | "pendant";

const FULL_SIZE = { w: 252, h: 452 };
// Sized to hug the mining scene: 21 * 5 wide, 13.5 * 5 tall, plus padding + border.
const COMPACT_SIZE = { w: 126, h: 88 };
const COMBO_WINDOW_MS = 1600;

function formatRate(rate: number): string {
  if (rate >= 1e6) return `${(rate / 1e6).toFixed(2)} MH/s`;
  if (rate >= 1e3) return `${(rate / 1e3).toFixed(1)} KH/s`;
  return `${rate.toFixed(0)} H/s`;
}

function formatBig(n: number): string {
  if (!isFinite(n) || n <= 0) return "—";
  const units = ["", "K", "M", "B", "T", "Q"];
  let i = 0;
  while (n >= 1000 && i < units.length - 1) {
    n /= 1000;
    i++;
  }
  if (i === units.length - 1 && n >= 1000) {
    const exp = Math.floor(Math.log10(n)) + 15;
    return `${(n / 10 ** (exp - 15)).toFixed(1)}e${exp}`;
  }
  return `${n >= 100 ? n.toFixed(0) : n.toFixed(1)}${units[i]}`;
}

function formatUptime(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export default function App() {
  const [screen, setScreen] = useState<Screen>("loading");
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    invoke<Settings>("get_settings").then((s) => {
      setSettings(s);
      if (!s.address) setScreen("wallet");
      else if (!s.character) setScreen("picker");
      else setScreen("pendant");
    });
  }, []);

  if (screen === "loading" || !settings) return <div className="shell" />;

  const theme = (settings.theme || "neo") as ThemeId;

  const save = async (next: Settings) => {
    await invoke("save_settings", { settings: next });
    setSettings(next);
  };

  return (
    <div className="shell" data-theme={theme}>
      <div className="scanlines" />
      <div className={`accent-line ${screen === "pendant" ? "accent-on" : ""}`} />
      {theme === "garden" && <GardenFrame />}
      {theme === "wood" && <div className="wood-frame" />}
      {screen === "wallet" && (
        <WalletSetup
          initial={settings.address}
          onDone={async (address) => {
            const next = { ...settings, address };
            await save(next);
            setScreen(next.character ? "pendant" : "picker");
          }}
        />
      )}
      {screen === "picker" && (
        <GearPicker
          settings={settings}
          onDone={async (character, ore, pickaxe) => {
            await save({ ...settings, character, ore, pickaxe });
            setScreen("pendant");
          }}
        />
      )}
      {screen === "pendant" && (
        <Pendant
          settings={settings}
          onChangeGear={() => setScreen("picker")}
          onChangeWallet={() => setScreen("wallet")}
          onChangeTheme={async () => {
            const idx = THEMES.findIndex((t) => t.id === theme);
            const next = THEMES[(idx + 1) % THEMES.length].id;
            await save({ ...settings, theme: next });
          }}
        />
      )}
    </div>
  );
}

function WalletSetup({
  initial,
  onDone,
}: {
  initial: string;
  onDone: (address: string) => void;
}) {
  const [address, setAddress] = useState(initial);
  const [error, setError] = useState("");

  const submit = async () => {
    try {
      await invoke("validate_address", { address: address.trim() });
      onDone(address.trim());
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <div className="screen" data-tauri-drag-region>
      <div className="brand">SATOSHI PENDANT</div>
      <div className="brand-sub">bitcoin solo miner</div>
      <p className="hint">
        Paste your Bitcoin payout address. If your pet ever finds a block, the
        full reward goes straight there. Keys never leave your wallet.
      </p>
      <input
        value={address}
        onChange={(e) => {
          setAddress(e.target.value);
          setError("");
        }}
        onKeyDown={(e) => e.key === "Enter" && submit()}
        placeholder="bc1q... / 1... / 3..."
        spellCheck={false}
        autoFocus
      />
      {error && <p className="error">{error}</p>}
      <button className="primary" onClick={submit} disabled={!address.trim()}>
        CONTINUE
      </button>
    </div>
  );
}

type GearTab = "miner" | "ore" | "pickaxe";

/** Mix-and-match picker: character, ore and pickaxe are chosen independently. */
function GearPicker({
  settings,
  onDone,
}: {
  settings: Settings;
  onDone: (character: string, ore: string, pickaxe: string) => void;
}) {
  const [tab, setTab] = useState<GearTab>("miner");
  const [character, setCharacter] = useState(settings.character || CHARACTERS[0].id);
  const [ore, setOre] = useState(settings.ore);
  const [pickaxe, setPickaxe] = useState(settings.pickaxe);
  // Until the user explicitly picks an ore/pickaxe, follow the character's
  // theme so each miner comes with its matching set by default.
  const [oreTouched, setOreTouched] = useState(Boolean(settings.ore));
  const [pickTouched, setPickTouched] = useState(Boolean(settings.pickaxe));

  const pickCharacter = (id: string) => {
    setCharacter(id);
    const t = findCharacter(id).theme;
    if (!oreTouched) setOre(oreForTheme(t).id);
    if (!pickTouched) setPickaxe(pickaxeForTheme(t).id);
  };

  const effOre = ore || oreForTheme(findCharacter(character).theme).id;
  const effPick = pickaxe || pickaxeForTheme(findCharacter(character).theme).id;

  return (
    <div className="screen" data-tauri-drag-region>
      <div className="brand">GEAR UP</div>
      <div className="tab-row">
        {(["miner", "ore", "pickaxe"] as GearTab[]).map((t) => (
          <button
            key={t}
            className={`tab ${tab === t ? "tab-active" : ""}`}
            onClick={() => setTab(t)}
          >
            {t.toUpperCase()}
          </button>
        ))}
      </div>

      {tab === "miner" && (
        <div className="picker-grid">
          {CHARACTERS.map((c) => (
            <button
              key={c.id}
              className={`pick ${character === c.id ? "pick-active" : ""}`}
              style={character === c.id ? { borderColor: c.accent, color: c.accent } : {}}
              onClick={() => pickCharacter(c.id)}
            >
              <CharacterPreview def={c} />
              <span>{c.name}</span>
            </button>
          ))}
        </div>
      )}

      {tab === "ore" && (
        <div className="picker-grid">
          {ORES.map((o) => (
            <button
              key={o.id}
              className={`pick ${effOre === o.id ? "pick-active" : ""}`}
              style={effOre === o.id ? { borderColor: o.accent, color: o.accent } : {}}
              onClick={() => {
                setOre(o.id);
                setOreTouched(true);
              }}
            >
              <OrePreview ore={o} />
              <span>{o.name}</span>
            </button>
          ))}
        </div>
      )}

      {tab === "pickaxe" && (
        <div className="picker-grid">
          {PICKAXES.map((p) => (
            <button
              key={p.id}
              className={`pick ${effPick === p.id ? "pick-active" : ""}`}
              onClick={() => {
                setPickaxe(p.id);
                setPickTouched(true);
              }}
            >
              <PickaxePreview pick={p} />
              <span>{p.name}</span>
            </button>
          ))}
        </div>
      )}

      <button className="primary" onClick={() => onDone(character, effOre, effPick)}>
        START MINING
      </button>
    </div>
  );
}

const HELP_TEXT = `Your pet performs real Bitcoin mining. It repeatedly hashes candidate blocks against the live network, and if one ever beats the difficulty target, that block pays the full reward directly to the address you entered.

There is no pool, no account, and no middleman. The payout is written into the block itself, so nothing needs to be claimed or signed afterward — the coins are simply yours.

The ore on screen is just for fun — it wears down as your pet swings and a fresh one rolls in. Click your pet to land bonus strikes and chain combos.

The odds of finding a block on a laptop are astronomically low. Think of it as a lottery ticket that never expires.`;

function Pendant({
  settings,
  onChangeGear,
  onChangeWallet,
  onChangeTheme,
}: {
  settings: Settings;
  onChangeGear: () => void;
  onChangeWallet: () => void;
  onChangeTheme: () => void;
}) {
  const def = useMemo(() => findCharacter(settings.character), [settings.character]);
  const oreDef = useMemo(
    () => (settings.ore ? findOre(settings.ore) : oreForTheme(def.theme)),
    [settings.ore, def.theme]
  );
  const pickDef = useMemo(
    () => (settings.pickaxe ? findPickaxe(settings.pickaxe) : pickaxeForTheme(def.theme)),
    [settings.pickaxe, def.theme]
  );
  const themeName =
    THEMES.find((t) => t.id === (settings.theme || "neo"))?.name ?? "NEO FUTURE";

  const [mining, setMining] = useState(true);
  const [rate, setRate] = useState(0);
  const [height, setHeight] = useState(0);
  const [totalHashes, setTotalHashes] = useState(0);
  const [feed, setFeed] = useState<string[]>([]);
  const [status, setStatus] = useState("connecting...");
  const [statusState, setStatusState] = useState("connecting");
  const [throttle, setThrottle] = useState(settings.throttle);
  const [uptime, setUptime] = useState(0);
  const [win, setWin] = useState<{ hash: string; outcome: string } | null>(null);
  const [showMenu, setShowMenu] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [compact, setCompact] = useState(false);
  const [strikes, setStrikes] = useState(0);
  const [combo, setCombo] = useState(0);
  const [oresCracked, setOresCracked] = useState(0);
  const [shakeOn, setShakeOn] = useState(false);
  const shakeTimer = useRef(0);
  const lastStrike = useRef(0);

  useEffect(() => {
    invoke("start_mining").catch((e) => setStatus(String(e)));
    const unsubs = [
      listen<{
        hashrate: number;
        height: number;
        total_hashes: number;
        sample_hash: string;
        difficulty: number;
      }>("hashrate", (e) => {
        setRate(e.payload.hashrate);
        setHeight(e.payload.height);
        setTotalHashes(e.payload.total_hashes);
        setFeed((f) => [...f.slice(-8), e.payload.sample_hash]);
      }),
      listen<{ state: string; message: string }>("miner-status", (e) => {
        setStatus(e.payload.message);
        setStatusState(e.payload.state);
      }),
      listen<{ hash: string; outcome: string }>("block-found", (e) =>
        setWin(e.payload)
      ),
    ];
    return () => {
      unsubs.forEach((p) => p.then((u) => u()));
    };
  }, []);

  useEffect(() => {
    if (!mining) return;
    const id = setInterval(() => setUptime((u) => u + 1), 1000);
    return () => clearInterval(id);
  }, [mining]);

  const togglePause = async () => {
    if (mining) {
      await invoke("stop_mining");
      setRate(0);
    } else {
      await invoke("start_mining");
    }
    setMining(!mining);
  };

  const setCompactMode = async (on: boolean) => {
    const size = on ? COMPACT_SIZE : FULL_SIZE;
    await getCurrentWindow().setSize(new LogicalSize(size.w, size.h));
    setCompact(on);
    setShowMenu(false);
  };

  /** Click interaction: land a bonus strike on the ore, chain combos. */
  const strike = () => {
    if (win || !mining) return;
    const now = Date.now();
    setCombo((c) => (now - lastStrike.current < COMBO_WINDOW_MS ? c + 1 : 1));
    lastStrike.current = now;
    setStrikes((s) => s + 1);
    setShakeOn(true);
    window.clearTimeout(shakeTimer.current);
    shakeTimer.current = window.setTimeout(() => setShakeOn(false), 260);
  };

  const onOreBreak = () => setOresCracked((n) => n + 1);

  const state: SceneState = win ? "celebrating" : mining ? "mining" : "sleeping";

  const scene = (size: number) => (
    <MiningScene
      def={def}
      ore={oreDef}
      pick={pickDef}
      state={state}
      size={size}
      strikes={strikes}
      combo={combo}
      onOreBreak={onOreBreak}
    />
  );

  if (compact) {
    return (
      <div className="pendant compact" data-tauri-drag-region>
        <div className="compact-controls">
          <button className="icon-btn" title="Expand" onClick={() => setCompactMode(false)}>
            ⛶
          </button>
          <button className="icon-btn" onClick={() => getCurrentWindow().hide()}>_</button>
        </div>
        <div className={`stage mini ${shakeOn ? "stage-shake" : ""}`} onClick={strike}>
          <div
            className="glow"
            style={{ background: `radial-gradient(circle, ${def.accent}22 0%, transparent 70%)` }}
          />
          {scene(5)}
        </div>
      </div>
    );
  }

  return (
    <div className="pendant" data-tauri-drag-region>
      <div className="topbar" data-tauri-drag-region>
        <div className="statusled">
          <span className={`dot ${mining ? "dot-on" : "dot-off"}`} />
          <span className={mining ? "label-on" : "label-off"}>
            {mining ? "MINING" : "PAUSED"}
          </span>
        </div>
        <div className="topbtns">
          <button className="icon-btn" onClick={() => setShowHelp(true)}>?</button>
          <button className="icon-btn" onClick={() => setShowMenu(!showMenu)}>*</button>
          <button className="icon-btn" title="Condense" onClick={() => setCompactMode(true)}>
            ▣
          </button>
          <button className="icon-btn" onClick={() => getCurrentWindow().hide()}>_</button>
        </div>
      </div>

      {showMenu && (
        <div className="overlay-panel">
          <button className="menu-btn" onClick={onChangeGear}>CHANGE GEAR</button>
          <button className="menu-btn" onClick={onChangeWallet}>CHANGE WALLET</button>
          <button className="menu-btn" onClick={onChangeTheme}>
            THEME: {themeName}
          </button>
          <button className="menu-btn" onClick={() => setShowMenu(false)}>CLOSE</button>
        </div>
      )}

      {showHelp && (
        <div className="overlay-panel help">
          <div className="help-title">HOW IT WORKS</div>
          <p className="help-text">{HELP_TEXT}</p>
          <button className="menu-btn" onClick={() => setShowHelp(false)}>CLOSE</button>
        </div>
      )}

      <div className={`stage ${shakeOn ? "stage-shake" : ""}`} onClick={strike}>
        <div
          className="glow"
          style={{ background: `radial-gradient(circle, ${def.accent}22 0%, transparent 70%)` }}
        />
        {scene(7)}
      </div>

      {win ? (
        <div className="winbox">
          <strong>BLOCK FOUND</strong>
          <p>{win.outcome}</p>
        </div>
      ) : (
        <>
          <div className="stats-grid">
            <Stat label="BLOCK" value={height > 0 ? `#${height.toLocaleString()}` : "..."} />
            <Stat label="SPEED" value={mining ? formatRate(rate) : "standby"} accent />
            <Stat label="HASHES" value={formatBig(totalHashes)} />
            <Stat label="UPTIME" value={formatUptime(uptime)} />
          </div>

          <div className="cpu-row">
            <span className="cpu-label">CPU {throttle}%</span>
            <input
              type="range"
              min={5}
              max={50}
              value={throttle}
              onChange={async (e) => {
                const v = Number(e.target.value);
                setThrottle(v);
                await invoke("set_throttle", { percent: v });
              }}
            />
          </div>

          {["degraded", "backoff", "error", "offline"].includes(statusState) && (
            <div className={`statusband statusband-${statusState}`}>{status}</div>
          )}

          <div className="feed">
            <div className="feed-label">HASH FEED</div>
            {feed.length === 0 && <div className="feed-line">{status}</div>}
            {feed.map((h, i) => (
              <div key={i} className={`feed-line ${i === feed.length - 1 ? "feed-new" : ""}`}>
                {h.slice(0, 42)}
              </div>
            ))}
          </div>
        </>
      )}

      <div className="footer">
        <button
          className={`power ${mining ? "power-on" : ""}`}
          onClick={togglePause}
          title={mining ? "Pause" : "Resume"}
        >
          {mining ? "II" : ">"}
        </button>
        <span className="tagline">
          {oresCracked > 0
            ? `ores cracked: ${oresCracked}`
            : "every hash is a lottery ticket"}
        </span>
      </div>
    </div>
  );
}

function Stat({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className={`stat-value ${accent ? "stat-amber" : ""}`}>{value}</div>
    </div>
  );
}

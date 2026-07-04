import { CSSProperties, useEffect, useRef, useState } from "react";
import {
  CharacterDef,
  Face,
  OreDef,
  PickaxeDef,
  ROSE,
  ROSE_PALETTE,
  SPARK,
  sparkPalette,
} from "./characters";

export type SceneState = "mining" | "sleeping" | "celebrating" | "reacting";

const HITS_PER_STAGE = 3;
const SWING_MS = 900; // must match the CSS swing animation duration
const IMPACT_FRACTION = 0.57; // point in the swing where the pick meets the ore
const STRIKE_MS = 320; // must match the pick-strike animation duration
const SHATTER_MS = 500;

export function PixelGrid({
  grid,
  palette,
  size,
  glow = true,
}: {
  grid: string[];
  palette: Record<string, string>;
  size: number;
  glow?: boolean;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", imageRendering: "pixelated" }}>
      {grid.map((row, y) => (
        <div key={y} style={{ display: "flex" }}>
          {row.split("").map((ch, x) => {
            const color = palette[ch];
            return (
              <div
                key={x}
                style={{
                  width: size,
                  height: size,
                  background: color ?? "transparent",
                  boxShadow: glow && color ? `0 0 ${size}px ${color}44` : "none",
                }}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

/**
 * The full mining scene: character, pickaxe swing, wearing ore, impact spark.
 * The ore chips through its wear stages as swings land; when it's spent it
 * shatters and a fresh one rolls in. Clicks from the parent arrive as an
 * incrementing `strikes` counter and land bonus hits.
 */
export function MiningScene({
  def,
  ore,
  pick,
  state,
  size = 7,
  strikes = 0,
  combo = 0,
  onOreBreak,
}: {
  def: CharacterDef;
  ore: OreDef;
  pick: PickaxeDef;
  state: SceneState;
  size?: number;
  strikes?: number;
  combo?: number;
  onOreBreak?: () => void;
}) {
  const [blink, setBlink] = useState(false);
  const [hits, setHits] = useState(0);
  const [shattering, setShattering] = useState(false);
  const [strikeFx, setStrikeFx] = useState(0);
  // Remount key for the pick + spark after a power strike, so the looping
  // swing restarts from zero and both stay in phase.
  const [swingEpoch, setSwingEpoch] = useState(0);
  const shatterRef = useRef(false);
  const strikeFxRef = useRef(false);
  const hitTimer = useRef(0);
  const breakCb = useRef(onOreBreak);
  breakCb.current = onOreBreak;

  const totalHits = ore.stages.length * HITS_PER_STAGE;

  const applyHit = () => {
    if (shatterRef.current) return;
    setHits((h) => {
      const n = h + 1;
      if (n >= totalHits) {
        shatterRef.current = true;
        setShattering(true);
        window.setTimeout(() => {
          shatterRef.current = false;
          setShattering(false);
          setHits(0);
        }, SHATTER_MS);
        breakCb.current?.();
        return totalHits - 1; // hold the last sliver while it shatters
      }
      return n;
    });
  };

  // Hits are driven by the swing animation itself: each loop (start or
  // iteration) schedules a chip at the exact impact point of that cycle, so
  // the ore always breaks on the rightward downswing and can never drift.
  const scheduleImpact = (e: { animationName: string }) => {
    if (e.animationName !== "swing") return;
    if (strikeFxRef.current) return; // one-shot power strike: hit already landed
    window.clearTimeout(hitTimer.current);
    hitTimer.current = window.setTimeout(applyHit, SWING_MS * IMPACT_FRACTION);
  };

  useEffect(() => {
    if (state !== "mining") window.clearTimeout(hitTimer.current);
    return () => window.clearTimeout(hitTimer.current);
  }, [state]);

  // Fresh ore when the skin changes.
  useEffect(() => {
    setHits(0);
  }, [ore.id]);

  // Player clicks: bonus strike + flash.
  const firstStrike = useRef(true);
  useEffect(() => {
    if (firstStrike.current) {
      firstStrike.current = false;
      return;
    }
    applyHit();
    window.clearTimeout(hitTimer.current); // this cycle's chip is spent on the strike
    strikeFxRef.current = true;
    setStrikeFx((n) => n + 1);
    const id = window.setTimeout(() => {
      strikeFxRef.current = false;
      setStrikeFx(0);
      setSwingEpoch((n) => n + 1); // restart the loop swing + spark in phase
    }, STRIKE_MS);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strikes]);

  // Occasional blink while mining.
  useEffect(() => {
    if (state !== "mining") return;
    const id = setInterval(() => {
      setBlink(true);
      setTimeout(() => setBlink(false), 160);
    }, 2800 + Math.random() * 1500);
    return () => clearInterval(id);
  }, [state]);

  const face: Face =
    state === "sleeping" ? "closed"
    : state === "celebrating" || state === "reacting" || strikeFx > 0 ? "happy"
    : blink ? "closed"
    : "open";

  const bodyW = 12 * size;
  const showPick = state === "mining" || state === "celebrating";
  const stage = Math.min(Math.floor(hits / HITS_PER_STAGE), ore.stages.length - 1);
  const sparks = sparkPalette(ore.accent);

  return (
    <div
      className={`scene scene-${state}`}
      style={{ position: "relative", width: bodyW + 9 * size, height: 13.5 * size }}
    >
      <div
        className={
          strikeFx > 0 ? "body-strike"
          : state === "mining" ? "body-mining"
          : state === "celebrating" ? "body-party"
          : state === "reacting" ? "body-react"
          : "body-sleep"
        }
      >
        <PixelGrid grid={def.body(face)} palette={def.palette} size={size} />
      </div>

      {showPick && (
        <div
          key={`swing-${swingEpoch}`}
          onAnimationStart={scheduleImpact}
          onAnimationIteration={scheduleImpact}
          className={
            strikeFx > 0 ? "pick-strike"
            : state === "celebrating" ? "pick-party"
            : "pick-swing"
          }
          style={{
            position: "absolute",
            left: bodyW - 2 * size,
            top: 2.5 * size,
            transformOrigin: `${4 * size}px ${8 * size}px`,
          }}
        >
          <PixelGrid grid={pick.grid} palette={pick.palette} size={size * 0.8} />
        </div>
      )}

      {state === "mining" && (
        <>
          <div
            key={shattering ? "shatter" : `stage-${stage}-${hits}`}
            className={shattering ? "ore-shatter" : "ore-hit"}
            style={{ position: "absolute", right: 0, bottom: 0 }}
          >
            <PixelGrid grid={ore.stages[stage]} palette={ore.palette} size={size * 0.7} glow={false} />
          </div>
          {shattering ? (
            <div className="ore-burst" style={{ position: "absolute", right: 2 * size, bottom: 1.5 * size }}>
              <PixelGrid grid={SPARK} palette={sparks} size={size * 0.9} />
            </div>
          ) : (
            <div
              key={`spark-${swingEpoch}`}
              className="spark"
              style={{ position: "absolute", right: 1.2 * size, bottom: 4 * size }}
            >
              <PixelGrid grid={SPARK} palette={sparks} size={size * 0.5} />
            </div>
          )}
          {strikeFx > 0 && (
            <div
              key={strikeFx}
              className="strike-spark"
              style={{ position: "absolute", right: 1.5 * size, bottom: 3.5 * size }}
            >
              <PixelGrid grid={SPARK} palette={sparks} size={size * 0.7} />
            </div>
          )}
          {strikeFx > 0 && combo > 1 && (
            <div key={`combo-${strikes}`} className="combo-pop" style={{ color: ore.accent }}>
              x{combo}
            </div>
          )}
        </>
      )}

      {state === "sleeping" && <div className="zzz-text">z z z</div>}
      {state === "reacting" && <div className="heart" style={{ color: def.accent }}>+</div>}
    </div>
  );
}

/** Small static preview used in the character picker. */
export function CharacterPreview({ def, size = 4 }: { def: CharacterDef; size?: number }) {
  return <PixelGrid grid={def.body("open")} palette={def.palette} size={size} />;
}

export function OrePreview({ ore, size = 5 }: { ore: OreDef; size?: number }) {
  return <PixelGrid grid={ore.stages[0]} palette={ore.palette} size={size} glow={false} />;
}

export function PickaxePreview({ pick, size = 5 }: { pick: PickaxeDef; size?: number }) {
  return <PixelGrid grid={pick.grid} palette={pick.palette} size={size} />;
}

/** Pixel roses around the perimeter — rendered only for the garden theme. */
export function GardenFrame() {
  const spots: Array<CSSProperties> = [
    { top: 4, left: 6 },
    { top: 4, right: 6 },
    { bottom: 6, left: 6 },
    { bottom: 6, right: 6 },
    { top: "48%", left: 2 },
    { top: "48%", right: 2 },
    { top: 4, left: "46%" },
    { bottom: 6, left: "46%" },
  ];
  return (
    <div className="garden-frame">
      <div className="garden-vine" />
      {spots.map((pos, i) => (
        <div key={i} style={{ position: "absolute", ...pos }}>
          <PixelGrid grid={ROSE} palette={ROSE_PALETTE} size={3} glow={false} />
        </div>
      ))}
    </div>
  );
}

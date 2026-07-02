import { useEffect, useState } from "react";
import {
  CharacterDef,
  Face,
  ORE,
  ORE_PALETTE,
  PICKAXE,
  PICKAXE_PALETTE,
  SPARK,
  SPARK_PALETTE,
} from "./characters";

export type SceneState = "mining" | "sleeping" | "celebrating" | "reacting";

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

/** The full mining scene: character, pickaxe swing, ore, impact spark. */
export function MiningScene({
  def,
  state,
  size = 7,
}: {
  def: CharacterDef;
  state: SceneState;
  size?: number;
}) {
  const [blink, setBlink] = useState(false);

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
    : state === "celebrating" || state === "reacting" ? "happy"
    : blink ? "closed"
    : "open";

  const bodyW = 12 * size;
  const showPick = state === "mining" || state === "celebrating";

  return (
    <div
      className={`scene scene-${state}`}
      style={{ position: "relative", width: bodyW + 9 * size, height: 13.5 * size }}
    >
      <div className={state === "mining" ? "body-mining" : state === "celebrating" ? "body-party" : state === "reacting" ? "body-react" : "body-sleep"}>
        <PixelGrid grid={def.body(face)} palette={def.palette} size={size} />
      </div>

      {showPick && (
        <div
          className={state === "celebrating" ? "pick-party" : "pick-swing"}
          style={{
            position: "absolute",
            left: bodyW - 2 * size,
            top: 1.5 * size,
            transformOrigin: `${4 * size}px ${8 * size}px`,
          }}
        >
          <PixelGrid grid={PICKAXE} palette={PICKAXE_PALETTE} size={size * 0.8} />
        </div>
      )}

      {state === "mining" && (
        <>
          <div style={{ position: "absolute", right: 0, bottom: 0 }}>
            <PixelGrid grid={ORE} palette={ORE_PALETTE} size={size * 0.7} glow={false} />
          </div>
          <div
            className="spark"
            style={{ position: "absolute", right: 3.5 * size, bottom: 3 * size }}
          >
            <PixelGrid grid={SPARK} palette={SPARK_PALETTE} size={size * 0.5} />
          </div>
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

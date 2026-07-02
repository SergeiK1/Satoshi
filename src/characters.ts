// Pixel-art sprites as 12x12 character grids. Each letter maps to a palette
// color, "." is transparent. Face rows are injected so every character gets
// eyes-open / blink / happy variants. The pickaxe, ore and spark are shared
// scene sprites composed around whichever body is selected.

export type Face = "open" | "closed" | "happy";

export interface CharacterDef {
  id: string;
  name: string;
  palette: Record<string, string>;
  /** Accent used for glows behind this character. */
  accent: string;
  body: (face: Face) => string[];
}

// tomastyle palette
export const C = {
  void: "#0A0A0F",
  panel: "#0F0F1A",
  grid: "#1A1A2E",
  cyan: "#00F5D4",
  magenta: "#FF2D78",
  amber: "#FFB700",
  green: "#39FF14",
  dim: "#2A2A4A",
  text: "#C8C8E8",
  muted: "#4A4A6A",
};

const robot = (face: Face): string[] => {
  const eyes = { open: "SBBSSBBS", closed: "SXXSSXXS", happy: "SBBSSBBS" }[face];
  const mouth = { open: "SSXXXXSS", closed: "SSXXXXSS", happy: "SXBBBBXS" }[face];
  return [
    "..GGGGGGGG..",
    ".GSSSSSSSSG.",
    ".G" + eyes + "G.",
    ".GSSSSSSSSG.",
    ".G" + mouth + "G.",
    "..GGGGGGGG..",
    "....G..G....",
    ".GGGGGGGGGG.",
    ".GSSGSSGSSG.",
    ".GGGGGGGGGG.",
    "..GG....GG..",
    "............",
  ];
};

const cat = (face: Face): string[] => {
  const eyes = { open: "YXXYYXXY", closed: "YYYYYYYY", happy: "YXXYYXXY" }[face];
  const mouth = { open: "YYXPPXYY", closed: "YYXPPXYY", happy: "YXPPPPXY" }[face];
  return [
    ".Y........Y.",
    ".YY......YY.",
    ".YYYYYYYYYY.",
    ".Y" + eyes + "Y.",
    ".YYYYWYYYYY.",
    ".Y" + mouth + "Y.",
    ".YYYYYYYYYY.",
    "..YYYYYYYY..",
    ".YYYYYYYYYY.",
    ".YYYYYYYYYY.",
    "..YY.YY.YY..",
    "............",
  ];
};

const ghost = (face: Face): string[] => {
  const eyes = { open: "WXXWWXXW", closed: "WWWWWWWW", happy: "WXXWWXXW" }[face];
  const mouth = { open: "WWWXXWWW", closed: "WWWXXWWW", happy: "WWXXXXWW" }[face];
  return [
    "....WWWW....",
    "..WWWWWWWW..",
    ".WWWWWWWWWW.",
    ".W" + eyes + "W.",
    ".WWWWWWWWWW.",
    ".W" + mouth + "W.",
    ".WWWWWWWWWW.",
    ".WWWWWWWWWW.",
    ".WWWWWWWWWW.",
    ".WWWWWWWWWW.",
    ".W.WW.WW.W..",
    "............",
  ];
};

const dino = (face: Face): string[] => {
  const eyes = { open: "DXXDDDDD", closed: "DDDDDDDD", happy: "DXXDDDDD" }[face];
  const mouth = { open: "DDDDXXXX", closed: "DDDDXXXX", happy: "DDDXXXXX" }[face];
  return [
    "...DDDDDDD..",
    "..DDDDDDDDD.",
    ".D" + eyes + "D.",
    ".DDDDDDDDDD.",
    ".D" + mouth + "D.",
    ".DDDDDDDD...",
    "..DLLLLLD...",
    ".DDLLLLLDD..",
    ".DDLLLLLDDD.",
    "..DDDDDDDD..",
    "..DD....DD..",
    "..D......D..",
  ];
};

const slime = (face: Face): string[] => {
  const eyes = { open: "MXXMMXXM", closed: "MMMMMMMM", happy: "MXXMMXXM" }[face];
  const mouth = { open: "MMMXXMMM", closed: "MMMXXMMM", happy: "MMXXXXMM" }[face];
  return [
    "............",
    "....MMMM....",
    "..MMMMMMMM..",
    ".MHHMMMMMMM.",
    ".M" + eyes + "M.",
    ".MMMMMMMMMM.",
    ".M" + mouth + "M.",
    ".MMMMMMMMMM.",
    ".MMMMMMMMMM.",
    ".MMMMMMMMMM.",
    "..MMMMMMMM..",
    "............",
  ];
};

const penguin = (face: Face): string[] => {
  const eyes = { open: "KEEKKEEK", closed: "KKKKKKKK", happy: "KEEKKEEK" }[face];
  const beak = { open: "KKOOOOKK", closed: "KKOOOOKK", happy: "KOOOOOOK" }[face];
  return [
    "..KKKKKKKK..",
    ".KKKKKKKKKK.",
    ".K" + eyes + "K.",
    ".K" + beak + "K.",
    ".KKWWWWWWKK.",
    ".KWWWWWWWWK.",
    ".KWWWWWWWWK.",
    ".KWWWWWWWWK.",
    ".KWWWWWWWWK.",
    ".KKWWWWWWKK.",
    "..KKKKKKKK..",
    "..OO....OO..",
  ];
};

export const CHARACTERS: CharacterDef[] = [
  {
    id: "robot",
    name: "BITBOT",
    accent: C.cyan,
    palette: { G: "#8a94a6", S: "#1A1A2E", B: C.cyan, X: "#0A0A0F" },
    body: robot,
  },
  {
    id: "cat",
    name: "HASHCAT",
    accent: C.amber,
    palette: { Y: C.amber, W: "#FFE8B0", X: "#0A0A0F", P: C.magenta },
    body: cat,
  },
  {
    id: "ghost",
    name: "BLOCKBOO",
    accent: "#8888FF",
    palette: { W: "#C8C8E8", X: "#0A0A0F" },
    body: ghost,
  },
  {
    id: "dino",
    name: "NONCEREX",
    accent: C.green,
    palette: { D: C.green, L: "#B8FF9E", X: "#0A0A0F" },
    body: dino,
  },
  {
    id: "slime",
    name: "SATOSHI SLIME",
    accent: C.magenta,
    palette: { M: C.magenta, H: "#FF9EC4", X: "#0A0A0F" },
    body: slime,
  },
  {
    id: "penguin",
    name: "COLDWALLET",
    accent: "#7ACBFF",
    palette: { K: "#22223A", W: "#E8E8F8", E: "#FFFFFF", O: C.amber },
    body: penguin,
  },
];

// ---- shared scene sprites ----

export const PICKAXE: string[] = [
  "..CCCC..",
  ".C....C.",
  "...TT...",
  "...TT...",
  "...TT...",
  "...TT...",
  "...TT...",
  "...TT...",
];

export const PICKAXE_PALETTE: Record<string, string> = {
  C: C.cyan,
  T: "#8B5A2B",
};

export const ORE: string[] = [
  "..RRRRRR..",
  ".RRARRRAR.",
  "RRRRARRRRR",
  "RRARRRRARR",
  "RRRRRRRRRR",
];

export const ORE_PALETTE: Record<string, string> = {
  R: "#3A3A5A",
  A: C.amber,
};

export const SPARK: string[] = ["..A..", ".AFA.", "AF.FA", ".AFA.", "..A.."];

export const SPARK_PALETTE: Record<string, string> = {
  A: C.amber,
  F: "#FFFFFF",
};

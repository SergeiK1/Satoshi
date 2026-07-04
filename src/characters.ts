// Pixel-art sprites as 12x12 character grids. Each letter maps to a palette
// color, "." is transparent. Face rows are injected so every character gets
// eyes-open / blink / happy variants. Ores, pickaxes and characters are all
// independent skins — any combination can be mixed and matched — but each
// theme ships a matching set.

export type Face = "open" | "closed" | "happy";
export type ThemeId = "neo" | "wood" | "garden";

export interface ThemeDef {
  id: ThemeId;
  name: string;
}

export const THEMES: ThemeDef[] = [
  { id: "neo", name: "NEO FUTURE" },
  { id: "wood", name: "KYOTO WOOD" },
  { id: "garden", name: "ROSE GARDEN" },
];

export interface CharacterDef {
  id: string;
  name: string;
  theme: ThemeId;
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

// ---- wood theme characters ----

const shiba = (face: Face): string[] => {
  const eyes = { open: "YXXYYXXY", closed: "YYYYYYYY", happy: "YXXYYXXY" }[face];
  const mouth = { open: "WWXNNXWW", closed: "WWXNNXWW", happy: "WXNNNNXW" }[face];
  return [
    ".Y........Y.",
    ".YY......YY.",
    ".YYYYYYYYYY.",
    ".Y" + eyes + "Y.",
    ".YYWWWWWWYY.",
    ".Y" + mouth + "Y.",
    ".YWWWWWWWWY.",
    "..YYYYYYYY..",
    ".YYYYYYYYYY.",
    ".YYYYYYYYYY.",
    "..YY.YY.YY..",
    "............",
  ];
};

const daruma = (face: Face): string[] => {
  const eyes = { open: "WXXWWXXW", closed: "WWWWWWWW", happy: "WXXWWXXW" }[face];
  const mouth = { open: "WWXXXXWW", closed: "WWXXXXWW", happy: "WXXXXXXW" }[face];
  return [
    "....RRRR....",
    "..RRRRRRRR..",
    ".RRWWWWWWRR.",
    ".R" + eyes + "R.",
    ".RRWWWWWWRR.",
    ".R" + mouth + "R.",
    ".RRWWWWWWRR.",
    ".RRRRRRRRRR.",
    ".RRGRRRRGRR.",
    ".RRRGGGGRRR.",
    "..RRRRRRRR..",
    "............",
  ];
};

// ---- garden theme characters ----

const blossom = (face: Face): string[] => {
  const eyes = { open: "FXXFFXXF", closed: "FFFFFFFF", happy: "FXXFFXXF" }[face];
  const mouth = { open: "FFFXXFFF", closed: "FFFXXFFF", happy: "FFXXXXFF" }[face];
  return [
    "..PP..PP....",
    ".PPPPPPPPPP.",
    ".PFFFFFFFFP.",
    ".P" + eyes + "P.",
    ".PFFFFFFFFP.",
    ".P" + mouth + "P.",
    ".PFFFFFFFFP.",
    ".PPPPPPPPPP.",
    "..PP.SS.PP..",
    "....SS......",
    "...LSS......",
    "....SS......",
  ];
};

const bee = (face: Face): string[] => {
  const eyes = { open: "BXXBBXXB", closed: "BBBBBBBB", happy: "BXXBBXXB" }[face];
  const mouth = { open: "BBBXXBBB", closed: "BBBXXBBB", happy: "BBXXXXBB" }[face];
  return [
    "..W......W..",
    ".WWW....WWW.",
    "..BBBBBBBB..",
    ".B" + eyes + "B.",
    ".B" + mouth + "B.",
    ".KKKKKKKKKK.",
    ".BBBBBBBBBB.",
    ".KKKKKKKKKK.",
    ".BBBBBBBBBB.",
    "..KKKKKKKK..",
    "....K..K....",
    "............",
  ];
};

export const CHARACTERS: CharacterDef[] = [
  {
    id: "robot",
    name: "BITBOT",
    theme: "neo",
    accent: C.cyan,
    palette: { G: "#8a94a6", S: "#1A1A2E", B: C.cyan, X: "#0A0A0F" },
    body: robot,
  },
  {
    id: "cat",
    name: "HASHCAT",
    theme: "neo",
    accent: C.amber,
    palette: { Y: C.amber, W: "#FFE8B0", X: "#0A0A0F", P: C.magenta },
    body: cat,
  },
  {
    id: "ghost",
    name: "BLOCKBOO",
    theme: "neo",
    accent: "#8888FF",
    palette: { W: "#C8C8E8", X: "#0A0A0F" },
    body: ghost,
  },
  {
    id: "dino",
    name: "NONCEREX",
    theme: "neo",
    accent: C.green,
    palette: { D: C.green, L: "#B8FF9E", X: "#0A0A0F" },
    body: dino,
  },
  {
    id: "slime",
    name: "SATOSHI SLIME",
    theme: "neo",
    accent: C.magenta,
    palette: { M: C.magenta, H: "#FF9EC4", X: "#0A0A0F" },
    body: slime,
  },
  {
    id: "penguin",
    name: "COLDWALLET",
    theme: "neo",
    accent: "#7ACBFF",
    palette: { K: "#22223A", W: "#E8E8F8", E: "#FFFFFF", O: C.amber },
    body: penguin,
  },
  {
    id: "shiba",
    name: "SHIBA-SAN",
    theme: "wood",
    accent: "#E5B25D",
    palette: { Y: "#E5B25D", W: "#FDF0D5", N: "#3D405B", X: "#1A1208" },
    body: shiba,
  },
  {
    id: "daruma",
    name: "DARUMA",
    theme: "wood",
    accent: "#FF4D5A",
    palette: { R: "#C1121F", W: "#FDF0D5", G: "#E9C46A", X: "#1A0A08" },
    body: daruma,
  },
  {
    id: "blossom",
    name: "BLOSSOM",
    theme: "garden",
    accent: "#FFAFCC",
    palette: { P: "#FFAFCC", F: "#FFE5EC", S: "#6A994E", L: "#A7C957", X: "#2B0A14" },
    body: blossom,
  },
  {
    id: "bee",
    name: "BUMBLEBIT",
    theme: "garden",
    accent: "#FFD60A",
    palette: { B: "#FFD60A", K: "#22223A", W: "#E0FBFC", X: "#22223A" },
    body: bee,
  },
];

// ---- ores (chip through stages, then shatter and respawn) ----

export interface OreDef {
  id: string;
  name: string;
  theme: ThemeId;
  /** Spark / impact color. */
  accent: string;
  palette: Record<string, string>;
  /** Wear stages, from pristine to nearly gone. */
  stages: string[][];
}

/** Shared chip silhouette: B = base rock, D = dark shade, H = highlight,
 *  A = accent crystal, G = ground. */
export const ORE_STAGES: string[][] = [
  [
    "...HHBBB..",
    "..HBAABBD.",
    ".HBBAABABD",
    "HBBABBBABD",
    "BDBBBABBDD",
    "GGGGGGGGGG",
  ],
  [
    "..........",
    "..HBAABD..",
    ".HBAABABD.",
    "HBBABBBABD",
    "BDBBBABBDD",
    "GGGGGGGGGG",
  ],
  [
    "..........",
    "..........",
    "..HBABB...",
    ".HBABABD..",
    ".DBBBBBD..",
    ".GGGGGGGG.",
  ],
  [
    "..........",
    "..........",
    "..........",
    "....HAB...",
    "...DBBD...",
    "...GGGG...",
  ],
];

export const ORES: OreDef[] = [
  {
    id: "geode",
    name: "NEON GEODE",
    theme: "neo",
    accent: C.amber,
    palette: { B: "#3A3A5A", D: "#26263E", H: "#575780", A: C.amber, G: "#2A2A4A" },
    stages: ORE_STAGES,
  },
  {
    id: "jade",
    name: "ZEN JADE",
    theme: "wood",
    accent: "#84A98C",
    palette: { B: "#8A8273", D: "#645D4E", H: "#ABA390", A: "#84A98C", G: "#3A5A40" },
    stages: ORE_STAGES,
  },
  {
    id: "quartz",
    name: "ROSE QUARTZ",
    theme: "garden",
    accent: "#FF8FAB",
    palette: { B: "#B5838D", D: "#8E5F6D", H: "#D4A5AF", A: "#FFC8DD", G: "#6A994E" },
    stages: ORE_STAGES,
  },
];

// ---- pickaxes ----

export interface PickaxeDef {
  id: string;
  name: string;
  theme: ThemeId;
  palette: Record<string, string>;
  grid: string[];
}

export const PICKAXES: PickaxeDef[] = [
  {
    id: "plasma",
    name: "PLASMA PICK",
    theme: "neo",
    palette: { C: C.cyan, T: "#8B5A2B" },
    grid: [
      "..CCCC..",
      ".C....C.",
      "...TT...",
      "...TT...",
      "...TT...",
      "...TT...",
      "...TT...",
      "...TT...",
    ],
  },
  {
    id: "bamboo",
    name: "BAMBOO PICK",
    theme: "wood",
    palette: { C: "#4A4E69", T: "#A7C957", N: "#6A994E" },
    grid: [
      "..CCCC..",
      ".C....C.",
      "...TT...",
      "...TT...",
      "...NN...",
      "...TT...",
      "...NN...",
      "...TT...",
    ],
  },
  {
    id: "thorn",
    name: "THORNPICK",
    theme: "garden",
    palette: { C: "#FF8FAB", T: "#6A994E", L: "#A7C957" },
    grid: [
      "..CCCC..",
      ".C....C.",
      "...TT...",
      "...TT...",
      "...TT...",
      "..LTT...",
      "...TT...",
      "...TT...",
    ],
  },
];

// ---- lookups & theme-matched defaults ----

export const findCharacter = (id: string): CharacterDef =>
  CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];

export const findOre = (id: string): OreDef =>
  ORES.find((o) => o.id === id) ?? ORES[0];

export const findPickaxe = (id: string): PickaxeDef =>
  PICKAXES.find((p) => p.id === id) ?? PICKAXES[0];

export const oreForTheme = (theme: ThemeId): OreDef =>
  ORES.find((o) => o.theme === theme) ?? ORES[0];

export const pickaxeForTheme = (theme: ThemeId): PickaxeDef =>
  PICKAXES.find((p) => p.theme === theme) ?? PICKAXES[0];

// ---- shared scene sprites ----

export const SPARK: string[] = ["..A..", ".AFA.", "AF.FA", ".AFA.", "..A.."];

export const sparkPalette = (accent: string): Record<string, string> => ({
  A: accent,
  F: "#FFFFFF",
});

/** Small decorative rose used by the garden theme's perimeter frame. */
export const ROSE: string[] = [".RRR.", "RPPPR", "RPRPR", ".RRR.", "..L.."];

export const ROSE_PALETTE: Record<string, string> = {
  R: "#FF8FAB",
  P: "#D1495B",
  L: "#6A994E",
};

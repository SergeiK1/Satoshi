/* ============================================================
   Satoshi Pendant — landing page
   Sprites + palettes ported directly from the app (src/characters.ts).
   Grids are 12x12 (characters), 10x6 (ores), 8x8 (pickaxes);
   letters map to palette colors, "." is transparent.
   ============================================================ */

// ---- character sprites (one flagship character per theme) ----

const robotBody = (face) => {
  const eyes = { open: "SBBSSBBS", closed: "SXXSSXXS" }[face];
  const mouth = "SSXXXXSS";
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

const shibaBody = (face) => {
  const eyes = { open: "YXXYYXXY", closed: "YYYYYYYY" }[face];
  const mouth = "WWXNNXWW";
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

const blossomBody = (face) => {
  const eyes = { open: "FXXFFXXF", closed: "FFFFFFFF" }[face];
  const mouth = "FFFXXFFF";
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

// shared ore silhouette (pristine stage), from ORE_STAGES[0]
const ORE = [
  "...HHBBB..",
  "..HBAABBD.",
  ".HBBAABABD",
  "HBBABBBABD",
  "BDBBBABBDD",
  "GGGGGGGGGG",
];

const SPARK = ["..A..", ".AFA.", "AF.FA", ".AFA.", "..A.."];

// ---- per-theme scene kits (palettes verbatim from characters.ts) ----

const THEMES = {
  neo: {
    char: robotBody,
    charPalette: { G: "#8a94a6", S: "#1A1A2E", B: "#00F5D4", X: "#0A0A0F" },
    ore: { B: "#3A3A5A", D: "#26263E", H: "#575780", A: "#FFB700", G: "#2A2A4A" },
    pickPalette: { C: "#00F5D4", T: "#8B5A2B" },
    pick: [
      "..CCCC..",
      ".C....C.",
      "...TT...",
      "...TT...",
      "...TT...",
      "...TT...",
      "...TT...",
      "...TT...",
    ],
    sparkAccent: "#FFB700",
    swatchBg: "#0f0f1a",
  },
  wood: {
    char: shibaBody,
    charPalette: { Y: "#E5B25D", W: "#FDF0D5", N: "#3D405B", X: "#1A1208" },
    ore: { B: "#8A8273", D: "#645D4E", H: "#ABA390", A: "#84A98C", G: "#3A5A40" },
    pickPalette: { C: "#4A4E69", T: "#A7C957", N: "#6A994E" },
    pick: [
      "..CCCC..",
      ".C....C.",
      "...TT...",
      "...TT...",
      "...NN...",
      "...TT...",
      "...NN...",
      "...TT...",
    ],
    sparkAccent: "#84A98C",
    swatchBg: "#2b2118",
  },
  garden: {
    char: blossomBody,
    charPalette: { P: "#FFAFCC", F: "#FFE5EC", S: "#6A994E", L: "#A7C957", X: "#2B0A14" },
    ore: { B: "#B5838D", D: "#8E5F6D", H: "#D4A5AF", A: "#FFC8DD", G: "#6A994E" },
    pickPalette: { C: "#FF8FAB", T: "#6A994E", L: "#A7C957" },
    pick: [
      "..CCCC..",
      ".C....C.",
      "...TT...",
      "...TT...",
      "...TT...",
      "..LTT...",
      "...TT...",
      "...TT...",
    ],
    sparkAccent: "#FF8FAB",
    swatchBg: "#241a20",
  },
};

// ---- pixel drawing ----

function drawGrid(canvas, grid, palette, scale, bg) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  const cols = grid[0].length;
  const rows = grid.length;
  const ox = Math.floor((canvas.width - cols * scale) / 2);
  const oy = Math.floor((canvas.height - rows * scale) / 2);
  grid.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = palette[row[x]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(ox + x * scale, oy + y * scale, scale, scale);
    }
  });
}

// ---- pendant scene ----

const charCanvas = document.querySelector(".spr-char");
const pickCanvas = document.querySelector(".spr-pick");
const oreCanvas = document.querySelector(".spr-ore");
const sparkCanvas = document.querySelector(".spr-spark");

let currentTheme = "neo";
let face = "open";

function renderScene() {
  const kit = THEMES[currentTheme];
  drawGrid(charCanvas, kit.char(face), kit.charPalette, 8);
  drawGrid(pickCanvas, kit.pick, kit.pickPalette, 6);
  drawGrid(oreCanvas, ORE, kit.ore, 8);
  drawGrid(sparkCanvas, SPARK, { A: kit.sparkAccent, F: "#FFFFFF" }, 6);
}

// blink every few seconds, like the app's face variants
setInterval(() => {
  face = "closed";
  renderScene();
  setTimeout(() => {
    face = "open";
    renderScene();
  }, 160);
}, 3400);

// ---- theme switcher ----

const swatches = document.querySelectorAll("[data-set-theme]");

function applyTheme(id) {
  if (!THEMES[id]) id = "neo";
  currentTheme = id;
  document.documentElement.dataset.theme = id;
  swatches.forEach((btn) => {
    const on = btn.dataset.setTheme === id;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-checked", on);
  });
  renderScene();
  try {
    localStorage.setItem("pendant-theme", id);
  } catch (_) {}
}

swatches.forEach((btn) =>
  btn.addEventListener("click", () => applyTheme(btn.dataset.setTheme))
);

// mini sprite previews inside the navbar swatches
document.querySelectorAll("[data-mini]").forEach((canvas) => {
  const kit = THEMES[canvas.dataset.mini];
  drawGrid(canvas, kit.char("open"), kit.charPalette, 3, kit.swatchBg);
});

let saved = new URLSearchParams(location.search).get("theme");
if (!saved) {
  try {
    saved = localStorage.getItem("pendant-theme");
  } catch (_) {}
}
applyTheme(saved || "neo");

// ---- fake mining feed ----

const FEED = [
  "still digging…",
  "nonce 8f21ac04 — no dice",
  "hash 000000a9d3… so close (not really)",
  "new block on the network — starting fresh",
  "checked 1,048,576 tickets this minute",
  "difficulty is astronomical. digging anyway",
  "still optimistic",
];

// ---- live block-reward value (3.125 BTC in USD) ----
// Falls back to the static approximation already in the HTML if the fetch fails.
fetch("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd")
  .then((r) => r.json())
  .then((data) => {
    const usd = data.bitcoin && data.bitcoin.usd;
    if (!usd) return;
    const reward = Math.round(3.125 * usd);
    document.getElementById("btc-usd").textContent =
      "about $" + reward.toLocaleString("en-US") + " right now";
  })
  .catch(() => {});

const feedLine = document.getElementById("feed-line");
let feedIdx = 0;
setInterval(() => {
  feedIdx = (feedIdx + 1) % FEED.length;
  feedLine.textContent = FEED[feedIdx];
}, 2600);

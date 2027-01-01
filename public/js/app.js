/* ==========================================================================
   FAMILY TV TRIVIA NIGHT — COMPLETE APPLICATION ENGINE (app.js)
   ========================================================================== */

const MIN_TEAMS = 2;
const MAX_TEAMS = 6;
const MAX_TEAM_MEMBERS = 7;
const TEAM_PALETTE = ["#22d3ee", "#fbbf24", "#fb7185", "#a78bfa", "#4ade80", "#fb923c"];

const state = {
  data: null,
  soundEnabled: true,
  teams: [
    { id: 1, name: "Team Mzansi", players: 2, members: ["Player 1", "Player 2"], score: 0, color: TEAM_PALETTE[0] },
    { id: 2, name: "Team Legends", players: 2, members: ["Player 3", "Player 4"], score: 0, color: TEAM_PALETTE[1] }
  ],
  nextTeamId: 3,
  activeScreen: "screen-setup",

  // Family Feud
  feudIndex: 0,
  feudRevealed: new Set(),
  feudStrikes: 0,
  feudPot: 0,

  // Brands
  brandIndex: 0,
  brandHintUsed: false,
  brandTimerId: null,
  brandTimeLeft: 20,

  // Landmarks
  landmarkIndex: 0,
  landmarkTimerId: null,
  landmarkTimeLeft: 25,

  // Lyrics
  lyricsIndex: 0,

  // General Knowledge
  gkUsed: new Set(),
  gkTurnTeamIdx: 0,
  gkCurrentCell: null,
  gkTimerId: null,
  gkTimeLeft: 25,
  buzzerLock: null,
  timerEndsAt: null
};

const $ = (id) => document.getElementById(id);
const preloadedImageUrls = new Set();
let gameRoomId = null;
let gameRoomEnded = false;
const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);

/* ---------- Web Audio Sound Synthesizer ---------- */
const SFX = {
  ctx: null,
  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  },
  tone(freq, duration, type = "sine", volume = 0.16, delay = 0) {
    if (!state.soundEnabled) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  },
  ding() {
    this.tone(587.33, 0.12, "triangle", 0.18, 0);
    this.tone(880, 0.25, "triangle", 0.2, 0.08);
  },
  award() {
    this.tone(523.25, 0.12, "triangle", 0.18, 0);
    this.tone(659.25, 0.12, "triangle", 0.18, 0.09);
    this.tone(783.99, 0.15, "triangle", 0.2, 0.18);
    this.tone(1046.5, 0.35, "triangle", 0.22, 0.28);
  },
  strike() {
    this.tone(150, 0.38, "sawtooth", 0.25, 0);
    this.tone(110, 0.42, "sawtooth", 0.25, 0.06);
  },
  tick() {
    this.tone(800, 0.05, "square", 0.06, 0);
  },
  timeUp() {
    this.tone(240, 0.25, "sawtooth", 0.2, 0);
    this.tone(180, 0.45, "sawtooth", 0.22, 0.22);
  },
  buzz() {
    this.tone(440, 0.14, "sawtooth", 0.22);
    this.tone(660, 0.28, "triangle", 0.24, 0.08);
  }
};

/* ---------- Built-in SVG Artwork (Brands & Landmarks) ---------- */
function getBrandSVG(key) {
  const svgs = {
    nike: `<svg viewBox="0 0 240 120"><path d="M30 78 C20 62 34 34 62 22 C44 46 50 64 78 58 L215 24 L68 94 C48 102 35 90 30 78 Z" fill="#111827"/></svg>`,
    mtn: `<svg viewBox="0 0 240 140"><rect x="10" y="10" width="220" height="120" rx="18" fill="#FFCB05"/><ellipse cx="120" cy="70" rx="88" ry="44" fill="#0F172A"/><ellipse cx="120" cy="70" rx="68" ry="26" fill="none" stroke="#FFCB05" stroke-width="5"/><rect x="78" y="88" width="84" height="8" rx="4" fill="#EF4444"/></svg>`,
    mcdonalds: `<svg viewBox="0 0 240 180"><rect width="240" height="180" rx="22" fill="#DA291C"/><path d="M44 148 C44 45 78 28 96 28 C112 28 120 66 120 112 C120 66 128 28 144 28 C162 28 196 45 196 148" fill="none" stroke="#FFC72C" stroke-width="20" stroke-linecap="round"/></svg>`,
    nandos: `<svg viewBox="0 0 220 220"><rect width="220" height="220" rx="24" fill="#111827"/><path d="M110 184 C72 154 44 128 44 90 C44 62 66 44 88 44 C101 44 108 52 110 60 C112 52 119 44 132 44 C154 44 176 62 176 90 C176 128 148 154 110 184 Z" fill="#DC2626"/><path d="M110 162 C92 142 86 120 96 98 C100 110 110 108 112 92 C128 108 134 134 110 162 Z" fill="#FBBF24"/><circle cx="110" cy="30" r="10" fill="#10B981"/></svg>`,
    spotify: `<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="90" fill="#1DB954"/><path d="M52 78 C86 68 124 72 152 88" fill="none" stroke="#111827" stroke-width="13" stroke-linecap="round"/><path d="M60 107 C88 99 118 102 142 116" fill="none" stroke="#111827" stroke-width="11" stroke-linecap="round"/><path d="M68 134 C90 128 114 131 132 142" fill="none" stroke="#111827" stroke-width="9" stroke-linecap="round"/></svg>`,
    sixty60: `<svg viewBox="0 0 220 220"><circle cx="110" cy="110" r="96" fill="#00A99D"/><circle cx="110" cy="110" r="76" fill="none" stroke="#FFFFFF" stroke-width="8" stroke-dasharray="14 10"/><path d="M122 46 L74 118 H110 L96 174 L148 102 H112 Z" fill="#FFFFFF"/></svg>`,
    mercedes: `<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="84" fill="none" stroke="#1E293B" stroke-width="12"/><polygon points="100,20 112,92 100,104 88,92" fill="#1E293B"/><polygon points="170,140 102,108 98,94 112,96" fill="#1E293B"/><polygon points="30,140 88,96 102,94 98,108" fill="#1E293B"/></svg>`,
    playstation: `<svg viewBox="0 0 260 140"><rect width="260" height="140" rx="20" fill="#0F172A"/><polygon points="46,44 26,86 66,86" fill="none" stroke="#34D399" stroke-width="8" stroke-linejoin="round"/><circle cx="104" cy="66" r="21" fill="none" stroke="#FB7185" stroke-width="8"/><path d="M144 46 L182 84 M182 46 L144 84" stroke="#60A5FA" stroke-width="8" stroke-linecap="round"/><rect x="200" y="46" width="38" height="38" fill="none" stroke="#F472B6" stroke-width="8"/></svg>`,
    mastercard: `<svg viewBox="0 0 240 150"><circle cx="90" cy="75" r="56" fill="#EB001B"/><circle cx="150" cy="75" r="56" fill="#F79E1B" fill-opacity="0.88"/></svg>`,
    adidas: `<svg viewBox="0 0 240 160"><g transform="skewX(-28) translate(60,0)" fill="#111827"><rect x="24" y="102" width="28" height="44"/><rect x="66" y="70" width="28" height="76"/><rect x="108" y="34" width="28" height="112"/></g></svg>`,
    target: `<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="84" fill="#CC0000"/><circle cx="100" cy="100" r="54" fill="#FFFFFF"/><circle cx="100" cy="100" r="26" fill="#CC0000"/></svg>`,
    woolworths: `<svg viewBox="0 0 220 220"><rect width="220" height="220" rx="20" fill="#0A0A0A"/><rect x="16" y="16" width="188" height="188" rx="12" fill="none" stroke="#FFFFFF" stroke-width="4"/><path d="M44 68 L74 156 L110 92 L146 156 L176 68" fill="none" stroke="#FFFFFF" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    fnb: `<svg viewBox="0 0 220 220"><rect width="220" height="220" rx="22" fill="#00A19C"/><circle cx="110" cy="86" r="36" fill="#FA9D1C"/><path d="M110 184V104M70 112C85 96 135 96 150 112M84 128C98 118 122 118 136 128" stroke="#0F172A" stroke-width="10" stroke-linecap="round" fill="none"/></svg>`,
    vodacom: `<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="88" fill="#E60000"/><circle cx="106" cy="106" r="38" fill="#FFFFFF"/><path d="M112 68C142 68 150 100 130 132C146 112 146 72 112 50Z" fill="#FFFFFF"/></svg>`,
    capitec: `<svg viewBox="0 0 240 160"><path d="M40 110C60 40 110 40 120 80C130 120 180 120 200 50" fill="none" stroke="#E31C23" stroke-width="24" stroke-linecap="round"/><path d="M40 50C60 120 110 120 120 80C130 40 180 40 200 110" fill="none" stroke="#005587" stroke-width="24" stroke-linecap="round" opacity=".9"/></svg>`,
    netflix: `<svg viewBox="0 0 200 220"><rect width="200" height="220" rx="20" fill="#111111"/><rect x="46" y="30" width="32" height="160" fill="#B20710"/><rect x="122" y="30" width="32" height="160" fill="#B20710"/><polygon points="46,30 78,30 154,190 122,190" fill="#E50914"/></svg>`,
    youtube: `<svg viewBox="0 0 240 170"><rect x="12" y="15" width="216" height="140" rx="34" fill="#FF0000"/><polygon points="96,52 96,118 158,85" fill="#FFFFFF"/></svg>`,
    pnp: `<svg viewBox="0 0 240 160"><rect width="240" height="160" rx="20" fill="#002F6C"/><circle cx="76" cy="80" r="36" fill="#E11D48"/><circle cx="164" cy="80" r="36" fill="#FFFFFF"/></svg>`
  };
  return svgs[key] || `<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="70" fill="#334155"/></svg>`;
}

function getLandmarkSVG(key) {
  const svgs = {
    "table-mountain": `<svg viewBox="0 0 320 220"><circle cx="248" cy="56" r="24" fill="#FDE047" opacity="0.9"/><path d="M12 185 L64 98 L224 98 L272 152 L292 118 L314 185 Z" fill="#0F172A"/><path d="M62 94 C90 80 124 88 152 80 C184 74 206 84 226 94 Z" fill="#F8FAFC" opacity="0.88"/><rect x="0" y="185" width="320" height="35" fill="#0284C7"/></svg>`,
    eiffel: `<svg viewBox="0 0 240 260"><path d="M116 14 L124 14 L132 108 L158 176 L192 240 L156 240 C150 205 138 190 120 190 C102 190 90 205 84 240 L48 240 L82 176 L108 108 Z" fill="#0F172A"/><rect x="86" y="162" width="68" height="10" fill="#FBBF24"/><rect x="102" y="104" width="36" height="8" fill="#FBBF24"/></svg>`,
    pyramids: `<svg viewBox="0 0 320 220"><circle cx="255" cy="52" r="26" fill="#FDE047"/><polygon points="20,192 105,72 190,192" fill="#0F172A"/><polygon points="105,72 190,192 128,192" fill="#1E293B"/><polygon points="135,192 214,96 294,192" fill="#0F172A"/><polygon points="214,96 294,192 238,192" fill="#1E293B"/><rect x="0" y="192" width="320" height="28" fill="#D97706"/></svg>`,
    "taj-mahal": `<svg viewBox="0 0 300 220"><rect x="36" y="186" width="228" height="14" fill="#F8FAFC"/><rect x="52" y="106" width="12" height="80" fill="#F8FAFC"/><rect x="236" y="106" width="12" height="80" fill="#F8FAFC"/><rect x="92" y="120" width="116" height="66" fill="#F8FAFC"/><path d="M112 120 C112 72 150 64 150 42 C150 64 188 72 188 120 Z" fill="#F8FAFC"/><path d="M132 186 V148 C132 136 168 136 168 148 V186 Z" fill="#1E293B"/></svg>`,
    "sydney-opera": `<svg viewBox="0 0 320 220"><path d="M36 176 C44 122 80 86 124 72 C104 112 106 148 118 176 Z" fill="#F8FAFC"/><path d="M98 176 C112 106 154 64 206 54 C180 102 180 144 196 176 Z" fill="#E2E8F0"/><path d="M174 176 C192 122 224 92 266 86 C248 122 250 150 264 176 Z" fill="#F8FAFC"/><rect x="20" y="176" width="280" height="10" fill="#334155"/><rect x="0" y="186" width="320" height="34" fill="#0284C7"/></svg>`,
    liberty: `<svg viewBox="0 0 220 260"><rect x="74" y="206" width="72" height="44" fill="#334155"/><path d="M84 206 L94 110 L126 110 L136 206 Z" fill="#34D399"/><circle cx="110" cy="92" r="14" fill="#34D399"/><path d="M92 84 L82 68 M102 78 L98 60 M110 76 L110 56 M118 78 L122 60 M128 84 L138 68" stroke="#34D399" stroke-width="4"/><path d="M124 114 L152 58" stroke="#34D399" stroke-width="10" stroke-linecap="round"/><circle cx="154" cy="44" r="10" fill="#FBBF24"/></svg>`,
    colosseum: `<svg viewBox="0 0 320 220"><path d="M40 190 V86 H184 L208 116 H280 V190 Z" fill="#F59E0B"/><g fill="#0F172A"><rect x="58" y="104" width="20" height="28" rx="10"/><rect x="94" y="104" width="20" height="28" rx="10"/><rect x="130" y="104" width="20" height="28" rx="10"/><rect x="58" y="148" width="20" height="30" rx="10"/><rect x="94" y="148" width="20" height="30" rx="10"/><rect x="130" y="148" width="20" height="30" rx="10"/><rect x="172" y="148" width="20" height="30" rx="10"/><rect x="210" y="148" width="20" height="30" rx="10"/><rect x="246" y="148" width="20" height="30" rx="10"/></g></svg>`,
    "burj-khalifa": `<svg viewBox="0 0 220 260"><rect x="108" y="10" width="4" height="50" fill="#E2E8F0"/><rect x="101" y="55" width="18" height="45" fill="#CBD5E1"/><rect x="92" y="96" width="36" height="50" fill="#94A3B8"/><rect x="80" y="142" width="60" height="50" fill="#CBD5E1"/><rect x="66" y="188" width="88" height="54" fill="#E2E8F0"/><rect x="20" y="242" width="180" height="10" fill="#0F172A"/></svg>`,
    pisa: `<svg viewBox="0 0 220 260"><g transform="rotate(9 110 220)"><rect x="76" y="42" width="68" height="184" rx="6" fill="#F8FAFC"/><rect x="86" y="22" width="48" height="22" fill="#E2E8F0"/><g stroke="#94A3B8" stroke-width="4"><line x1="76" y1="74" x2="144" y2="74"/><line x1="76" y1="106" x2="144" y2="106"/><line x1="76" y1="138" x2="144" y2="138"/><line x1="76" y1="170" x2="144" y2="170"/><line x1="76" y1="202" x2="144" y2="202"/></g></g><rect x="24" y="228" width="172" height="14" fill="#10B981"/></svg>`,
    "big-ben": `<svg viewBox="0 0 220 260"><polygon points="110,16 142,84 78,84" fill="#0F172A"/><rect x="78" y="84" width="64" height="64" fill="#D97706"/><circle cx="110" cy="116" r="22" fill="#FEF3C7" stroke="#0F172A" stroke-width="4"/><line x1="110" y1="116" x2="110" y2="100" stroke="#0F172A" stroke-width="3"/><line x1="110" y1="116" x2="122" y2="116" stroke="#0F172A" stroke-width="3"/><rect x="82" y="148" width="56" height="96" fill="#B45309"/></svg>`,
    "christ-redeemer": `<svg viewBox="0 0 240 240"><path d="M40 220L120 165 200 220Z" fill="#1E293B"/><rect x="108" y="64" width="24" height="106" fill="#F8FAFC"/><rect x="46" y="76" width="148" height="18" rx="6" fill="#F8FAFC"/><circle cx="120" cy="48" r="14" fill="#F8FAFC"/></svg>`,
    "great-wall": `<svg viewBox="0 0 320 220"><path d="M10 190Q90 110 160 140T310 90V210H10Z" fill="#334155"/><path d="M10 175Q90 95 160 125T310 75" fill="none" stroke="#F8FAFC" stroke-width="14" stroke-dasharray="18 8"/><rect x="142" y="88" width="36" height="44" fill="#E2E8F0"/></svg>`,
    "mandela-bridge": `<svg viewBox="0 0 320 220"><rect x="10" y="156" width="300" height="14" fill="#E2E8F0"/><rect x="86" y="42" width="12" height="156" fill="#F8FAFC"/><rect x="222" y="42" width="12" height="156" fill="#F8FAFC"/><g stroke="#38BDF8" stroke-width="3"><line x1="92" y1="54" x2="26" y2="156"/><line x1="92" y1="54" x2="56" y2="156"/><line x1="92" y1="54" x2="140" y2="156"/><line x1="228" y1="54" x2="180" y2="156"/><line x1="228" y1="54" x2="264" y2="156"/><line x1="228" y1="54" x2="294" y2="156"/></g></svg>`,
    "machu-picchu": `<svg viewBox="0 0 320 220"><polygon points="10,200 100,70 190,200" fill="#0F172A"/><polygon points="150,200 235,44 310,200" fill="#1E293B"/><rect x="74" y="148" width="90" height="12" fill="#CBD5E1"/><rect x="60" y="166" width="118" height="12" fill="#94A3B8"/><rect x="46" y="184" width="146" height="12" fill="#CBD5E1"/></svg>`
  };
  return svgs[key] || `<svg viewBox="0 0 200 200"><rect x="40" y="40" width="120" height="120" fill="#64748B"/></svg>`;
}

function preloadUpcomingImages(items, currentIndex, count = 2) {
  for (let offset = 1; offset <= count; offset++) {
    const item = items[(currentIndex + offset) % items.length];
    if (!item?.imageUrl || preloadedImageUrls.has(item.imageUrl)) continue;
    preloadedImageUrls.add(item.imageUrl);
    const image = new Image();
    image.src = item.imageUrl;
  }
}

/* ---------- Toast & Navigation Helpers ---------- */
let toastTimeout = null;
function showToast(message) {
  const toast = $("tv-toast");
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.add("hidden"), 2600);
}

function showGameRoomEnded(message) {
  if (gameRoomEnded) return;
  gameRoomEnded = true;
  clearTimeout(tvReconnectTimer);
  const screen = document.createElement("main");
  screen.className = "room-ended-view";
  const heading = document.createElement("h1");
  heading.textContent = "Game Room Closed";
  const detail = document.createElement("p");
  detail.textContent = message;
  const restart = document.createElement("a");
  restart.href = "/";
  restart.className = "btn btn-gold";
  restart.textContent = "Start a New TV Room";
  screen.append(heading, detail, restart);
  document.body.replaceChildren(screen);
}

async function closeGameRoom() {
  if (!window.confirm("Log out and close this room? All connected players and the host remote will be disconnected.")) return;
  try {
    const response = await fetch(`/api/sessions/${encodeURIComponent(gameRoomId)}`, { method: "DELETE" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `HTTP ${response.status}`);
    showGameRoomEnded("This room was closed by its host.");
  } catch (error) {
    showToast(`Could not close the room: ${error.message}`);
  }
}

function stopAllTimers() {
  const timerWasRunning = Number.isFinite(state.timerEndsAt);
  clearInterval(state.brandTimerId);
  clearInterval(state.landmarkTimerId);
  clearInterval(state.gkTimerId);
  state.brandTimerId = null;
  state.landmarkTimerId = null;
  state.gkTimerId = null;
  state.timerEndsAt = null;
  if (timerWasRunning) publishBuzzerMessage("TIMER_STOP");
}

function showScreen(screenId) {
  stopAllTimers();
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  $(screenId).classList.add("active");
  state.activeScreen = screenId;
  renderScoreboard();
}

/* ---------- Scoreboard & Awarding ---------- */
function renderScoreboard(highlightTeamId = null) {
  const bar = $("scoreboard-bar");
  bar.innerHTML = state.teams
    .map(
      (t) => `
      <div class="score-chip ${highlightTeamId === t.id ? "pulse" : ""}" style="--team-color:${t.color}">
        <span class="team-dot"></span>
        <span>${escapeHTML(t.name)}</span>
        <span class="team-pts">${t.score}</span>
      </div>`
    )
    .join("");
}

function awardPoints(teamId, points, reason = "") {
  const team = state.teams.find((t) => t.id === teamId);
  if (!team || !Number.isFinite(points) || points === 0) return;

  team.score = Math.max(0, team.score + points);
  if (points > 0) SFX.award();
  else SFX.tick();
  renderScoreboard(team.id);
  publishBuzzerMessage("SCORE_DELTA", { teamId: team.id, delta: points });
  if (typeof saveGameState === "function") saveGameState();

  const sign = points > 0 ? "+" : "";
  showToast(`${sign}${points} pts ${points > 0 ? "to" : "from"} ${team.name}${reason ? " — " + reason : ""}`);
}

function renderAwardButtons(containerId, onSelect) {
  const container = $(containerId);
  container.innerHTML = "";
  state.teams.forEach((team) => {
    const btn = document.createElement("button");
    btn.className = "award-team-btn";
    btn.style.setProperty("--team-color", team.color);
    btn.textContent = team.name;
    btn.addEventListener("click", () => onSelect(team));
    container.appendChild(btn);
  });
}

/* ---------- Screen 1: Team Setup ---------- */
function renderTeamsEditor() {
  const editor = $("teams-editor");
  editor.innerHTML = "";

  state.teams.forEach((team, idx) => {
    if (!Array.isArray(team.members) || team.members.length === 0) team.members = [""];
    team.members = team.members.slice(0, MAX_TEAM_MEMBERS);
    team.players = team.members.filter((name) => String(name || "").trim()).length;

    const card = document.createElement("div");
    card.className = "team-edit-card";
    card.style.setProperty("--team-color", team.color);
    const memberRows = team.members.map((name, memberIndex) => `
      <div class="team-member-row">
        <input
          type="text"
          value="${escapeHTML(name)}"
          data-team-member="${team.id}"
          data-member-index="${memberIndex}"
          maxlength="28"
          aria-label="Team ${idx + 1}, member ${memberIndex + 1} name"
          placeholder="Member ${memberIndex + 1} name"
        />
        ${team.members.length > 1 ? `<button type="button" class="remove-member-btn" data-remove-member="${team.id}" data-member-index="${memberIndex}" aria-label="Remove member ${memberIndex + 1}">Remove</button>` : ""}
      </div>
    `).join("");
    card.innerHTML = `
      <div class="team-edit-top">
        <strong>Team ${idx + 1}</strong>
        ${state.teams.length > MIN_TEAMS ? `<button type="button" class="remove-team-btn" data-remove="${team.id}">Remove Team</button>` : ""}
      </div>
      <div>
        <label>Team Name</label>
        <input type="text" value="${escapeHTML(team.name)}" data-name="${team.id}" maxlength="22" />
      </div>
      <div class="team-members-editor">
        <div class="team-members-heading">
          <label>Team Members <span data-member-count="${team.id}">${team.players}</span>/${MAX_TEAM_MEMBERS}</label>
          <button type="button" class="add-member-btn" data-add-member="${team.id}" ${team.members.length >= MAX_TEAM_MEMBERS ? "disabled" : ""}>+ Add Member</button>
        </div>
        <div class="team-members-list">${memberRows}</div>
      </div>
    `;
    editor.appendChild(card);
  });

  editor.querySelectorAll("input[data-name]").forEach((inp) => {
    inp.addEventListener("input", (e) => {
      const t = state.teams.find((x) => x.id === Number(e.target.dataset.name));
      if (t) t.name = e.target.value.trim() || "Team";
      renderScoreboard();
      broadcastState();
      saveGameState();
    });
  });

  editor.querySelectorAll("input[data-team-member]").forEach((inp) => {
    inp.addEventListener("input", (e) => {
      const team = state.teams.find((item) => item.id === Number(e.target.dataset.teamMember));
      const memberIndex = Number(e.target.dataset.memberIndex);
      if (!team || !Number.isInteger(memberIndex) || memberIndex < 0 || memberIndex >= team.members.length) return;
      team.members[memberIndex] = e.target.value.trim();
      team.players = team.members.filter((name) => String(name || "").trim()).length;
      const count = editor.querySelector(`[data-member-count="${team.id}"]`);
      if (count) count.textContent = String(team.players);
      updatePlayerValidation();
      broadcastState();
      saveGameState();
    });
  });

  editor.querySelectorAll("button[data-add-member]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const team = state.teams.find((item) => item.id === Number(e.currentTarget.dataset.addMember));
      if (!team || team.members.length >= MAX_TEAM_MEMBERS) return;
      team.members.push("");
      renderTeamsEditor();
      broadcastState();
      saveGameState();
      editor.querySelector(`input[data-team-member="${team.id}"][data-member-index="${team.members.length - 1}"]`)?.focus();
    });
  });

  editor.querySelectorAll("button[data-remove-member]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const team = state.teams.find((item) => item.id === Number(e.currentTarget.dataset.removeMember));
      const memberIndex = Number(e.currentTarget.dataset.memberIndex);
      if (!team || team.members.length <= 1 || !Number.isInteger(memberIndex) || memberIndex < 0 || memberIndex >= team.members.length) return;
      team.members.splice(memberIndex, 1);
      team.players = team.members.filter((name) => String(name || "").trim()).length;
      renderTeamsEditor();
      broadcastState();
      saveGameState();
    });
  });

  editor.querySelectorAll("button[data-remove]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const id = Number(e.target.dataset.remove);
      state.teams = state.teams.filter((t) => t.id !== id);
      renderTeamsEditor();
      renderScoreboard();
      broadcastState();
      saveGameState();
    });
  });

  $("btn-add-team").disabled = state.teams.length >= MAX_TEAMS;
  updatePlayerValidation();
}

function updatePlayerValidation() {
  state.teams.forEach((team) => {
    team.players = Array.isArray(team.members)
      ? team.members.filter((name) => String(name || "").trim()).length
      : 0;
  });
  const total = state.teams.reduce((sum, team) => sum + team.players, 0);
  const counter = $("player-counter");
  const startBtn = $("btn-start-night");
  const rosterIsValid = state.teams.every((team) => team.players >= 1 && team.players <= MAX_TEAM_MEMBERS);
  const isValid = state.teams.length >= MIN_TEAMS && state.teams.length <= MAX_TEAMS && rosterIsValid;

  if (state.teams.length < MIN_TEAMS) {
    counter.textContent = `At least ${MIN_TEAMS} teams are required`;
  } else if (!rosterIsValid) {
    const teamWithoutPlayers = state.teams.find((team) => team.players < 1);
    counter.textContent = teamWithoutPlayers ? `${teamWithoutPlayers.name} needs at least 1 member` : "Each team can have up to 7 members";
  } else {
    counter.textContent = `Teams: ${state.teams.length} | Players: ${total}`;
  }
  counter.className = `player-counter ${isValid ? "valid" : "invalid"}`;
  startBtn.disabled = !isValid;
}

/* ---------- Screen 3: Family Feud ---------- */
function loadFeudRound(index) {
  const rounds = state.data.familyFeud;
  state.feudIndex = (index + rounds.length) % rounds.length;
  state.feudRevealed = new Set();
  state.feudStrikes = 0;
  state.feudPot = 0;

  const round = rounds[state.feudIndex];
  $("feud-round-label").textContent = `Round ${state.feudIndex + 1} of ${rounds.length}`;
  $("feud-question").textContent = round.question;
  $("feud-pot").textContent = "0";

  const board = $("feud-board");
  board.innerHTML = "";
  round.answers.forEach((ans, i) => {
    const card = document.createElement("div");
    card.className = "feud-card";
    card.dataset.idx = i;
    card.innerHTML = `
      <div class="feud-card-inner">
        <div class="feud-face feud-front"><div class="feud-rank-badge">${i + 1}</div></div>
        <div class="feud-face feud-back">
          <span class="feud-answer-text">${escapeHTML(ans.text)}</span>
          <span class="feud-answer-pts">${ans.points}</span>
        </div>
      </div>`;
    card.addEventListener("click", () => revealFeudTile(i, true));
    board.appendChild(card);
  });

  updateFeudStrikesUI();
  renderAwardButtons("feud-award-buttons", (team) => {
    if (state.feudPot === 0) {
      showToast("Reveal at least one tile first!");
      return;
    }
    awardPoints(team.id, state.feudPot, "Family Feud Pot");
    state.feudPot = 0;
    $("feud-pot").textContent = "0";
    broadcastState();
  });
  saveGameState();
  broadcastState();
}

function revealFeudTile(tileIdx, addToPot = true) {
  if (state.feudRevealed.has(tileIdx)) return;
  const round = state.data.familyFeud[state.feudIndex];
  const ans = round.answers[tileIdx];
  if (!ans) return;

  state.feudRevealed.add(tileIdx);
  const card = $("feud-board").querySelector(`.feud-card[data-idx="${tileIdx}"]`);
  if (card) card.classList.add("revealed");
  SFX.ding();

  if (addToPot) {
    state.feudPot += ans.points;
    $("feud-pot").textContent = String(state.feudPot);
  }
  broadcastState();
}

function triggerFeudStrike() {
  if (state.feudStrikes < 3) state.feudStrikes++;
  updateFeudStrikesUI();
  SFX.strike();

  const overlay = $("strike-overlay");
  $("strike-overlay-marks").textContent = "X".repeat(state.feudStrikes);
  overlay.classList.remove("hidden");
  setTimeout(() => overlay.classList.add("hidden"), 950);
  broadcastState();
}

function updateFeudStrikesUI() {
  const slots = $("feud-strikes").querySelectorAll(".strike-slot");
  slots.forEach((slot, i) => slot.classList.toggle("active", i < state.feudStrikes));
}

/* ---------- Screen 4: Guess the Brand (Images) ---------- */
function loadBrand(index) {
  stopAllTimers();
  const list = state.data.brands;
  state.brandIndex = (index + list.length) % list.length;
  state.brandHintUsed = false;
  state.brandTimeLeft = 20;

  const item = list[state.brandIndex];
  $("brand-progress").textContent = `Brand ${state.brandIndex + 1} of ${list.length}`;
  $("brand-region").textContent = item.region;
  $("brand-points").textContent = `${item.points} PTS`;
  $("brand-timer").textContent = "20s";
  $("brand-timer").classList.remove("urgent");

  const stage = $("brand-visual-stage");
  stage.classList.remove("image-revealed");
  stage.innerHTML = item.imageUrl
    ? `<img class="photo-clue" src="${escapeHTML(item.imageUrl)}" alt="Mystery Brand" />`
    : getBrandSVG(item.svgKey);
  preloadUpcomingImages(list, state.brandIndex);

  $("brand-hint-text").textContent = item.hint;
  $("brand-hint-text").classList.add("hidden");
  $("btn-brand-hint").disabled = false;

  $("brand-answer-name").textContent = item.name;
  $("brand-answer-fact").textContent = item.fact;
  $("brand-answer-box").classList.add("hidden");

  renderAwardButtons("brand-award-buttons", (team) => {
    const pts = Math.max(50, item.points - (state.brandHintUsed ? 50 : 0));
    awardPoints(team.id, pts, item.name);
  });
  saveGameState();
  broadcastState();
}

function startBrandTimer() {
  stopAllTimers();
  const endsAt = startSharedRoundTimer(20);
  broadcastState();
  state.brandTimeLeft = 20;
  const el = $("brand-timer");
  el.textContent = "20s";
  el.classList.remove("urgent");

  state.brandTimerId = setInterval(() => {
    state.brandTimeLeft = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    el.textContent = `${state.brandTimeLeft}s`;
    if (state.brandTimeLeft <= 5 && state.brandTimeLeft > 0) {
      el.classList.add("urgent");
      SFX.tick();
    }
    if (state.brandTimeLeft <= 0) {
      stopAllTimers();
      SFX.timeUp();
      el.textContent = "TIME!";
    }
  }, 1000);
}

/* ---------- Screen 5: World Landmarks ---------- */
function loadLandmark(index) {
  stopAllTimers();
  const list = state.data.landmarks;
  state.landmarkIndex = (index + list.length) % list.length;
  state.landmarkTimeLeft = 25;

  const item = list[state.landmarkIndex];
  $("landmark-progress").textContent = `Landmark ${state.landmarkIndex + 1} of ${list.length}`;
  $("landmark-continent").textContent = item.continent;
  $("landmark-timer").textContent = "25s";
  $("landmark-timer").classList.remove("urgent");

  const stage = $("landmark-visual-stage");
  stage.classList.remove("image-revealed");
  stage.innerHTML = item.imageUrl
    ? `<img class="photo-clue" src="${escapeHTML(item.imageUrl)}" alt="World Landmark" />`
    : getLandmarkSVG(item.svgKey);
  preloadUpcomingImages(list, state.landmarkIndex);

  $("landmark-hint-text").textContent = item.hint;
  $("landmark-hint-text").classList.add("hidden");

  $("landmark-answer-name").textContent = item.name;
  $("landmark-answer-location").textContent = item.location;
  $("landmark-answer-fact").textContent = item.fact;
  $("landmark-answer-box").classList.add("hidden");
  $("chk-landmark-bonus").checked = false;

  renderAwardButtons("landmark-award-buttons", (team) => {
    const bonus = $("chk-landmark-bonus").checked ? 50 : 0;
    awardPoints(team.id, 100 + bonus, item.name);
  });
  saveGameState();
  broadcastState();
}

function startLandmarkTimer() {
  stopAllTimers();
  const endsAt = startSharedRoundTimer(25);
  broadcastState();
  state.landmarkTimeLeft = 25;
  const el = $("landmark-timer");
  el.textContent = "25s";
  el.classList.remove("urgent");

  state.landmarkTimerId = setInterval(() => {
    state.landmarkTimeLeft = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    el.textContent = `${state.landmarkTimeLeft}s`;
    if (state.landmarkTimeLeft <= 5 && state.landmarkTimeLeft > 0) {
      el.classList.add("urgent");
      SFX.tick();
    }
    if (state.landmarkTimeLeft <= 0) {
      stopAllTimers();
      SFX.timeUp();
      el.textContent = "TIME!";
    }
  }, 1000);
}

/* ---------- Screen 6: SA Music Continue the Lyrics ---------- */
function loadLyricsTrack(index) {
  const list = state.data.saLyrics;
  state.lyricsIndex = (index + list.length) % list.length;
  const track = list[state.lyricsIndex];

  $("lyrics-progress").textContent = `Track ${state.lyricsIndex + 1} of ${list.length}`;
  $("lyrics-genre").textContent = `${track.genre} • ${track.year}`;
  $("lyrics-title").textContent = track.title;
  $("lyrics-artist").textContent = track.artist;
  $("lyrics-theme").textContent = track.theme;
  $("lyrics-prompt").textContent = track.prompt;
  $("lyrics-answer").textContent = track.answer;
  $("lyrics-search-tip").textContent = `"${track.title} ${track.artist} lyrics"`;
  $("lyrics-answer-wrap").classList.add("hidden");
  $("chk-lyrics-bonus").checked = false;

  renderAwardButtons("lyrics-award-buttons", (team) => {
    const bonus = $("chk-lyrics-bonus").checked ? 50 : 0;
    awardPoints(team.id, 150 + bonus, track.title);
  });
  saveGameState();
  broadcastState();
}

/* ---------- Screen 7: General Knowledge (Teams Board) ---------- */
function renderGKBoard() {
  const board = $("gk-board");
  board.innerHTML = "";
  const categories = state.data.generalKnowledge;

  const currentTeam = state.teams[state.gkTurnTeamIdx % state.teams.length];
  $("gk-turn-indicator").textContent = `Current Pick: ${currentTeam.name}`;

  // Category Headers
  categories.forEach((cat) => {
    const head = document.createElement("div");
    head.className = "gk-category-head";
    head.textContent = cat.category;
    board.appendChild(head);
  });

  const rowCount = Math.max(...categories.map((category) => category.questions.length));
  for (let row = 0; row < rowCount; row++) {
    categories.forEach((cat, col) => {
      const q = cat.questions[row];
      if (!q) {
        board.appendChild(document.createElement("div"));
        return;
      }
      const cellKey = `${col}-${row}`;
      const isUsed = state.gkUsed.has(cellKey);

      const cell = document.createElement("button");
      cell.className = `gk-cell ${isUsed ? "used" : ""}`;
      cell.textContent = isUsed ? "—" : q.points;
      cell.disabled = isUsed;
      cell.addEventListener("click", () => openGKModal(col, row, cat.category, q));
      board.appendChild(cell);
    });
  }
  broadcastState();
}

function openGKModal(col, row, category, q) {
  stopAllTimers();
  unlockBuzzer();
  state.gkCurrentCell = { key: `${col}-${row}`, points: q.points, answer: q.answer, question: q, category };
  state.gkTimeLeft = 25;

  $("gk-modal-meta").textContent = `${category} • ${q.points} PTS`;
  $("gk-modal-question").textContent = q.question;
  $("gk-modal-answer").textContent = q.answer;
  $("gk-modal-explain").textContent = q.explain;
  $("gk-modal-answer-box").classList.add("hidden");

  const opts = $("gk-modal-options");
  opts.innerHTML = q.options
    .map((opt, i) => `<div class="gk-option-pill">${String.fromCharCode(65 + i)}. ${escapeHTML(opt)}</div>`)
    .join("");
  opts.classList.add("hidden");

  const timerEl = $("gk-modal-timer");
  timerEl.textContent = "25s";
  timerEl.classList.remove("urgent");

  renderAwardButtons("gk-award-buttons", (team) => {
    awardPoints(team.id, q.points, category);
    closeGKModal();
  });

  $("gk-modal").classList.remove("hidden");
  const endsAt = startSharedRoundTimer(25);
  broadcastState();
  state.gkTimerId = setInterval(() => {
    state.gkTimeLeft = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    timerEl.textContent = `${state.gkTimeLeft}s`;
    if (state.gkTimeLeft <= 5 && state.gkTimeLeft > 0) {
      timerEl.classList.add("urgent");
      SFX.tick();
    }
    if (state.gkTimeLeft <= 0) {
      stopAllTimers();
      SFX.timeUp();
      timerEl.textContent = "TIME!";
    }
  }, 1000);
}

function closeGKModal() {
  stopAllTimers();
  if (state.gkCurrentCell) {
    state.gkUsed.add(state.gkCurrentCell.key);
    state.gkCurrentCell = null;
    state.gkTurnTeamIdx = (state.gkTurnTeamIdx + 1) % state.teams.length;
    saveGameState();
  }
  $("gk-modal").classList.add("hidden");
  renderGKBoard();
  broadcastState();
}

/* ---------- Screen 8: Winner Podium ---------- */
function showPodium() {
  const sorted = [...state.teams].sort((a, b) => b.score - a.score);
  const topScore = sorted[0].score;
  const winners = sorted.filter((t) => t.score === topScore);

  $("podium-winner-title").textContent =
    winners.length > 1
      ? `It's a Tie: ${winners.map((w) => w.name).join(" & ")}!`
      : `${winners[0].name} Wins Game Night!`;

  $("podium-standings").innerHTML = sorted
    .map(
      (t, i) => `
      <div class="standing-row" style="--team-color:${t.color}">
        <span>#${i + 1} ${escapeHTML(t.name)} (${t.players} players)</span>
        <span>${t.score} PTS</span>
      </div>`
    )
    .join("");

  SFX.award();
  showScreen("screen-podium");
}

function restartGameNight() {
  if (!window.confirm("Restart game night? This will clear scores and round progress but keep your teams.")) return;

  stopAllTimers();
  unlockBuzzer();
  state.teams.forEach((team) => (team.score = 0));
  state.gkUsed.clear();
  state.gkTurnTeamIdx = 0;
  state.gkCurrentCell = null;
  state.gkTimeLeft = 25;
  state.feudIndex = 0;
  state.feudRevealed.clear();
  state.feudStrikes = 0;
  state.feudPot = 0;
  state.brandIndex = 0;
  state.brandHintUsed = false;
  state.brandTimeLeft = 20;
  state.landmarkIndex = 0;
  state.landmarkTimeLeft = 25;
  state.lyricsIndex = 0;
  spotlightHistory.clear();
  $("gk-modal").classList.add("hidden");
  $("strike-overlay").classList.add("hidden");
  clearGameState();
  saveGameState();
  renderScoreboard();
  showScreen("screen-hub");
  showToast("Game night restarted. Your teams are ready!");
}

/* ---------- Global Event Wiring & Initialization ---------- */
function bindEvents() {
  // Header controls
  $("btn-home").addEventListener("click", () => showScreen("screen-hub"));
  $("btn-setup").addEventListener("click", () => {
    renderTeamsEditor();
    showScreen("screen-setup");
  });
  $("btn-sound").addEventListener("click", (e) => {
    state.soundEnabled = !state.soundEnabled;
    e.target.textContent = `Sound: ${state.soundEnabled ? "ON" : "OFF"}`;
  });
  $("btn-fullscreen").addEventListener("click", () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  });
  $("btn-restart-night").addEventListener("click", restartGameNight);
  $("btn-close-room").addEventListener("click", closeGameRoom);

  // Lobby setup
  $("btn-add-team").addEventListener("click", () => {
    if (state.teams.length >= MAX_TEAMS) return;
    const color = TEAM_PALETTE[state.teams.length % TEAM_PALETTE.length];
    state.teams.push({
      id: state.nextTeamId++,
      name: `Team ${state.teams.length + 1}`,
      players: 0,
      members: [""],
      score: 0,
      color
    });
    renderTeamsEditor();
    renderScoreboard();
    broadcastState();
    saveGameState();
  });

  $("btn-start-night").addEventListener("click", () => {
    SFX.ding();
    showScreen("screen-hub");
  });

  // Game Hub tiles
  document.querySelectorAll(".game-tile").forEach((tile) => {
    tile.addEventListener("click", () => {
      const game = tile.dataset.game;
      if (game === "feud") {
        loadFeudRound(state.feudIndex);
        showScreen("screen-feud");
      } else if (game === "brands") {
        loadBrand(state.brandIndex);
        showScreen("screen-brands");
      } else if (game === "landmarks") {
        loadLandmark(state.landmarkIndex);
        showScreen("screen-landmarks");
      } else if (game === "lyrics") {
        loadLyricsTrack(state.lyricsIndex);
        showScreen("screen-lyrics");
      } else if (game === "gk") {
        renderGKBoard();
        showScreen("screen-gk");
      }
    });
  });

  document.querySelectorAll(".back-to-hub").forEach((btn) => {
    btn.addEventListener("click", () => showScreen("screen-hub"));
  });

  $("btn-show-podium").addEventListener("click", showPodium);
  $("btn-reset-scores").addEventListener("click", restartGameNight);

  // Family Feud controls
  $("btn-feud-strike").addEventListener("click", triggerFeudStrike);
  $("btn-feud-clear-strikes").addEventListener("click", () => {
    state.feudStrikes = 0;
    updateFeudStrikesUI();
  });
  $("btn-feud-reveal-all").addEventListener("click", () => {
    const count = state.data.familyFeud[state.feudIndex].answers.length;
    for (let i = 0; i < count; i++) revealFeudTile(i, false);
  });
  $("btn-feud-prev").addEventListener("click", () => loadFeudRound(state.feudIndex - 1));
  $("btn-feud-next").addEventListener("click", () => loadFeudRound(state.feudIndex + 1));

  // Brands controls
  $("btn-brand-hint").addEventListener("click", () => {
    state.brandHintUsed = true;
    $("brand-hint-text").classList.remove("hidden");
    $("btn-brand-hint").disabled = true;
  });
  $("btn-brand-timer").addEventListener("click", startBrandTimer);
  $("btn-brand-reveal").addEventListener("click", () => {
    stopAllTimers();
    SFX.ding();
    const stage = $("brand-visual-stage");
    stage.classList.add("image-revealed");
    const image = stage.querySelector("img");
    if (image) image.alt = `Brand: ${state.data.brands[state.brandIndex].name}`;
    $("brand-answer-box").classList.remove("hidden");
    broadcastState();
  });
  $("btn-brand-prev").addEventListener("click", () => loadBrand(state.brandIndex - 1));
  $("btn-brand-next").addEventListener("click", () => loadBrand(state.brandIndex + 1));

  // Landmarks controls
  $("btn-landmark-hint").addEventListener("click", () => {
    $("landmark-hint-text").classList.remove("hidden");
  });
  $("btn-landmark-timer").addEventListener("click", startLandmarkTimer);
  $("btn-landmark-reveal").addEventListener("click", () => {
    stopAllTimers();
    SFX.ding();
    const stage = $("landmark-visual-stage");
    stage.classList.add("image-revealed");
    const image = stage.querySelector("img");
    if (image) image.alt = `Landmark: ${state.data.landmarks[state.landmarkIndex].name}`;
    $("landmark-answer-box").classList.remove("hidden");
    broadcastState();
  });
  $("btn-landmark-prev").addEventListener("click", () => loadLandmark(state.landmarkIndex - 1));
  $("btn-landmark-next").addEventListener("click", () => loadLandmark(state.landmarkIndex + 1));

  // SA Lyrics controls
  $("btn-lyrics-reveal").addEventListener("click", () => {
    SFX.ding();
    $("lyrics-answer-wrap").classList.remove("hidden");
  });
  $("btn-lyrics-prev").addEventListener("click", () => loadLyricsTrack(state.lyricsIndex - 1));
  $("btn-lyrics-next").addEventListener("click", () => loadLyricsTrack(state.lyricsIndex + 1));

  // General Knowledge controls
  $("btn-gk-reset").addEventListener("click", () => {
    state.gkUsed.clear();
    saveGameState();
    renderGKBoard();
    showToast("General Knowledge board reset.");
  });
  $("btn-gk-toggle-options").addEventListener("click", () => {
    $("gk-modal-options").classList.toggle("hidden");
  });
  $("btn-gk-reveal").addEventListener("click", () => {
    stopAllTimers();
    SFX.ding();
    $("gk-modal-answer-box").classList.remove("hidden");
  });
  $("btn-gk-close").addEventListener("click", closeGKModal);

  // TV Remote / Keyboard Shortcuts
  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT") return;

    if (e.key.toLowerCase() === "f") {
      $("btn-fullscreen").click();
    } else if (e.key === "Escape") {
      if (!$("gk-modal").classList.contains("hidden")) {
        closeGKModal();
      } else if (state.activeScreen !== "screen-setup") {
        showScreen("screen-hub");
      }
    } else if (e.key.toLowerCase() === "r") {
      resetBuzzer();
    } else if (state.activeScreen === "screen-feud") {
      if (e.key >= "1" && e.key <= "6") revealFeudTile(Number(e.key) - 1, true);
      if (e.key.toLowerCase() === "x") triggerFeudStrike();
    }
  });
}

async function initApp() {
  try {
    const requestedRoomId = new URLSearchParams(location.search).get("room");
    if (requestedRoomId) {
      const sessionResponse = await fetch(`/api/sessions/${encodeURIComponent(requestedRoomId)}`);
      if (!sessionResponse.ok) throw new Error("This game session has expired. Start a new game from the TV screen.");
      gameRoomId = requestedRoomId;
    } else {
      const sessionResponse = await fetch("/api/sessions", { method: "POST" });
      if (!sessionResponse.ok) {
        const result = await sessionResponse.json();
        throw new Error(result.error || `Could not create a game session (HTTP ${sessionResponse.status})`);
      }
      const session = await sessionResponse.json();
      if (typeof session.roomId !== "string") throw new Error("The server returned an invalid game session.");
      gameRoomId = session.roomId;
      const url = new URL(location.href);
      url.searchParams.set("room", gameRoomId);
      history.replaceState(null, "", url);
    }
    $("room-id-label").textContent = gameRoomId;

    const res = await fetch("/data/data.json");
    if (!res.ok) throw new Error("Failed to load data.json");
    state.data = await res.json();

    $("meta-feud").textContent = `${state.data.familyFeud.length} Rounds`;
    $("meta-brands").textContent = `${state.data.brands.length} Brands`;
    $("meta-landmarks").textContent = `${state.data.landmarks.length} Landmarks`;
    $("meta-lyrics").textContent = `${state.data.saLyrics.length} Tracks`;
    const totalGK = state.data.generalKnowledge.reduce((sum, c) => sum + c.questions.length, 0);
    $("meta-gk").textContent = `${totalGK} Questions`;

    const restored = loadGameState();
    renderTeamsEditor();
    renderScoreboard();
    bindEvents();
    loadHostQR();
    connectTVSocket();
    if (restored) showToast("Previous game session restored!");
  } catch (err) {
    document.body.innerHTML = `
      <div style="padding:3rem;text-align:center;color:#fff;font-family:sans-serif;">
        <h1>Could not start game night</h1>
        <p style="margin-top:1rem;color:#94a3b8;">
          ${escapeHTML(err.message || "Check that the server is running, then refresh this page.")}
        </p>
      </div>`;
    console.error(err);
  }
}

/* ---------- Host Remote Sync (server.js WebSocket relay) ---------- */
let tvSocket = null;
let tvReconnectTimer = null;
let broadcastStateTimer = null;
const tvSocketMessageSubscribers = new Set();

function onTVSocketMessage(handler) {
  tvSocketMessageSubscribers.add(handler);
  if (tvSocket && (tvSocket.readyState === WebSocket.OPEN || tvSocket.readyState === WebSocket.CONNECTING)) {
    tvSocket.addEventListener("message", handler);
  }
  return () => tvSocketMessageSubscribers.delete(handler);
}

function getHostContext() {
  if (!state.data) return null;
  if (state.activeScreen === "screen-feud") {
    const round = state.data.familyFeud[state.feudIndex];
    return { roundNum: state.feudIndex + 1, pot: state.feudPot, strikes: state.feudStrikes, question: round.question, answers: round.answers, revealed: [...state.feudRevealed] };
  }
  if (state.activeScreen === "screen-brands") {
    const item = state.data.brands[state.brandIndex];
    return { ...item, revealedOnTV: !$("brand-answer-box").classList.contains("hidden") };
  }
  if (state.activeScreen === "screen-landmarks") {
    const item = state.data.landmarks[state.landmarkIndex];
    return { ...item, revealedOnTV: !$("landmark-answer-box").classList.contains("hidden") };
  }
  if (state.activeScreen === "screen-lyrics") {
    const item = state.data.saLyrics[state.lyricsIndex];
    return { ...item, revealedOnTV: !$("lyrics-answer-wrap").classList.contains("hidden") };
  }
  if (state.activeScreen === "screen-gk") {
    const current = state.gkCurrentCell;
    return {
      categories: state.data.generalKnowledge.map(({ category, questions }) => ({ category, questions })),
      used: [...state.gkUsed],
      currentTeam: state.teams[state.gkTurnTeamIdx]?.name,
      question: current ? { category: current.category, ...current.question } : null,
      revealedOnTV: !$("gk-modal-answer-box").classList.contains("hidden")
    };
  }
  return null;
}

function broadcastState(immediate = false) {
  sendTVStateSync({
    activeScreen: state.activeScreen,
    teams: state.teams,
    context: getHostContext(),
    buzzerLock: state.buzzerLock,
    timerEndsAt: state.timerEndsAt
  }, immediate);
}

function sendTVStateSync(payload, immediate = false) {
  clearTimeout(broadcastStateTimer);
  broadcastStateTimer = null;
  const sendState = () => {
    broadcastStateTimer = null;
    if (!state.data || !tvSocket || tvSocket.readyState !== WebSocket.OPEN) return;
    tvSocket.send(JSON.stringify({
      type: "STATE_SYNC",
      payload
    }));
  };
  if (!immediate) {
    broadcastStateTimer = setTimeout(sendState, 220);
    return;
  }
  sendState();
}

function handleHostCommand(message) {
  const { type, payload = {} } = message;
  switch (type) {
    case "REQUEST_SYNC":
      broadcastState(true);
      break;
    case "NAV_HUB":
      showScreen("screen-hub");
      break;
    case "SHOW_PODIUM":
      showPodium();
      break;
    case "AWARD_POINTS":
      awardPoints(Number(payload.teamId), Number(payload.points), "Host Award");
      break;
    case "LAUNCH_GAME": {
      const tile = document.querySelector(`.game-tile[data-game="${payload.game}"]`);
      if (tile) tile.click();
      break;
    }
    case "FEUD_REVEAL":
      revealFeudTile(Number(payload.idx), true);
      break;
    case "FEUD_STRIKE":
      triggerFeudStrike();
      break;
    case "FEUD_NEXT":
      loadFeudRound(state.feudIndex + 1);
      break;
    case "BRAND_TIMER":
      startBrandTimer();
      break;
    case "BRAND_REVEAL":
      $("btn-brand-reveal").click();
      break;
    case "BRAND_NEXT":
      loadBrand(state.brandIndex + 1);
      break;
    case "LANDMARK_TIMER":
      startLandmarkTimer();
      break;
    case "LANDMARK_REVEAL":
      $("btn-landmark-reveal").click();
      break;
    case "LANDMARK_NEXT":
      loadLandmark(state.landmarkIndex + 1);
      break;
    case "LYRICS_REVEAL":
      $("btn-lyrics-reveal").click();
      break;
    case "LYRICS_NEXT":
      loadLyricsTrack(state.lyricsIndex + 1);
      break;
    case "GK_OPEN": {
      const col = Number(payload.col), row = Number(payload.row);
      const category = state.data.generalKnowledge[col];
      const question = category?.questions[row];
      if (question && !state.gkUsed.has(`${col}-${row}`)) openGKModal(col, row, category.category, question);
      break;
    }
    case "GK_REVEAL":
      $("btn-gk-reveal").click();
      break;
    case "GK_TOGGLE_OPTIONS":
      $("btn-gk-toggle-options").click();
      break;
    case "GK_AWARD": {
      if (!state.gkCurrentCell) break;
      const team = state.teams.find((item) => item.id === Number(payload.teamId));
      if (team) awardPoints(team.id, state.gkCurrentCell.points, state.gkCurrentCell.category);
      closeGKModal();
      break;
    }
    case "GK_SKIP":
      closeGKModal();
      break;
    case "BUZZ_IN":
      if (!state.buzzerLock && state.teams.some((team) => team.id === Number(payload.teamId))) {
        const team = state.teams.find((item) => item.id === Number(payload.teamId));
        lockBuzzer({ teamId: team.id, teamName: team.name, color: team.color });
      }
      break;
    case "BUZZER_RESET":
      unlockBuzzer();
      break;
  }
  broadcastState();
}

function connectTVSocket() {
  if (gameRoomEnded) return;
  if (!(location.protocol === "http:" || location.protocol === "https:") || !("WebSocket" in window)) return;
  if (tvSocket && (tvSocket.readyState === WebSocket.OPEN || tvSocket.readyState === WebSocket.CONNECTING)) return;
  const socket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}?room=${encodeURIComponent(gameRoomId)}`);
  tvSocket = socket;
  tvSocketMessageSubscribers.forEach((handler) => socket.addEventListener("message", handler));
  socket.addEventListener("open", () => broadcastState(true));
  socket.addEventListener("message", (event) => {
    try {
      const message = JSON.parse(event.data);
      if (message?.type === "BUZZER_LOCKED") {
        lockBuzzer(message.payload);
      } else if (message?.type === "BUZZER_UNLOCKED") {
        unlockBuzzer(false);
      } else if (message?.type === "ROOM_CLOSED" || message?.type === "ROOM_EXPIRED") {
        showGameRoomEnded(message.payload?.message || "This game room is no longer available.");
      } else if (message?.type === "RATE_LIMITED") {
        showToast("Too many rapid updates. Please slow down.");
      } else if (message?.type !== "STATE_SYNC") {
        handleHostCommand(message);
      }
    } catch (error) {
      console.error("Invalid host remote message:", error);
    }
  });
  socket.addEventListener("close", () => {
    if (tvSocket !== socket) return;
    tvSocket = null;
    if (gameRoomEnded) return;
    clearTimeout(tvReconnectTimer);
    tvReconnectTimer = setTimeout(connectTVSocket, 2000);
  });
  socket.addEventListener("error", () => socket.close());
}

async function loadHostQR() {
  try {
    const endpoints = [
      { endpoint: `/api/host-qr?room=${encodeURIComponent(gameRoomId)}`, image: "host-qr-img", url: "host-qr-url", box: "host-qr-box" },
      { endpoint: `/api/buzzer-qr?room=${encodeURIComponent(gameRoomId)}`, image: "buzzer-qr-img", url: "buzzer-qr-url", box: "buzzer-qr-box" }
    ];
    const results = await Promise.all(endpoints.map(async ({ endpoint, ...targets }) => {
      const response = await fetch(endpoint);
      if (!response.ok) throw new Error(`${endpoint} returned HTTP ${response.status}`);
      return { targets, data: await response.json() };
    }));
    results.forEach(({ targets, data }) => {
      $(targets.image).src = data.qrDataUrl;
      $(targets.url).textContent = data.url;
      $(targets.box).classList.remove("hidden");
    });
  } catch (error) {
    console.error("Could not load Host Remote and player buzzer QR codes:", error);
  }
}

function publishBuzzerMessage(type, payload = {}) {
  if (tvSocket?.readyState === WebSocket.OPEN) {
    tvSocket.send(JSON.stringify({ type, payload }));
  }
}

function startSharedRoundTimer(seconds) {
  state.timerEndsAt = Date.now() + seconds * 1000;
  publishBuzzerMessage("TIMER_START", { endsAt: state.timerEndsAt });
  return state.timerEndsAt;
}

function stopSharedRoundTimer() {
  if (!Number.isFinite(state.timerEndsAt)) return;
  state.timerEndsAt = null;
  publishBuzzerMessage("TIMER_STOP");
}

function lockBuzzer(payload) {
  if (!payload || state.buzzerLock) return;
  state.buzzerLock = {
    teamId: Number(payload.teamId),
    teamName: String(payload.teamName || "A team"),
    playerName: String(payload.playerName || ""),
    memberIndex: Number.isInteger(payload.memberIndex) ? payload.memberIndex : null,
    color: String(payload.color || "#fbbf24")
  };
  $("buzzer-banner").style.setProperty("--team-color", state.buzzerLock.color);
  $("buzzer-winner-name").textContent = state.buzzerLock.playerName
    ? `${state.buzzerLock.teamName} — ${state.buzzerLock.playerName}`
    : state.buzzerLock.teamName;
  $("buzzer-banner").classList.remove("hidden");
  SFX.buzz();
  publishBuzzerMessage("BUZZER_LOCKED", state.buzzerLock);
  broadcastState();
}

function unlockBuzzer(announce = true) {
  if (!state.buzzerLock) return;
  state.buzzerLock = null;
  $("buzzer-banner").classList.add("hidden");
  if (announce) publishBuzzerMessage("BUZZER_UNLOCKED");
  broadcastState();
}

function resetBuzzer() {
  unlockBuzzer();
}

$("btn-reset-buzzer")?.addEventListener("click", resetBuzzer);

const originalShowScreen = showScreen;
showScreen = (screenId) => {
  originalShowScreen(screenId);
  broadcastState();
};

/* ---------- Auto-Save & Restore (localStorage) ---------- */
const LEGACY_STORAGE_KEY = "family_tv_trivia_state_v1";
let saveGameStateTimer = null;

function getStorageKey() {
  return `${LEGACY_STORAGE_KEY}_${gameRoomId || "default"}`;
}

function saveGameState() {
  clearTimeout(saveGameStateTimer);
  saveGameStateTimer = setTimeout(() => {
    saveGameStateTimer = null;
    persistGameState();
  }, 300);
}

function persistGameState() {
  try {
    const snapshot = {
      teams: state.teams,
      nextTeamId: state.nextTeamId,
      gkUsed: [...state.gkUsed],
      gkTurnTeamIdx: state.gkTurnTeamIdx,
      feudIndex: state.feudIndex,
      brandIndex: state.brandIndex,
      landmarkIndex: state.landmarkIndex,
      lyricsIndex: state.lyricsIndex
    };
    localStorage.setItem(getStorageKey(), JSON.stringify(snapshot));
  } catch (err) {
    console.warn("Could not save to localStorage:", err);
  }
}

window.addEventListener("pagehide", () => {
  if (!saveGameStateTimer) return;
  clearTimeout(saveGameStateTimer);
  saveGameStateTimer = null;
  persistGameState();
});

function loadGameState() {
  try {
    const storageKey = getStorageKey();
    let raw = localStorage.getItem(storageKey);
    if (!raw && gameRoomId) {
      raw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (raw) {
        localStorage.setItem(storageKey, raw);
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
    }
    if (!raw) return false;
    const saved = JSON.parse(raw);

    if (Array.isArray(saved.teams) && saved.teams.length >= MIN_TEAMS && saved.teams.length <= MAX_TEAMS) {
      const ids = new Set();
      const restoredTeams = saved.teams.map((team, index) => {
        const id = Number(team.id);
        if (!Number.isSafeInteger(id) || id <= 0 || ids.has(id)) throw new Error("Saved teams contain invalid or duplicate IDs");
        ids.add(id);
        const members = Array.isArray(team.members)
          ? team.members.map((name) => String(name || "").trim()).slice(0, MAX_TEAM_MEMBERS)
          : [];
        if (members.length === 0) members.push("");
        const players = members.filter(Boolean).length;
        return {
          id,
          name: String(team.name || `Team ${index + 1}`).slice(0, 22),
          players,
          members,
          score: Math.max(0, Number.isFinite(Number(team.score)) ? Number(team.score) : 0),
          color: TEAM_PALETTE[index]
        };
      });
      state.teams = restoredTeams;
      state.nextTeamId = Math.max(
        Number.isSafeInteger(saved.nextTeamId) ? saved.nextTeamId : 0,
        ...state.teams.map((team) => team.id + 1)
      );
    }
    if (Array.isArray(saved.gkUsed)) {
      state.gkUsed = new Set(saved.gkUsed);
    }
    state.gkTurnTeamIdx = Number.isInteger(saved.gkTurnTeamIdx) && saved.gkTurnTeamIdx >= 0
      ? saved.gkTurnTeamIdx % state.teams.length
      : 0;
    state.feudIndex = Number.isInteger(saved.feudIndex) && saved.feudIndex >= 0 && saved.feudIndex < state.data.familyFeud.length ? saved.feudIndex : 0;
    state.brandIndex = Number.isInteger(saved.brandIndex) && saved.brandIndex >= 0 && saved.brandIndex < state.data.brands.length ? saved.brandIndex : 0;
    state.landmarkIndex = Number.isInteger(saved.landmarkIndex) && saved.landmarkIndex >= 0 && saved.landmarkIndex < state.data.landmarks.length ? saved.landmarkIndex : 0;
    state.lyricsIndex = Number.isInteger(saved.lyricsIndex) && saved.lyricsIndex >= 0 && saved.lyricsIndex < state.data.saLyrics.length ? saved.lyricsIndex : 0;
    return true;
  } catch (err) {
    console.warn("Could not restore from localStorage:", err);
    return false;
  }
}

function clearGameState() {
  try {
    localStorage.removeItem(getStorageKey());
  } catch (err) {
    console.warn("Could not clear saved game state:", err);
  }
}

const spotlightHistory = new Map();

function getTeamMemberList(team) {
  const namedMembers = Array.isArray(team.members)
    ? team.members.map((name) => String(name || "").trim()).filter(Boolean).slice(0, MAX_TEAM_MEMBERS)
    : [];
  return namedMembers.length ? namedMembers : [`${team.name} Player 1`];
}

function pickIndividualFromTeam(team) {
  const roster = getTeamMemberList(team);
  let used = spotlightHistory.get(team.id) || [];
  let pool = roster.filter((name) => !used.includes(name));
  if (pool.length === 0) {
    used = [];
    pool = [...roster];
  }
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  used.push(chosen);
  spotlightHistory.set(team.id, used);
  return { teamId: team.id, teamName: team.name, color: team.color, playerName: chosen };
}

function pickCrossTeamPair() {
  const shuffled = [...state.teams];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const otherIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[otherIndex]] = [shuffled[otherIndex], shuffled[index]];
  }
  return shuffled.slice(0, 2).map((team) => pickIndividualFromTeam(team));
}

initApp();
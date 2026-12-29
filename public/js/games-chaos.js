/* ==========================================================================
   CHAOS, 2K, EDUCATIONAL, NUMBERS & BONDING PACK (games-chaos.js)
   ========================================================================== */

const CHAOS_TILES = [
  { game: "fetch-sprint", cls: "tile-feud", tag: "RUNNING • SOLO DUEL", title: "FETCH! House Sprint", desc: "Targeted runners sprint through the house to bring back chaotic items in 20s!", meta: "14 Sprints" },
  { game: "mic-drop", cls: "tile-lyrics", tag: "SINGING • 12S BOMB", title: "MIC DROP: 2K Sing-Off", desc: "Belt a real song lyric with the trigger word before the 12-second bomb blows!", meta: "16 Words" },
  { game: "rage-bait", cls: "tile-brands", tag: "SHOUTING • HOT SEAT", title: "Rage Bait Court", desc: "One targeted player must defend a toxic 2K hot take for 30s while rivals grill them.", meta: "14 Takes" },
  { game: "number-panic", cls: "tile-gk", tag: "NUMBERS • PRESSURE", title: "Number Panic", desc: "25s mental math while rivals shout distractions, plus closest-number stats!", meta: "16 Rounds" },
  { game: "brain-cell", cls: "tile-landmarks", tag: "2K MEETS EDUCATION", title: "Brain Rot vs. Brain Cell", desc: "Real finance, tech, science & SA history—with a solo Double-or-Lose gamble!", meta: "14 Questions" },
  { game: "vibe-check", cls: "tile-feud", tag: "ALLIANCE • BONDING", title: "Vibe Check: Make a Friend", desc: "Pairs 2 rivals from different teams—succeed together and BOTH teams win +100 pts!", meta: "12 Missions" }
];

const chaosState = {
  data: null,
  timerId: null,
  timeLeft: 0,
  targets: [], // current spotlighted individuals
  fetchIdx: 0,
  micIdx: 0,
  rageIdx: 0,
  numIdx: 0,
  brainIdx: 0,
  brainDoubleRisk: false,
  vibeIdx: 0
};

function stopChaosTimer() {
  clearInterval(chaosState.timerId);
  chaosState.timerId = null;
  stopSharedRoundTimer();
}

function startChaosTimer(elId, seconds, urgentAt = 5) {
  stopChaosTimer();
  const endsAt = startSharedRoundTimer(seconds);
  chaosState.timeLeft = seconds;
  const el = $(elId);
  el.textContent = `${seconds}s`;
  el.classList.remove("urgent");

  chaosState.timerId = setInterval(() => {
    chaosState.timeLeft = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    el.textContent = `${chaosState.timeLeft}s`;
    if (chaosState.timeLeft <= urgentAt && chaosState.timeLeft > 0) {
      el.classList.add("urgent");
      SFX.tick();
    }
    if (chaosState.timeLeft <= 0) {
      stopChaosTimer();
      SFX.timeUp();
      el.textContent = "BOOM!";
    }
  }, 1000);
}

/* ---------- Individual Target Roulette Banner ---------- */
function spinTargets(containerId, mode = "one-per-team", labels = []) {
  const box = $(containerId);
  if (!box) return;
  SFX.tick();

  let picks = [];
  if (mode === "one-per-team") {
    picks = state.teams.map((t) => pickIndividualFromTeam(t));
  } else if (mode === "two-rivals") {
    picks = pickCrossTeamPair();
  } else if (mode === "single-solo") {
    const team = state.teams[Math.floor(Math.random() * state.teams.length)];
    picks = [pickIndividualFromTeam(team)];
  }
  chaosState.targets = picks;

  box.classList.add("roulette-flash");
  setTimeout(() => box.classList.remove("roulette-flash"), 350);

  box.innerHTML = picks
    .map((p, i) => `
      <div class="target-chip" style="--team-color:${escapeHTML(p.color)}">
        <span class="target-role">${escapeHTML(labels[i] || p.teamName)}</span>
        <strong>${escapeHTML(p.playerName)}</strong>
        <small>${escapeHTML(p.teamName)}</small>
      </div>`)
    .join("");
  SFX.ding();
  broadcastState();
}

/* ---------- 1. FETCH! (House Sprint) ---------- */
function loadFetchSprint(idx) {
  stopChaosTimer();
  const list = chaosState.data.fetchSprint;
  chaosState.fetchIdx = (idx + list.length) % list.length;
  const item = list[chaosState.fetchIdx];

  $("fetch-progress").textContent = `Sprint ${chaosState.fetchIdx + 1} of ${list.length}`;
  $("fetch-timer").textContent = "20s";
  $("fetch-timer").classList.remove("urgent");
  $("fetch-item").textContent = item.item;
  $("fetch-twist").textContent = item.twist;

  spinTargets("fetch-targets", "one-per-team");
  renderAwardButtons("fetch-award-buttons", (team) => awardPoints(team.id, 150, "FETCH! Winner"));
}

/* ---------- 2. MIC DROP: 2K Sing-Off ---------- */
function loadMicDrop(idx) {
  stopChaosTimer();
  const list = chaosState.data.micDrop;
  chaosState.micIdx = (idx + list.length) % list.length;
  const item = list[chaosState.micIdx];

  $("mic-progress").textContent = `Word ${chaosState.micIdx + 1} of ${list.length}`;
  $("mic-timer").textContent = "12s";
  $("mic-timer").classList.remove("urgent");
  $("mic-word").textContent = item.word;
  $("mic-vibe").textContent = `${item.vibe} • ${item.example}`;

  spinTargets("mic-targets", "two-rivals", ["DUELIST A", "DUELIST B"]);
  renderAwardButtons("mic-award-buttons", (team) => awardPoints(team.id, 150, `Mic Drop (${item.word})`));
}

/* ---------- 3. RAGE BAIT COURT ---------- */
function loadRageBait(idx) {
  stopChaosTimer();
  const list = chaosState.data.rageBait;
  chaosState.rageIdx = (idx + list.length) % list.length;
  const item = list[chaosState.rageIdx];

  $("rage-progress").textContent = `Case ${chaosState.rageIdx + 1} of ${list.length}`;
  $("rage-timer").textContent = "30s";
  $("rage-timer").classList.remove("urgent");
  $("rage-role").textContent = item.role;
  $("rage-take").textContent = `“${item.take}”`;

  spinTargets("rage-targets", "two-rivals", ["DEFENDER (MUST AGREE)", "CROSS-EXAMINER"]);
  renderAwardButtons("rage-award-buttons", (team) => {
    const rageBonus = $("chk-rage-yell").checked ? 50 : 0;
    awardPoints(team.id, 150 + rageBonus, "Rage Bait Court");
  });
  $("chk-rage-yell").checked = false;
}

/* ---------- 4. NUMBER PANIC ---------- */
function loadNumberPanic(idx) {
  stopChaosTimer();
  const list = chaosState.data.numberPanic;
  chaosState.numIdx = (idx + list.length) % list.length;
  const item = list[chaosState.numIdx];

  $("num-progress").textContent = `Round ${chaosState.numIdx + 1} of ${list.length}`;
  $("num-submode").textContent = item.submode;
  $("num-timer").textContent = "25s";
  $("num-timer").classList.remove("urgent");
  $("num-question").textContent = item.question;
  $("num-answer-val").textContent = item.answer;
  $("num-answer-explain").textContent = item.explain;
  $("num-answer-box").classList.add("hidden");

  spinTargets("num-targets", "single-solo", ["SOLO HOT SEAT"]);
  renderAwardButtons("num-award-buttons", (team) => awardPoints(team.id, 150, "Number Panic"));
}

/* ---------- 5. BRAIN ROT vs. BRAIN CELL ---------- */
function loadBrainCell(idx) {
  const list = chaosState.data.brainCell;
  chaosState.brainIdx = (idx + list.length) % list.length;
  chaosState.brainDoubleRisk = false;
  const item = list[chaosState.brainIdx];

  $("brain-progress").textContent = `Question ${chaosState.brainIdx + 1} of ${list.length}`;
  $("brain-tag").textContent = item.tag;
  $("brain-question").textContent = item.question;
  $("brain-answer-val").textContent = item.answer;
  $("brain-answer-explain").textContent = item.explain;
  $("brain-answer-box").classList.add("hidden");
  $("chk-brain-risk").checked = false;

  spinTargets("brain-targets", "single-solo", ["SOLO DECISION MAKER"]);
  renderAwardButtons("brain-award-buttons", (team) => {
    const pts = $("chk-brain-risk").checked ? 250 : 150;
    awardPoints(team.id, pts, item.tag);
  });
}

/* ---------- 6. VIBE CHECK: Make a Friend ---------- */
function loadVibeCheck(idx) {
  stopChaosTimer();
  const list = chaosState.data.vibeCheck;
  chaosState.vibeIdx = (idx + list.length) % list.length;
  const item = list[chaosState.vibeIdx];

  $("vibe-progress").textContent = `Mission ${chaosState.vibeIdx + 1} of ${list.length}`;
  $("vibe-timer").textContent = "25s";
  $("vibe-timer").classList.remove("urgent");
  $("vibe-mission").textContent = item.mission;
  $("vibe-prompt").textContent = item.prompt;

  spinTargets("vibe-targets", "two-rivals", ["ALLY 1", "ALLY 2"]);
}

function awardVibeAlliance() {
  const uniqueTeamIds = [...new Set(chaosState.targets.map((t) => t.teamId))];
  if (!uniqueTeamIds.length) return showToast("Spin two allies first!");
  uniqueTeamIds.forEach((id) => awardPoints(id, 100, "Vibe Alliance"));
  showToast("ALLIANCE LOCKED! +100 pts to BOTH teams!");
}

/* ---------- Wiring & Integration with games-extra.js ---------- */
function setupChaosGames() {
  // 1. Merge instructions into extraState so universal Instructions Screen works for all 19 games
  Object.assign(extraState.data.instructions, chaosState.data.instructions);

  // 2. Append 6 new tiles into .game-grid (auto-intercepted by games-extra.js!)
  const grid = document.querySelector(".game-grid");
  CHAOS_TILES.forEach((t) => {
    if (grid.querySelector(`.game-tile[data-game="${t.game}"]`)) return;
    const el = document.createElement("article");
    el.className = `game-tile ${t.cls}`;
    el.dataset.game = t.game;
    el.innerHTML = `
      <div class="tile-tag">${escapeHTML(t.tag)}</div>
      <h3>${escapeHTML(t.title)}</h3>
      <p>${escapeHTML(t.desc)}</p>
      <span class="tile-meta">${escapeHTML(t.meta)}</span>`;
    grid.appendChild(el);
  });

  // 3. Extend launchGameDirectly
  const prevLaunch = launchGameDirectly;
  launchGameDirectly = (gameKey) => {
    const routes = {
      "fetch-sprint": () => { loadFetchSprint(chaosState.fetchIdx); showScreen("screen-fetch-sprint"); },
      "mic-drop": () => { loadMicDrop(chaosState.micIdx); showScreen("screen-mic-drop"); },
      "rage-bait": () => { loadRageBait(chaosState.rageIdx); showScreen("screen-rage-bait"); },
      "number-panic": () => { loadNumberPanic(chaosState.numIdx); showScreen("screen-number-panic"); },
      "brain-cell": () => { loadBrainCell(chaosState.brainIdx); showScreen("screen-brain-cell"); },
      "vibe-check": () => { loadVibeCheck(chaosState.vibeIdx); showScreen("screen-vibe-check"); }
    };
    if (routes[gameKey]) {
      extraState.currentGameKey = gameKey;
      extraState.pendingGame = gameKey;
      sendPartyMsg("PARTY_MODE", { mode: "buzzer" });
      routes[gameKey]();
    } else {
      prevLaunch(gameKey);
    }
  };

  // 4. Stop chaos timers on screen switch
  const prevShowScreen = showScreen;
  showScreen = (screenId) => {
    stopChaosTimer();
    prevShowScreen(screenId);
  };

  // 5. Bind all new screen controls
  $("btn-fetch-spin").addEventListener("click", () => spinTargets("fetch-targets", "one-per-team"));
  $("btn-fetch-timer").addEventListener("click", () => startChaosTimer("fetch-timer", 20));
  $("btn-fetch-prev").addEventListener("click", () => loadFetchSprint(chaosState.fetchIdx - 1));
  $("btn-fetch-next").addEventListener("click", () => loadFetchSprint(chaosState.fetchIdx + 1));

  $("btn-mic-spin").addEventListener("click", () => spinTargets("mic-targets", "two-rivals", ["DUELIST A", "DUELIST B"]));
  $("btn-mic-timer").addEventListener("click", () => startChaosTimer("mic-timer", 12, 4));
  $("btn-mic-prev").addEventListener("click", () => loadMicDrop(chaosState.micIdx - 1));
  $("btn-mic-next").addEventListener("click", () => loadMicDrop(chaosState.micIdx + 1));

  $("btn-rage-spin").addEventListener("click", () => spinTargets("rage-targets", "two-rivals", ["DEFENDER (MUST AGREE)", "CROSS-EXAMINER"]));
  $("btn-rage-timer").addEventListener("click", () => startChaosTimer("rage-timer", 30));
  $("btn-rage-prev").addEventListener("click", () => loadRageBait(chaosState.rageIdx - 1));
  $("btn-rage-next").addEventListener("click", () => loadRageBait(chaosState.rageIdx + 1));

  $("btn-num-spin").addEventListener("click", () => spinTargets("num-targets", "single-solo", ["SOLO HOT SEAT"]));
  $("btn-num-timer").addEventListener("click", () => startChaosTimer("num-timer", 25, 3));
  $("btn-num-reveal").addEventListener("click", () => { stopChaosTimer(); SFX.ding(); $("num-answer-box").classList.remove("hidden"); });
  $("btn-num-prev").addEventListener("click", () => loadNumberPanic(chaosState.numIdx - 1));
  $("btn-num-next").addEventListener("click", () => loadNumberPanic(chaosState.numIdx + 1));

  $("btn-brain-spin").addEventListener("click", () => spinTargets("brain-targets", "single-solo", ["SOLO DECISION MAKER"]));
  $("btn-brain-reveal").addEventListener("click", () => { SFX.ding(); $("brain-answer-box").classList.remove("hidden"); });
  $("btn-brain-fail-risk").addEventListener("click", () => {
    const solo = chaosState.targets[0];
    if (!solo) return showToast("Spin a solo player first!");
    awardPoints(solo.teamId, -100, "Failed Double Risk!");
  });
  $("btn-brain-prev").addEventListener("click", () => loadBrainCell(chaosState.brainIdx - 1));
  $("btn-brain-next").addEventListener("click", () => loadBrainCell(chaosState.brainIdx + 1));

  $("btn-vibe-spin").addEventListener("click", () => spinTargets("vibe-targets", "two-rivals", ["ALLY 1", "ALLY 2"]));
  $("btn-vibe-timer").addEventListener("click", () => startChaosTimer("vibe-timer", 25));
  $("btn-vibe-award-both").addEventListener("click", awardVibeAlliance);
  $("btn-vibe-prev").addEventListener("click", () => loadVibeCheck(chaosState.vibeIdx - 1));
  $("btn-vibe-next").addEventListener("click", () => loadVibeCheck(chaosState.vibeIdx + 1));

  document.querySelectorAll("#screen-fetch-sprint .back-to-hub, #screen-mic-drop .back-to-hub, #screen-rage-bait .back-to-hub, #screen-number-panic .back-to-hub, #screen-brain-cell .back-to-hub, #screen-vibe-check .back-to-hub")
    .forEach((btn) => btn.addEventListener("click", () => showScreen("screen-hub")));

  // 6. Extend broadcastState & Host Remote commands
  const chaosScreens = new Set([
    "screen-fetch-sprint", "screen-mic-drop", "screen-rage-bait",
    "screen-number-panic", "screen-brain-cell", "screen-vibe-check"
  ]);
  const prevBroadcast = broadcastState;
  broadcastState = function () {
    if (!chaosScreens.has(state.activeScreen)) return prevBroadcast();
    if (!tvSocket || tvSocket.readyState !== WebSocket.OPEN) return;

    let context = { targets: chaosState.targets };
    if (state.activeScreen === "screen-fetch-sprint") context = { ...context, ...chaosState.data.fetchSprint[chaosState.fetchIdx] };
    else if (state.activeScreen === "screen-mic-drop") context = { ...context, ...chaosState.data.micDrop[chaosState.micIdx] };
    else if (state.activeScreen === "screen-rage-bait") context = { ...context, ...chaosState.data.rageBait[chaosState.rageIdx] };
    else if (state.activeScreen === "screen-number-panic") context = { ...context, ...chaosState.data.numberPanic[chaosState.numIdx] };
    else if (state.activeScreen === "screen-brain-cell") context = { ...context, ...chaosState.data.brainCell[chaosState.brainIdx] };
    else if (state.activeScreen === "screen-vibe-check") context = { ...context, ...chaosState.data.vibeCheck[chaosState.vibeIdx] };

    tvSocket.send(JSON.stringify({
      type: "STATE_SYNC",
      payload: { activeScreen: state.activeScreen, teams: state.teams, context, buzzerLock: state.buzzerLock }
    }));
  };

  onTVSocketMessage((event) => {
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }
    const map = {
      FETCH_SPIN: "btn-fetch-spin", FETCH_TIMER: "btn-fetch-timer", FETCH_PREV: "btn-fetch-prev", FETCH_NEXT: "btn-fetch-next",
      MIC_SPIN: "btn-mic-spin", MIC_TIMER: "btn-mic-timer", MIC_PREV: "btn-mic-prev", MIC_NEXT: "btn-mic-next",
      RAGE_SPIN: "btn-rage-spin", RAGE_TIMER: "btn-rage-timer", RAGE_PREV: "btn-rage-prev", RAGE_NEXT: "btn-rage-next",
      NUM_SPIN: "btn-num-spin", NUM_TIMER: "btn-num-timer", NUM_REVEAL: "btn-num-reveal", NUM_PREV: "btn-num-prev", NUM_NEXT: "btn-num-next",
      BRAIN_SPIN: "btn-brain-spin", BRAIN_REVEAL: "btn-brain-reveal", BRAIN_RISK: "chk-brain-risk", BRAIN_FAIL: "btn-brain-fail-risk", BRAIN_PREV: "btn-brain-prev", BRAIN_NEXT: "btn-brain-next",
      VIBE_SPIN: "btn-vibe-spin", VIBE_TIMER: "btn-vibe-timer", VIBE_BOTH: "btn-vibe-award-both", VIBE_PREV: "btn-vibe-prev", VIBE_NEXT: "btn-vibe-next"
    };
    if (map[msg.type]) {
      $(map[msg.type])?.click();
      broadcastState();
    }
  });
}

function renderChaosTiles() {
  const grid = document.querySelector(".game-grid");
  CHAOS_TILES.forEach((tile) => {
    if (grid.querySelector(`.game-tile[data-game="${tile.game}"]`)) return;
    const element = document.createElement("article");
    element.className = `game-tile ${tile.cls}`;
    element.dataset.game = tile.game;
    element.innerHTML = `
      <div class="tile-tag">${escapeHTML(tile.tag)}</div>
      <h3>${escapeHTML(tile.title)}</h3>
      <p>${escapeHTML(tile.desc)}</p>
      <span class="tile-meta">${escapeHTML(tile.meta)}</span>`;
    grid.appendChild(element);
  });
}

let chaosPackPromise = null;
function ensureChaosPack() {
  if (chaosState.data) return Promise.resolve(true);
  if (chaosPackPromise) return chaosPackPromise;
  chaosPackPromise = (async () => {
    try {
      if (!await ensureExtraGames()) {
        chaosPackPromise = null;
        return false;
      }
      const response = await fetch("/data/games-chaos.json");
      if (!response.ok) throw new Error(`games-chaos.json returned HTTP ${response.status}`);
      chaosState.data = await response.json();
      setupChaosGames();
      return true;
    } catch (error) {
      chaosPackPromise = null;
      console.error("Could not load games-chaos.json:", error);
      showToast("Chaos games could not be loaded. Check games-chaos.json and refresh.");
      return false;
    }
  })();
  return chaosPackPromise;
}

renderChaosTiles();
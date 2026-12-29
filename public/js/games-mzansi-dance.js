/* ==========================================================================
   MZANSI DANCE FLOOR & STEP CHARADES + WEB AUDIO BEAT ENGINE
   ========================================================================== */

const DANCE_TILES = [
  { game: "groove-check", cls: "tile-lyrics", tag: "SA DANCE BATTLE", title: "Groove Check: Mzansi", desc: "Amapiano, Gqom & Lekompo battles with a built-in beat machine and random FREEZE twists!", meta: "16 Moves" },
  { game: "step-charades", cls: "tile-feud", tag: "DANCE CHARADES", title: "Step Charades (SA)", desc: "One dancer acts out an iconic South African move to the beat while their team guesses!", meta: "14 Moves" }
];

const danceState = {
  data: null,
  grooveIdx: 0,
  charadeIdx: 0,
  targets: [],
  timerId: null,
  timeLeft: 20,
  selectedBeat: "amapiano",
  beatPlaying: false
};

/* ---------- Built-in Web Audio Mzansi Beat Machine ---------- */
const MzansiBeat = {
  intervalId: null,
  step: 0,
  style: "amapiano",

  getCtx() {
    SFX.init();
    return SFX.ctx;
  },

  kick(time, startFreq = 135, endFreq = 42, dur = 0.22, gainVal = 0.45) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(startFreq, time);
    osc.frequency.exponentialRampToValueAtTime(endFreq, time + 0.09);
    gain.gain.setValueAtTime(gainVal, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + dur);
  },

  logDrum(time, pitch = 65, dur = 0.26) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(pitch * 2.4, time);
    osc.frequency.exponentialRampToValueAtTime(pitch, time + 0.045);
    gain.gain.setValueAtTime(0.5, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + dur);
  },

  shaker(time, vol = 0.12, dur = 0.05) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 5500;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(time);
  },

  chordStab(time, freqs = [261.6, 311.1, 392.0, 466.2], dur = 0.22) {
    const ctx = this.getCtx();
    if (!ctx) return;
    freqs.forEach((f) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, time);
      gain.gain.setValueAtTime(0.055, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(time);
      osc.stop(time + dur);
    });
  },

  tickStep() {
    if (!state.soundEnabled) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const s = this.step % 16;

    if (this.style === "amapiano") {
      // 113 BPM Amapiano: 4-on-floor kick, crisp shaker, bouncy log drum + jazzy stab
      if (s % 4 === 0) this.kick(now, 120, 45, 0.2, 0.36);
      this.shaker(now, s % 2 === 0 ? 0.06 : 0.14, 0.045);
      if (s === 0 || s === 6 || s === 10 || s === 14) {
        const notes = { 0: 65, 6: 73, 10: 58, 14: 87 };
        this.logDrum(now, notes[s], 0.24);
      }
      if (s === 2 || s === 12) this.chordStab(now, [261.6, 311.1, 392.0, 466.2], 0.28);
    } else if (this.style === "gqom") {
      // 126 BPM Durban Gqom: raw broken kick + dark perc + heavy tom stomp
      if (s === 0 || s === 3 || s === 6 || s === 8 || s === 11 || s === 14) {
        this.kick(now, 155, 38, 0.22, 0.48);
      }
      if (s === 4 || s === 12) this.shaker(now, 0.22, 0.09);
      if (s === 2 || s === 10) this.logDrum(now, 52, 0.18);
    } else {
      // 122 BPM Lekompo / Bacardi Bounce: driving party pulse + bright syncopation
      if (s % 4 === 0 || s === 14) this.kick(now, 140, 48, 0.18, 0.42);
      if (s % 4 === 2) this.shaker(now, 0.18, 0.07);
      if (s === 0 || s === 3 || s === 7 || s === 10 || s === 13) {
        const pitches = { 0: 78, 3: 92, 7: 78, 10: 104, 13: 87 };
        this.logDrum(now, pitches[s], 0.16);
      }
      if (s === 0 || s === 8) this.chordStab(now, [293.7, 349.2, 440.0], 0.16);
    }

    // Pulse visualizers on the beat
    if (s % 4 === 0) {
      document.querySelectorAll(".beat-eq").forEach((eq) => {
        eq.classList.add("beat-hit");
        setTimeout(() => eq.classList.remove("beat-hit"), 110);
      });
    }
    this.step++;
  },

  start(style = "amapiano") {
    this.stop();
    this.style = style;
    this.step = 0;
    const bpm = style === "gqom" ? 126 : style === "lekompo" ? 122 : 113;
    const stepMs = (60 / bpm / 4) * 1000;
    danceState.beatPlaying = true;
    document.querySelectorAll(".beat-eq").forEach((el) => el.classList.add("playing"));
    this.tickStep();
    this.intervalId = setInterval(() => this.tickStep(), stepMs);
  },

  stop() {
    clearInterval(this.intervalId);
    this.intervalId = null;
    danceState.beatPlaying = false;
    document.querySelectorAll(".beat-eq").forEach((el) => el.classList.remove("playing", "beat-hit"));
  }
};

/* ---------- Safe Individual Picker Fallback ---------- */
function pickDanceTargets(mode) {
  if (typeof pickCrossTeamPair === "function" && mode === "two-rivals") return pickCrossTeamPair();
  if (typeof pickIndividualFromTeam === "function") {
    if (mode === "single-solo") {
      const t = state.teams[Math.floor(Math.random() * state.teams.length)];
      return [pickIndividualFromTeam(t)];
    }
    return state.teams.map((t) => pickIndividualFromTeam(t));
  }
  return state.teams.slice(0, mode === "single-solo" ? 1 : 2).map((t) => ({
    teamId: t.id, teamName: t.name, color: t.color, playerName: `${t.name} Dancer`
  }));
}

function renderDanceTargets(containerId, mode, labels = []) {
  const picks = pickDanceTargets(mode);
  danceState.targets = picks;
  const box = $(containerId);
  if (!box) return;
  box.classList.add("roulette-flash");
  setTimeout(() => box.classList.remove("roulette-flash"), 320);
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

function configureDanceExample(buttonId, playerId, item, label) {
  const button = $(buttonId);
  const player = $(playerId);
  player.replaceChildren();
  const videoId = String(item.exampleVideoId || "");
  const seconds = Number(item.exampleVideoSeconds);
  const hasExample = /^[\w-]{11}$/.test(videoId) && Number.isInteger(seconds) && seconds > 0;
  button.hidden = !hasExample;
  button.setAttribute("aria-expanded", "false");
  if (!hasExample) return;
  button.dataset.videoId = videoId;
  button.dataset.seconds = String(Math.min(seconds, 60));
  button.dataset.label = label;
  button.textContent = `Show ${Math.min(seconds, 60)}s Dance Example`;
}

function toggleDanceExample(buttonId, playerId) {
  const button = $(buttonId);
  const player = $(playerId);
  if (player.firstElementChild) {
    player.replaceChildren();
    player.classList.add("hidden");
    button.setAttribute("aria-expanded", "false");
    button.textContent = `Show ${button.dataset.seconds}s Dance Example`;
    return;
  }

  const videoId = button.dataset.videoId;
  if (!/^[\w-]{11}$/.test(videoId || "")) return;
  const seconds = Math.max(1, Math.min(60, Number.parseInt(button.dataset.seconds, 10) || 20));
  const frame = document.createElement("iframe");
  frame.src = `https://www.youtube-nocookie.com/embed/${videoId}?start=0&end=${seconds}&rel=0`;
  frame.title = `${button.dataset.label || "Dance"} example`;
  frame.loading = "lazy";
  frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.allowFullscreen = true;
  player.replaceChildren(frame);
  player.classList.remove("hidden");
  button.setAttribute("aria-expanded", "true");
  button.textContent = "Hide Dance Example";
}

function hideDanceExample(buttonId, playerId) {
  const button = $(buttonId);
  const player = $(playerId);
  player.replaceChildren();
  player.classList.add("hidden");
  button.setAttribute("aria-expanded", "false");
  button.textContent = `Show ${button.dataset.seconds}s Dance Example`;
}

function stopDanceTimer() {
  clearInterval(danceState.timerId);
  danceState.timerId = null;
  stopSharedRoundTimer();
}

function startDanceCountdown(timerId, seconds = 20) {
  stopDanceTimer();
  const endsAt = startSharedRoundTimer(seconds);
  danceState.timeLeft = seconds;
  const el = $(timerId);
  el.textContent = `${seconds}s`;
  el.classList.remove("urgent");

  danceState.timerId = setInterval(() => {
    danceState.timeLeft = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    el.textContent = `${danceState.timeLeft}s`;
    if (danceState.timeLeft <= 5 && danceState.timeLeft > 0) {
      el.classList.add("urgent");
      SFX.tick();
    }
    if (danceState.timeLeft <= 0) {
      stopDanceTimer();
      MzansiBeat.stop();
      SFX.timeUp();
      el.textContent = "TIME!";
    }
  }, 1000);
}

/* ---------- 1. GROOVE CHECK: Mzansi Dance Floor ---------- */
function loadGrooveRound(idx) {
  stopDanceTimer();
  MzansiBeat.stop();
  const list = danceState.data.grooveCheck;
  danceState.grooveIdx = (idx + list.length) % list.length;
  const item = list[danceState.grooveIdx];

  danceState.selectedBeat = item.beat || "amapiano";
  $("groove-beat-select").value = danceState.selectedBeat;
  $("groove-progress").textContent = `Move ${danceState.grooveIdx + 1} of ${list.length}`;
  $("groove-timer").textContent = "20s";
  $("groove-timer").classList.remove("urgent");
  $("groove-era").textContent = item.era;
  $("groove-move").textContent = item.move;
  $("groove-howto").textContent = `HOW TO: ${item.howTo}`;
  $("groove-twist").textContent = item.twist;
  $("chk-groove-hype").checked = false;
  configureDanceExample("btn-groove-example", "groove-example-player", item, item.move);

  renderDanceTargets("groove-targets", "two-rivals", ["DANCER 1", "DANCER 2"]);
  renderAwardButtons("groove-award-buttons", (team) => {
    const hype = $("chk-groove-hype").checked ? 50 : 0;
    awardPoints(team.id, 150 + hype, item.move);
  });
}

function triggerFreezeTwist() {
  MzansiBeat.stop();
  SFX.strike();
  const overlay = $("freeze-overlay");
  overlay.classList.remove("hidden");
  setTimeout(() => overlay.classList.add("hidden"), 2200);
}

/* ---------- 2. STEP CHARADES: Guess the SA Dance ---------- */
function loadStepCharade(idx) {
  stopDanceTimer();
  MzansiBeat.stop();
  const list = danceState.data.stepCharades;
  danceState.charadeIdx = (idx + list.length) % list.length;
  const item = list[danceState.charadeIdx];

  danceState.selectedBeat = item.beat || "amapiano";
  $("charade-progress").textContent = `Dance ${danceState.charadeIdx + 1} of ${list.length}`;
  $("charade-timer").textContent = "20s";
  $("charade-timer").classList.remove("urgent");
  $("charade-move").textContent = item.move;
  $("charade-hint").textContent = item.hint;
  $("charade-card").classList.remove("blurred-card");
  configureDanceExample("btn-charade-example", "charade-example-player", item, item.move);

  renderDanceTargets("charade-targets", "single-solo", ["SOLO DANCER"]);
  renderAwardButtons("charade-award-buttons", (team) => awardPoints(team.id, 150, `Step Charades: ${item.move}`));
}

/* ---------- Wire Up Dance Pack Into App ---------- */
function setupMzansiDancePack() {
  // 1. Register Instructions for Universal Briefing Screen
  Object.assign(extraState.data.instructions, danceState.data.instructions);

  // 2. Append 2 Dance Tiles to Game Hub
  const grid = document.querySelector(".game-grid");
  DANCE_TILES.forEach((t) => {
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
    if (gameKey === "groove-check") {
      extraState.currentGameKey = gameKey;
      extraState.pendingGame = gameKey;
      sendPartyMsg("PARTY_MODE", { mode: "buzzer" });
      loadGrooveRound(danceState.grooveIdx);
      showScreen("screen-groove-check");
    } else if (gameKey === "step-charades") {
      extraState.currentGameKey = gameKey;
      extraState.pendingGame = gameKey;
      sendPartyMsg("PARTY_MODE", { mode: "buzzer" });
      loadStepCharade(danceState.charadeIdx);
      showScreen("screen-step-charades");
    } else {
      prevLaunch(gameKey);
    }
  };

  // 4. Always stop beat + timer when leaving dance screens
  const prevShow = showScreen;
  showScreen = (screenId) => {
    stopDanceTimer();
    MzansiBeat.stop();
    hideDanceExample("btn-groove-example", "groove-example-player");
    hideDanceExample("btn-charade-example", "charade-example-player");
    prevShow(screenId);
  };

  // 5. Bind Groove Check controls
  $("groove-beat-select").addEventListener("change", (e) => {
    danceState.selectedBeat = e.target.value;
    if (danceState.beatPlaying) MzansiBeat.start(danceState.selectedBeat);
  });
  $("btn-groove-example").addEventListener("click", () => toggleDanceExample("btn-groove-example", "groove-example-player"));
  $("btn-groove-spin").addEventListener("click", () => renderDanceTargets("groove-targets", "two-rivals", ["DANCER 1", "DANCER 2"]));
  $("btn-groove-cypher").addEventListener("click", () => {
    $("groove-targets").innerHTML = `<div class="target-chip" style="--team-color:#ff5c8a"><span class="target-role">ALL HANDS ON DECK</span><strong>WHOLE FAMILY CYPHER!</strong><small>EVERYBODY STAND UP!</small></div>`;
    SFX.award();
  });
  $("btn-groove-battle").addEventListener("click", () => {
    hideDanceExample("btn-groove-example", "groove-example-player");
    MzansiBeat.start($("groove-beat-select").value);
    startDanceCountdown("groove-timer", 20);
  });
  $("btn-groove-beat-toggle").addEventListener("click", () => {
    if (danceState.beatPlaying) MzansiBeat.stop();
    else MzansiBeat.start($("groove-beat-select").value);
  });
  $("btn-groove-freeze").addEventListener("click", triggerFreezeTwist);
  $("btn-groove-prev").addEventListener("click", () => loadGrooveRound(danceState.grooveIdx - 1));
  $("btn-groove-next").addEventListener("click", () => loadGrooveRound(danceState.grooveIdx + 1));

  // 6. Bind Step Charades controls
  $("btn-charade-example").addEventListener("click", () => toggleDanceExample("btn-charade-example", "charade-example-player"));
  $("btn-charade-spin").addEventListener("click", () => renderDanceTargets("charade-targets", "single-solo", ["SOLO DANCER"]));
  $("btn-charade-hide").addEventListener("click", () => $("charade-card").classList.toggle("blurred-card"));
  $("btn-charade-start").addEventListener("click", () => {
    hideDanceExample("btn-charade-example", "charade-example-player");
    $("charade-card").classList.add("blurred-card");
    MzansiBeat.start(danceState.selectedBeat);
    startDanceCountdown("charade-timer", 20);
  });
  $("btn-charade-stop").addEventListener("click", () => { stopDanceTimer(); MzansiBeat.stop(); });
  $("btn-charade-prev").addEventListener("click", () => loadStepCharade(danceState.charadeIdx - 1));
  $("btn-charade-next").addEventListener("click", () => loadStepCharade(danceState.charadeIdx + 1));

  document.querySelectorAll("#screen-groove-check .back-to-hub, #screen-step-charades .back-to-hub")
    .forEach((btn) => btn.addEventListener("click", () => showScreen("screen-hub")));

  // 7. Extend Host Remote sync & commands
  const danceScreens = new Set(["screen-groove-check", "screen-step-charades"]);
  const prevBroadcast = broadcastState;
  broadcastState = function () {
    if (!danceScreens.has(state.activeScreen)) return prevBroadcast();
    if (!tvSocket || tvSocket.readyState !== WebSocket.OPEN) return;

    const context = state.activeScreen === "screen-groove-check"
      ? { targets: danceState.targets, ...danceState.data.grooveCheck[danceState.grooveIdx] }
      : { targets: danceState.targets, ...danceState.data.stepCharades[danceState.charadeIdx] };

    tvSocket.send(JSON.stringify({
      type: "STATE_SYNC",
      payload: { activeScreen: state.activeScreen, teams: state.teams, context, buzzerLock: state.buzzerLock }
    }));
  };

  onTVSocketMessage((event) => {
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }
    const cmdMap = {
      DANCE_SPIN: "btn-groove-spin",
      DANCE_CYPHER: "btn-groove-cypher",
      DANCE_BATTLE: "btn-groove-battle",
      DANCE_BEAT: "btn-groove-beat-toggle",
      DANCE_FREEZE: "btn-groove-freeze",
      DANCE_PREV: "btn-groove-prev",
      DANCE_NEXT: "btn-groove-next",
      CHARADE_SPIN: "btn-charade-spin",
      CHARADE_HIDE: "btn-charade-hide",
      CHARADE_START: "btn-charade-start",
      CHARADE_STOP: "btn-charade-stop",
      CHARADE_PREV: "btn-charade-prev",
      CHARADE_NEXT: "btn-charade-next"
    };
    if (cmdMap[msg.type]) {
      $(cmdMap[msg.type])?.click();
      broadcastState();
    }
  });
}

function renderDanceTiles() {
  const grid = document.querySelector(".game-grid");
  DANCE_TILES.forEach((tile) => {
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

let dancePackPromise = null;
function ensureDancePack() {
  if (danceState.data) return Promise.resolve(true);
  if (dancePackPromise) return dancePackPromise;
  dancePackPromise = (async () => {
    try {
      if (!await ensureExtraGames()) {
        dancePackPromise = null;
        return false;
      }
      const response = await fetch("/data/games-mzansi-dance.json");
      if (!response.ok) throw new Error(`games-mzansi-dance.json returned HTTP ${response.status}`);
      danceState.data = await response.json();
      setupMzansiDancePack();
      return true;
    } catch (error) {
      dancePackPromise = null;
      console.error("Could not load games-mzansi-dance.json:", error);
      showToast("Mzansi dance games could not be loaded. Check games-mzansi-dance.json and refresh.");
      return false;
    }
  })();
  return dancePackPromise;
}

renderDanceTiles();
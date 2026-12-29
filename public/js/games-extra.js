const EXTRA_TILES = [
  { game: "thirty-seconds", cls: "tile-feud", tag: "MZANSI SPEED", title: "30 Seconds", desc: "Describe five South African and global terms in 30 seconds without saying the words!", meta: "10 Cards" },
  { game: "emoji-movies", cls: "tile-brands", tag: "EMOJI PUZZLE", title: "Emoji Movies & Shows", desc: "Decode movie and series titles from giant emoji clues on the TV.", meta: "14 Puzzles" },
  { game: "higher-lower", cls: "tile-landmarks", tag: "STAT SHOWDOWN", title: "Higher or Lower", desc: "Predict whether Item B beats Item A in streams, height, size, or history.", meta: "10 Matchups" },
  { game: "flags-plates", cls: "tile-lyrics", tag: "SA & WORLD", title: "Flags & License Plates", desc: "Identify South African provincial and town plates and world flags.", meta: "14 Rounds" },
  { game: "bluff", cls: "tile-gk", tag: "PHONE PARTY", title: "Bluff the Family", desc: "Submit fake answers on your phone, spot the truth, and fool other players!", meta: "8 Facts" },
  { game: "chameleon", cls: "tile-landmarks", tag: "SECRET IMPOSTER", title: "The Chameleon", desc: "Phones get the secret word—except one random imposter. Catch who's faking it!", meta: "6 Grids" },
  { game: "herd", cls: "tile-feud", tag: "THINK ALIKE", title: "Herd Mentality", desc: "Submit answers on your phone—only players matching the majority score!", meta: "10 Prompts" },
  { game: "color-clash", cls: "tile-brands", tag: "REFLEX BATTLE", title: "Color Clash", desc: "Ignore the word—tap the ink color on your phone fastest to win!", meta: "Endless" }
];

const extraState = {
  data: null,
  pendingGame: null,
  currentGameKey: null,
  tsIdx: 0,
  tsTimerId: null,
  tsTimeLeft: 30,
  emojiIdx: 0,
  hlIdx: 0,
  fpIdx: 0,
  bluffIdx: 0,
  bluffSubs: [],
  bluffChoices: [],
  bluffVotes: [],
  chamIdx: 0,
  chamSecretWord: "",
  chamVotes: null,
  chamResult: null,
  herdIdx: 0,
  herdSubs: [],
  ccTargetColor: null,
  ccLocked: false
};

const EXTRA_COLORS = [
  { name: "RED", hex: "#ef4444" },
  { name: "BLUE", hex: "#3b82f6" },
  { name: "GREEN", hex: "#22c55e" },
  { name: "YELLOW", hex: "#facc15" },
  { name: "ORANGE", hex: "#f97316" },
  { name: "PURPLE", hex: "#a855f7" },
  { name: "PINK", hex: "#ec4899" },
  { name: "CYAN", hex: "#06b6d4" }
];

function sendPartyMsg(type, payload = {}) {
  if (tvSocket?.readyState === WebSocket.OPEN) {
    tvSocket.send(JSON.stringify({ type, payload }));
  }
}

async function openInstructions(gameKey, isMidGame = false) {
  let ready = true;
  if (EXTRA_TILES.some((tile) => tile.game === gameKey)) {
    ready = await ensureExtraGames();
  } else if (typeof CHAOS_TILES !== "undefined" && CHAOS_TILES.some((tile) => tile.game === gameKey)) {
    ready = await ensureChaosPack();
  } else if (typeof DANCE_TILES !== "undefined" && DANCE_TILES.some((tile) => tile.game === gameKey)) {
    ready = await ensureDancePack();
  }
  if (!ready) return;
  const info = extraState.data?.instructions?.[gameKey];
  if (!info) {
    launchGameDirectly(gameKey);
    return;
  }

  extraState.pendingGame = gameKey;
  $("inst-mode-badge").textContent = info.mode;
  $("inst-title").textContent = info.title;
  $("inst-host-list").replaceChildren(...info.host.map((step) => {
    const item = document.createElement("li");
    item.textContent = step;
    return item;
  }));
  $("inst-player-list").replaceChildren(...info.players.map((step) => {
    const item = document.createElement("li");
    item.textContent = step;
    return item;
  }));
  $("btn-inst-start").textContent = isMidGame ? "Resume Game →" : "Start Game →";
  showScreen("screen-instructions");
}

function launchGameDirectly(gameKey) {
  extraState.currentGameKey = gameKey;
  extraState.pendingGame = gameKey;
  sendPartyMsg("PARTY_MODE", { mode: "buzzer" });

  if (gameKey === "feud") { loadFeudRound(state.feudIndex); showScreen("screen-feud"); }
  else if (gameKey === "brands") { loadBrand(state.brandIndex); showScreen("screen-brands"); }
  else if (gameKey === "landmarks") { loadLandmark(state.landmarkIndex); showScreen("screen-landmarks"); }
  else if (gameKey === "lyrics") { loadLyricsTrack(state.lyricsIndex); showScreen("screen-lyrics"); }
  else if (gameKey === "gk") { renderGKBoard(); showScreen("screen-gk"); }
  else if (gameKey === "thirty-seconds") { loadThirtySeconds(extraState.tsIdx); showScreen("screen-thirty-seconds"); }
  else if (gameKey === "emoji-movies") { loadEmojiMovie(extraState.emojiIdx); showScreen("screen-emoji-movies"); }
  else if (gameKey === "higher-lower") { loadHigherLower(extraState.hlIdx); showScreen("screen-higher-lower"); }
  else if (gameKey === "flags-plates") { loadFlagPlate(extraState.fpIdx); showScreen("screen-flags-plates"); }
  else if (gameKey === "bluff") { loadBluffRound(extraState.bluffIdx); showScreen("screen-bluff"); }
  else if (gameKey === "chameleon") { loadChameleonRound(extraState.chamIdx); showScreen("screen-chameleon"); }
  else if (gameKey === "herd") { loadHerdRound(extraState.herdIdx); showScreen("screen-herd"); }
  else if (gameKey === "color-clash") { initColorClash(); showScreen("screen-color-clash"); }
}

function loadThirtySeconds(idx) {
  clearInterval(extraState.tsTimerId);
  stopSharedRoundTimer();
  const cards = extraState.data.thirtySeconds;
  extraState.tsIdx = (idx + cards.length) % cards.length;
  extraState.tsTimeLeft = 30;
  const card = cards[extraState.tsIdx];
  $("ts-progress").textContent = `Card ${extraState.tsIdx + 1} of ${cards.length} • ${card.category}`;
  $("ts-timer").textContent = "30s";
  $("ts-timer").classList.remove("urgent");
  const list = $("ts-items");
  list.classList.remove("blurred-card");
  list.replaceChildren(...card.items.map((item, index) => {
    const label = document.createElement("label");
    label.className = "ts-item-row";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "ts-check";
    checkbox.dataset.i = String(index);
    const text = document.createElement("span");
    text.textContent = `${index + 1}. ${item}`;
    label.append(checkbox, text);
    return label;
  }));
  renderAwardButtons("ts-award-buttons", (team) => {
    const correct = list.querySelectorAll(".ts-check:checked").length;
    if (!correct) return showToast("Tick at least one guessed item first!");
    awardPoints(team.id, correct * 50, `30 Seconds (${correct}/5)`);
  });
}

function startThirtySecondsTimer() {
  clearInterval(extraState.tsTimerId);
  stopSharedRoundTimer();
  const endsAt = startSharedRoundTimer(30);
  extraState.tsTimeLeft = 30;
  const timer = $("ts-timer");
  timer.textContent = "30s";
  timer.classList.remove("urgent");
  extraState.tsTimerId = setInterval(() => {
    extraState.tsTimeLeft = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    timer.textContent = `${extraState.tsTimeLeft}s`;
    if (extraState.tsTimeLeft <= 5 && extraState.tsTimeLeft > 0) {
      timer.classList.add("urgent");
      SFX.tick();
    }
    if (extraState.tsTimeLeft <= 0) {
      clearInterval(extraState.tsTimerId);
      extraState.tsTimerId = null;
      stopSharedRoundTimer();
      SFX.timeUp();
      timer.textContent = "TIME!";
    }
  }, 1000);
}

function loadEmojiMovie(idx) {
  const list = extraState.data.emojiMovies;
  extraState.emojiIdx = (idx + list.length) % list.length;
  const item = list[extraState.emojiIdx];
  $("emoji-progress").textContent = `Puzzle ${extraState.emojiIdx + 1} of ${list.length}`;
  $("emoji-type").textContent = item.type;
  $("emoji-display").textContent = item.emojis;
  $("emoji-clue-text").textContent = item.clue;
  $("emoji-clue-text").classList.add("hidden");
  $("emoji-answer-name").textContent = item.answer;
  $("emoji-answer-box").classList.add("hidden");
  renderAwardButtons("emoji-award-buttons", (team) => awardPoints(team.id, 150, item.answer));
}

function loadHigherLower(idx) {
  const list = extraState.data.higherLower;
  extraState.hlIdx = (idx + list.length) % list.length;
  const item = list[extraState.hlIdx];
  $("hl-progress").textContent = `Matchup ${extraState.hlIdx + 1} of ${list.length}`;
  $("hl-metric").textContent = item.metric;
  $("hl-a-name").textContent = item.a.name;
  $("hl-a-val").textContent = item.a.display;
  $("hl-b-name").textContent = item.b.name;
  $("hl-b-val").textContent = "HIGHER OR LOWER?";
  $("hl-b-val").classList.remove("revealed-stat");
  $("hl-fact").textContent = item.fact;
  $("hl-fact").classList.add("hidden");
  renderAwardButtons("hl-award-buttons", (team) => awardPoints(team.id, 100, "Higher or Lower"));
}

function loadFlagPlate(idx) {
  const list = extraState.data.flagsPlates;
  extraState.fpIdx = (idx + list.length) % list.length;
  const item = list[extraState.fpIdx];
  $("fp-progress").textContent = `Round ${extraState.fpIdx + 1} of ${list.length}`;
  $("fp-kind").textContent = item.kind === "plate" ? "SA Number Plate" : "World Flag";
  const stage = $("fp-stage");
  const visual = document.createElement("div");
  if (item.kind === "plate") {
    visual.className = `sa-plate ${item.theme}`;
    visual.textContent = item.code;
  } else {
    visual.className = "giant-flag";
    visual.textContent = item.emoji;
  }
  stage.replaceChildren(visual);
  $("fp-answer-name").textContent = item.answer;
  $("fp-answer-fact").textContent = item.fact;
  $("fp-answer-box").classList.add("hidden");
  renderAwardButtons("fp-award-buttons", (team) => awardPoints(team.id, 100, item.answer));
}

function loadBluffRound(idx) {
  const list = extraState.data.bluff;
  extraState.bluffIdx = (idx + list.length) % list.length;
  extraState.bluffSubs = [];
  extraState.bluffChoices = [];
  extraState.bluffVotes = [];
  const item = list[extraState.bluffIdx];
  $("bluff-progress").textContent = `Fact ${extraState.bluffIdx + 1} of ${list.length}`;
  $("bluff-prompt").textContent = item.prompt;
  $("bluff-status").textContent = "Waiting for fake answers from phones... (0 received)";
  $("bluff-choices").replaceChildren();
  $("bluff-reveal-box").classList.add("hidden");
  renderAwardButtons("bluff-award-buttons", (team) => awardPoints(team.id, 150, "Bluff Winner"));
  sendPartyMsg("PARTY_MODE", { mode: "bluff-input", prompt: item.prompt });
}

function openBluffVoting() {
  const realAnswer = extraState.data.bluff[extraState.bluffIdx].answer;
  const choices = [
    { text: realAnswer, isTruth: true, author: "THE TRUTH" },
    ...extraState.bluffSubs.map((submission) => ({
      text: submission.text,
      isTruth: false,
      author: submission.sender
    }))
  ];
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  extraState.bluffChoices = choices;
  extraState.bluffVotes = [];
  $("bluff-status").textContent = "Voting is open! Pick the real answer on your phone.";
  const cards = choices.map((choice, index) => {
    const card = document.createElement("div");
    card.className = "bluff-choice-card";
    card.dataset.c = String(index);
    card.textContent = `${String.fromCharCode(65 + index)}. ${choice.text}`;
    return card;
  });
  $("bluff-choices").replaceChildren(...cards);
  sendPartyMsg("PARTY_MODE", { mode: "bluff-vote", choices: choices.map((choice) => choice.text) });
}

function revealBluffTruth() {
  const cards = $("bluff-choices").querySelectorAll(".bluff-choice-card");
  extraState.bluffChoices.forEach((choice, index) => {
    const voters = extraState.bluffVotes.filter((vote) => vote.choiceIdx === index).map((vote) => vote.sender);
    const card = cards[index];
    if (!card) return;
    card.classList.add(choice.isTruth ? "truth-card" : "lie-card");
    const meta = document.createElement("div");
    meta.className = "bluff-meta";
    meta.textContent = `${choice.isTruth ? "✔ REAL TRUTH" : `Fake by ${choice.author}`}${voters.length ? ` • Voted: ${voters.join(", ")}` : ""}`;
    card.appendChild(meta);
  });
  SFX.award();
  $("bluff-reveal-box").textContent = `Truth: ${extraState.data.bluff[extraState.bluffIdx].answer}`;
  $("bluff-reveal-box").classList.remove("hidden");
  sendPartyMsg("PARTY_MODE", { mode: "buzzer" });
}

function loadChameleonRound(idx) {
  const list = extraState.data.chameleon;
  extraState.chamIdx = (idx + list.length) % list.length;
  extraState.chamSecretWord = "";
  extraState.chamVotes = null;
  extraState.chamResult = null;
  sendPartyMsg("PARTY_MODE", { mode: "buzzer" });
  const category = list[extraState.chamIdx];
  $("cham-progress").textContent = `Grid ${extraState.chamIdx + 1} of ${list.length}`;
  $("cham-category").textContent = category.category;
  $("cham-grid").replaceChildren(...category.words.map((word) => {
    const cell = document.createElement("div");
    cell.className = "cham-cell";
    cell.textContent = word;
    return cell;
  }));
  $("cham-reveal-box").classList.add("hidden");
  $("cham-status").textContent = "Click 'Deal Secret Roles' once all players have joined on buzzer.html.";
  renderAwardButtons("cham-award-buttons", (team) => awardPoints(team.id, 150, "Chameleon Round"));
}

function dealChameleonRoles() {
  const category = extraState.data.chameleon[extraState.chamIdx];
  extraState.chamSecretWord = category.words[Math.floor(Math.random() * category.words.length)];
  extraState.chamVotes = null;
  extraState.chamResult = null;
  $("cham-reveal-box").classList.add("hidden");
  $("cham-status").textContent = "Secret roles dealt to connected phones! Give one-word clues out loud.";
  SFX.ding();
  sendPartyMsg("DEAL_CHAMELEON", { category: category.category, secretWord: extraState.chamSecretWord });
}

function openChameleonVote() {
  if (!extraState.chamSecretWord) {
    showToast("Deal secret roles before opening the vote.");
    return;
  }
  extraState.chamVotes = null;
  $("cham-status").textContent = "Voting is open on connected phones.";
  sendPartyMsg("CHAMELEON_VOTE_OPEN");
  broadcastState();
}

function revealChameleonRound() {
  if (!extraState.chamSecretWord) {
    $("cham-reveal-box").textContent = "Deal secret roles before revealing the Chameleon.";
    $("cham-reveal-box").classList.remove("hidden");
    return;
  }
  sendPartyMsg("CHAMELEON_REVEAL");
}

function loadHerdRound(idx) {
  const list = extraState.data.herd;
  extraState.herdIdx = (idx + list.length) % list.length;
  extraState.herdSubs = [];
  const prompt = list[extraState.herdIdx];
  $("herd-progress").textContent = `Prompt ${extraState.herdIdx + 1} of ${list.length}`;
  $("herd-prompt").textContent = prompt;
  $("herd-status").textContent = "Waiting for answers from phones... (0 received)";
  $("herd-results").replaceChildren();
  renderAwardButtons("herd-award-buttons", (team) => awardPoints(team.id, 100, "Herd Majority"));
  sendPartyMsg("PARTY_MODE", { mode: "herd-input", prompt });
}

function revealHerdResults() {
  const groups = new Map();
  extraState.herdSubs.forEach((submission) => {
    const key = submission.text.trim().toLocaleLowerCase();
    if (!key) return;
    if (!groups.has(key)) groups.set(key, { label: submission.text.trim(), senders: [] });
    groups.get(key).senders.push(submission.sender);
  });
  const sorted = [...groups.values()].sort((a, b) => b.senders.length - a.senders.length);
  const topCount = sorted[0]?.senders.length || 0;
  const results = sorted.map((group) => {
    const row = document.createElement("div");
    row.className = `herd-group${group.senders.length === topCount && topCount > 1 ? " herd-winner" : ""}`;
    const answer = document.createElement("strong");
    answer.textContent = `${group.label} (${group.senders.length})`;
    const players = document.createElement("span");
    players.textContent = group.senders.join(", ");
    row.append(answer, players);
    return row;
  });
  if (!results.length) {
    const empty = document.createElement("p");
    empty.className = "clue-text";
    empty.textContent = "No phone submissions yet!";
    results.push(empty);
  }
  $("herd-results").replaceChildren(...results);
  SFX.award();
  sendPartyMsg("PARTY_MODE", { mode: "buzzer" });
}

function initColorClash() {
  extraState.ccTargetColor = null;
  extraState.ccLocked = false;
  $("cc-word").textContent = "GET READY...";
  $("cc-word").style.color = "#f8fafc";
  $("cc-winner").textContent = "Click 'Flash Next Color' to start the reflex sprint!";
  renderAwardButtons("cc-award-buttons", (team) => awardPoints(team.id, 100, "Color Clash"));
}

function triggerColorClash() {
  const word = EXTRA_COLORS[Math.floor(Math.random() * EXTRA_COLORS.length)];
  const inks = EXTRA_COLORS.filter((color) => color.name !== word.name);
  const ink = inks[Math.floor(Math.random() * inks.length)];
  extraState.ccTargetColor = ink.name;
  extraState.ccLocked = false;
  $("cc-word").textContent = word.name;
  $("cc-word").style.color = ink.hex;
  $("cc-winner").textContent = "Tap the ink color on your phone!";
  SFX.ding();
  sendPartyMsg("COLOR_CLASH_START", { targetColor: ink.name });
}

function recordUniqueSubmission(submissions, payload) {
  if (typeof payload?.text !== "string" || !payload.text.trim() || payload.text.length > 200) return false;
  const playerId = typeof payload.playerId === "string" ? payload.playerId : payload.sender;
  if (!playerId) return false;
  const existing = submissions.findIndex((item) => item.playerId === playerId);
  const record = {
    playerId,
    sender: String(payload.sender || "Player").slice(0, 32),
    text: payload.text.trim()
  };
  if (existing === -1) submissions.push(record);
  else submissions[existing] = record;
  return true;
}

function setupExtraGames() {
  const grid = document.querySelector(".game-grid");
  EXTRA_TILES.forEach((tile) => {
    if (grid.querySelector(`.game-tile[data-game="${tile.game}"]`)) return;
    const element = document.createElement("article");
    element.className = `game-tile ${tile.cls}`;
    element.dataset.game = tile.game;
    const tag = document.createElement("div");
    tag.className = "tile-tag";
    tag.textContent = tile.tag;
    const title = document.createElement("h3");
    title.textContent = tile.title;
    const description = document.createElement("p");
    description.textContent = tile.desc;
    const meta = document.createElement("span");
    meta.className = "tile-meta";
    meta.textContent = tile.meta;
    element.append(tag, title, description, meta);
    grid.appendChild(element);
  });

  grid.addEventListener("click", (event) => {
    const tile = event.target.closest(".game-tile");
    if (!tile) return;
    event.stopImmediatePropagation();
    openInstructions(tile.dataset.game);
  }, true);

  $("btn-inst-start").addEventListener("click", () => {
    SFX.ding();
    launchGameDirectly(extraState.pendingGame);
  });
  $("btn-rules-help").addEventListener("click", () => {
    if (extraState.currentGameKey) openInstructions(extraState.currentGameKey, true);
    else showToast("Launch a game first to view its rules!");
  });

  $("btn-ts-timer").addEventListener("click", startThirtySecondsTimer);
  $("btn-ts-hide").addEventListener("click", () => $("ts-items").classList.toggle("blurred-card"));
  $("btn-ts-prev").addEventListener("click", () => loadThirtySeconds(extraState.tsIdx - 1));
  $("btn-ts-next").addEventListener("click", () => loadThirtySeconds(extraState.tsIdx + 1));
  $("btn-emoji-clue").addEventListener("click", () => $("emoji-clue-text").classList.remove("hidden"));
  $("btn-emoji-reveal").addEventListener("click", () => { SFX.ding(); $("emoji-answer-box").classList.remove("hidden"); });
  $("btn-emoji-prev").addEventListener("click", () => loadEmojiMovie(extraState.emojiIdx - 1));
  $("btn-emoji-next").addEventListener("click", () => loadEmojiMovie(extraState.emojiIdx + 1));
  $("btn-hl-reveal").addEventListener("click", () => {
    const item = extraState.data.higherLower[extraState.hlIdx];
    const verdict = item.b.value >= item.a.value ? "HIGHER" : "LOWER";
    $("hl-b-val").textContent = `${item.b.display} (${verdict}!)`;
    $("hl-b-val").classList.add("revealed-stat");
    $("hl-fact").classList.remove("hidden");
    SFX.ding();
  });
  $("btn-hl-prev").addEventListener("click", () => loadHigherLower(extraState.hlIdx - 1));
  $("btn-hl-next").addEventListener("click", () => loadHigherLower(extraState.hlIdx + 1));
  $("btn-fp-reveal").addEventListener("click", () => { SFX.ding(); $("fp-answer-box").classList.remove("hidden"); });
  $("btn-fp-prev").addEventListener("click", () => loadFlagPlate(extraState.fpIdx - 1));
  $("btn-fp-next").addEventListener("click", () => loadFlagPlate(extraState.fpIdx + 1));
  $("btn-bluff-vote").addEventListener("click", openBluffVoting);
  $("btn-bluff-reveal").addEventListener("click", revealBluffTruth);
  $("btn-bluff-next").addEventListener("click", () => loadBluffRound(extraState.bluffIdx + 1));
  $("btn-cham-deal").addEventListener("click", dealChameleonRoles);
  $("btn-cham-vote").addEventListener("click", openChameleonVote);
  $("btn-cham-reveal").addEventListener("click", revealChameleonRound);
  $("btn-cham-next").addEventListener("click", () => {
    loadChameleonRound(extraState.chamIdx + 1);
    broadcastState();
  });
  $("btn-herd-reveal").addEventListener("click", revealHerdResults);
  $("btn-herd-next").addEventListener("click", () => loadHerdRound(extraState.herdIdx + 1));
  $("btn-cc-flash").addEventListener("click", triggerColorClash);

  document.querySelectorAll(".back-to-hub").forEach((button) => {
    button.addEventListener("click", () => sendPartyMsg("PARTY_MODE", { mode: "buzzer" }));
  });

  const originalShowScreen = showScreen;
  showScreen = (screenId) => {
    if (screenId !== "screen-thirty-seconds") {
      clearInterval(extraState.tsTimerId);
      extraState.tsTimerId = null;
      stopSharedRoundTimer();
    }
    originalShowScreen(screenId);
  };

  const originalBroadcastState = broadcastState;
  const extraScreens = new Set([
    "screen-instructions", "screen-thirty-seconds", "screen-emoji-movies",
    "screen-higher-lower", "screen-flags-plates", "screen-bluff",
    "screen-chameleon", "screen-herd", "screen-color-clash"
  ]);
  broadcastState = function (immediate = false) {
    if (!extraScreens.has(state.activeScreen)) return originalBroadcastState(immediate);
    if (!state.data || !tvSocket || tvSocket.readyState !== WebSocket.OPEN) return;

    let context = null;
    if (extraState.data) {
      if (state.activeScreen === "screen-instructions") {
        context = extraState.data.instructions[extraState.pendingGame] || null;
      } else if (state.activeScreen === "screen-thirty-seconds") {
        context = { ...extraState.data.thirtySeconds[extraState.tsIdx] };
      } else if (state.activeScreen === "screen-emoji-movies") {
        context = { ...extraState.data.emojiMovies[extraState.emojiIdx] };
      } else if (state.activeScreen === "screen-higher-lower") {
        context = { ...extraState.data.higherLower[extraState.hlIdx] };
      } else if (state.activeScreen === "screen-flags-plates") {
        context = { ...extraState.data.flagsPlates[extraState.fpIdx] };
      } else if (state.activeScreen === "screen-bluff") {
        context = {
          ...extraState.data.bluff[extraState.bluffIdx],
          submissions: extraState.bluffSubs,
          votes: extraState.bluffVotes.length
        };
      } else if (state.activeScreen === "screen-chameleon") {
        context = {
          category: extraState.data.chameleon[extraState.chamIdx].category,
          secretWord: extraState.chamSecretWord,
          votes: extraState.chamVotes,
          result: extraState.chamResult
        };
      } else if (state.activeScreen === "screen-herd") {
        context = {
          prompt: extraState.data.herd[extraState.herdIdx],
          submissions: extraState.herdSubs
        };
      } else if (state.activeScreen === "screen-color-clash") {
        context = { targetColor: extraState.ccTargetColor };
      }
    }

    sendTVStateSync({
      activeScreen: state.activeScreen,
      teams: state.teams,
      context,
      buzzerLock: state.buzzerLock,
      timerEndsAt: state.timerEndsAt
    }, immediate);
  };

  onTVSocketMessage((event) => {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch (error) {
      console.error("Invalid extra-game host command:", error);
      return;
    }

    const actions = {
      INST_START: ["screen-instructions", "btn-inst-start"],
      TS_TIMER: ["screen-thirty-seconds", "btn-ts-timer"],
      TS_BLUR: ["screen-thirty-seconds", "btn-ts-hide"],
      TS_NEXT: ["screen-thirty-seconds", "btn-ts-next"],
      EMOJI_CLUE: ["screen-emoji-movies", "btn-emoji-clue"],
      EMOJI_REVEAL: ["screen-emoji-movies", "btn-emoji-reveal"],
      EMOJI_NEXT: ["screen-emoji-movies", "btn-emoji-next"],
      HL_REVEAL: ["screen-higher-lower", "btn-hl-reveal"],
      HL_NEXT: ["screen-higher-lower", "btn-hl-next"],
      FP_REVEAL: ["screen-flags-plates", "btn-fp-reveal"],
      FP_NEXT: ["screen-flags-plates", "btn-fp-next"],
      BLUFF_VOTE: ["screen-bluff", "btn-bluff-vote"],
      BLUFF_REVEAL: ["screen-bluff", "btn-bluff-reveal"],
      BLUFF_NEXT: ["screen-bluff", "btn-bluff-next"],
      CHAM_DEAL: ["screen-chameleon", "btn-cham-deal"],
      CHAM_VOTE: ["screen-chameleon", "btn-cham-vote"],
      CHAM_REVEAL: ["screen-chameleon", "btn-cham-reveal"],
      CHAM_NEXT: ["screen-chameleon", "btn-cham-next"],
      HERD_REVEAL: ["screen-herd", "btn-herd-reveal"],
      HERD_NEXT: ["screen-herd", "btn-herd-next"],
      CC_FLASH: ["screen-color-clash", "btn-cc-flash"]
    };
    if (message.type === "CHAMELEON_ERROR") {
      $("cham-status").textContent = String(message.payload?.message || "Could not deal secret roles.");
      return;
    }
    const action = actions[message.type];
    if (action && state.activeScreen === action[0]) {
      $(action[1]).click();
      broadcastState();
    }
  });

  onTVSocketMessage((event) => {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch (error) {
      console.error("Invalid party-game message:", error);
      return;
    }
    const { type, payload = {} } = message;
    if (type === "BLUFF_SUBMIT" && recordUniqueSubmission(extraState.bluffSubs, payload)) {
      $("bluff-status").textContent = `Fake answers received: ${extraState.bluffSubs.length}`;
      SFX.tick();
      broadcastState();
    } else if (type === "BLUFF_VOTE" && Number.isInteger(payload.choiceIdx) && payload.choiceIdx >= 0 && payload.choiceIdx < extraState.bluffChoices.length) {
      const playerId = typeof payload.playerId === "string" ? payload.playerId : payload.sender;
      if (!playerId) return;
      const vote = { playerId, sender: String(payload.sender || "Player").slice(0, 32), choiceIdx: payload.choiceIdx };
      const existing = extraState.bluffVotes.findIndex((item) => item.playerId === playerId);
      if (existing === -1) extraState.bluffVotes.push(vote);
      else extraState.bluffVotes[existing] = vote;
      $("bluff-status").textContent = `Votes received: ${extraState.bluffVotes.length}`;
      SFX.tick();
      broadcastState();
    } else if (type === "HERD_SUBMIT" && recordUniqueSubmission(extraState.herdSubs, payload)) {
      $("herd-status").textContent = `Answers received: ${extraState.herdSubs.length}`;
      SFX.tick();
      broadcastState();
    } else if (type === "COLOR_CLASH_WIN" && payload.color === extraState.ccTargetColor) {
      extraState.ccLocked = true;
      $("cc-winner").textContent = `FASTEST CORRECT TAP: ${String(payload.teamName || "A player").slice(0, 32)}!`;
      SFX.award();
      sendPartyMsg("PARTY_MODE", { mode: "buzzer" });
      broadcastState();
    } else if (type === "CHAMELEON_VOTE_UPDATE") {
      extraState.chamVotes = payload;
      $("cham-status").textContent = `Votes received: ${Number(payload.voteCount) || 0}/${Number(payload.playerCount) || 0}`;
      broadcastState();
    } else if (type === "CHAMELEON_REVEAL_RESULT") {
      extraState.chamResult = payload;
      const voteSummary = (payload.tally || []).map((item) => `${item.label}: ${item.votes}`).join(" • ");
      $("cham-reveal-box").textContent = `Secret Word: ${payload.secretWord} • Chameleon: ${payload.imposterName}${payload.caught ? " (caught!)" : ""}${voteSummary ? ` • Votes: ${voteSummary}` : ""}`;
      $("cham-reveal-box").classList.remove("hidden");
      $("cham-status").textContent = "Round revealed.";
      SFX.award();
      broadcastState();
    }
  });
}

let extraGamesPromise = null;
function ensureExtraGames() {
  if (extraState.data) return Promise.resolve(true);
  if (extraGamesPromise) return extraGamesPromise;
  extraGamesPromise = (async () => {
    try {
      const response = await fetch("/data/games-extra.json");
      if (!response.ok) throw new Error(`games-extra.json returned HTTP ${response.status}`);
      extraState.data = await response.json();
      return true;
    } catch (error) {
      extraGamesPromise = null;
      console.error("Could not load extra games:", error);
      showToast("Extra games could not be loaded. Check games-extra.json and refresh.");
      return false;
    }
  })();
  return extraGamesPromise;
}

setupExtraGames();

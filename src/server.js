const http = require("http");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const os = require("os");
const zlib = require("zlib");
const { WebSocketServer } = require("ws");
const QRCode = require("qrcode");

const PORT = Number(process.env.PORT || 3000);
if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535) {
  throw new Error(`Invalid PORT value: ${process.env.PORT}`);
}
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_ROOT = path.join(ROOT, "public");
const DATA_ROOT = path.join(ROOT, "data");
const ROOM_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROOM_MAX_COUNT = 50;
const ROOM_IDLE_TTL_MS = Number(process.env.ROOM_IDLE_TTL_MS || 2 * 60 * 60 * 1000);
if (!Number.isFinite(ROOM_IDLE_TTL_MS) || ROOM_IDLE_TTL_MS <= 0) {
  throw new Error(`Invalid ROOM_IDLE_TTL_MS value: ${process.env.ROOM_IDLE_TTL_MS}`);
}
const ROOM_CLEANUP_INTERVAL_MS = Math.min(15_000, Math.max(100, Math.floor(ROOM_IDLE_TTL_MS / 4)));
const HEARTBEAT_INTERVAL_MS = Number(process.env.HEARTBEAT_INTERVAL_MS || 30_000);
if (!Number.isFinite(HEARTBEAT_INTERVAL_MS) || HEARTBEAT_INTERVAL_MS <= 0) {
  throw new Error(`Invalid HEARTBEAT_INTERVAL_MS value: ${process.env.HEARTBEAT_INTERVAL_MS}`);
}
const SOCKET_MESSAGE_LIMIT = 5;
const SOCKET_MESSAGE_WINDOW_MS = 1_000;
const rooms = new Map();

function createRoom() {
  return {
    teams: [],
    buzzerLock: null,
    partyMode: null,
    chameleonRound: null,
    colorClashTarget: null,
    colorClashWon: false,
    timerEndsAt: null,
    playerSyncSnapshot: null,
    clients: new Set(),
    lastActivity: Date.now()
  };
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

const server = http.createServer(async (req, res) => {
  let requestUrl;
  try {
    requestUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Bad request");
  }
  let cleanUrl;
  try {
    cleanUrl = decodeURIComponent(requestUrl.pathname);
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Bad request");
  }

  if (cleanUrl === "/api/sessions" && req.method === "POST") {
    expireInactiveRooms();
    if (rooms.size >= ROOM_MAX_COUNT) {
      res.writeHead(503, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(JSON.stringify({
        error: `All ${ROOM_MAX_COUNT} game rooms are in use. Close a TV room or wait for an inactive room to expire.`
      }));
    }
    const roomId = crypto.randomUUID();
    rooms.set(roomId, createRoom());
    res.writeHead(201, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    return res.end(JSON.stringify({ roomId }));
  }

  if (cleanUrl === "/healthz" && req.method === "GET") {
    expireInactiveRooms();
    let activeSockets = 0;
    let playerSockets = 0;
    for (const room of rooms.values()) {
      activeSockets += room.clients.size;
      for (const client of room.clients) {
        if (client.isPlayer) playerSockets++;
      }
    }
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    });
    return res.end(JSON.stringify({
      status: "ok",
      activeRooms: rooms.size,
      activeSockets,
      playerSockets
    }));
  }

  const sessionMatch = cleanUrl.match(/^\/api\/sessions\/([^/]+)$/);
  if (sessionMatch && req.method === "DELETE") {
    expireInactiveRooms();
    if (!ROOM_ID_PATTERN.test(sessionMatch[1]) || !rooms.has(sessionMatch[1])) {
      res.writeHead(404, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(JSON.stringify({ error: "Game room not found" }));
    }
    closeRoom(sessionMatch[1], "ROOM_CLOSED", "This game room was closed by its host.");
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    return res.end(JSON.stringify({ closed: true }));
  }

  if (sessionMatch && req.method === "GET") {
    expireInactiveRooms();
    const room = rooms.get(sessionMatch[1]);
    if (!ROOM_ID_PATTERN.test(sessionMatch[1]) || !room) {
      res.writeHead(404, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(JSON.stringify({ error: "Game session not found" }));
    }
    room.lastActivity = Date.now();
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    return res.end(JSON.stringify({ valid: true }));
  }

  if (cleanUrl === "/api/host-qr" || cleanUrl === "/api/buzzer-qr") {
    expireInactiveRooms();
    const roomId = requestUrl.searchParams.get("room");
    const room = rooms.get(roomId);
    if (!roomId || !ROOM_ID_PATTERN.test(roomId) || !room) {
      res.writeHead(404, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(JSON.stringify({ error: "Game session not found" }));
    }
    room.lastActivity = Date.now();
    const target = cleanUrl === "/api/host-qr" ? "host.html" : "buzzer.html";
    try {
      const pageUrl = new URL(`${getBaseUrl(req)}/${target}`);
      pageUrl.searchParams.set("room", roomId);
      const pageUrlString = pageUrl.toString();
      const qrDataUrl = await QRCode.toDataURL(pageUrlString, {
        width: 240,
        margin: 2,
        color: { dark: "#090d1f", light: "#ffffff" }
      });
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      return res.end(JSON.stringify({ url: pageUrlString, qrDataUrl }));
    } catch (error) {
      console.error(`Could not generate QR code for ${target}:`, error);
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(JSON.stringify({ error: "QR generation failed" }));
    }
  }

  let fileRoot = PUBLIC_ROOT;
  let relativePath = cleanUrl === "/" ? "index.html" : cleanUrl.slice(1);
  if (cleanUrl === "/data") {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("404 Not Found");
  }
  if (cleanUrl.startsWith("/data/")) {
    fileRoot = DATA_ROOT;
    relativePath = cleanUrl.slice("/data/".length);
  }

  const filePath = path.resolve(fileRoot, relativePath);
  const resolvedRelativePath = path.relative(fileRoot, filePath);
  if (resolvedRelativePath === ".." || resolvedRelativePath.startsWith(`..${path.sep}`) || path.isAbsolute(resolvedRelativePath)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Forbidden");
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("404 Not Found");
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    const etag = `"${crypto.createHash("sha1").update(content).digest("hex")}"`;
    const cacheControl = [".html", ".js"].includes(ext) ? "no-cache" : "public, max-age=300";
    const headers = {
      "Content-Type": contentType,
      "Cache-Control": cacheControl,
      ETag: etag
    };
    if (req.headers["if-none-match"] === etag) {
      res.writeHead(304, headers);
      return res.end();
    }

    const compressible = /^(?:text\/|application\/(?:javascript|json|xml)|image\/svg\+xml)/.test(contentType);
    const accepts = (encoding) => String(req.headers["accept-encoding"] || "")
      .split(",")
      .some((entry) => {
        const [name, ...parameters] = entry.trim().toLowerCase().split(";");
        const quality = parameters.find((parameter) => parameter.trim().startsWith("q="));
        return name === encoding && (!quality || Number(quality.trim().slice(2)) > 0);
      });
    if (compressible && content.length >= 1024 && (accepts("br") || accepts("gzip"))) {
      const encoding = accepts("br") ? "br" : "gzip";
      const compressed = encoding === "br"
        ? zlib.brotliCompressSync(content)
        : zlib.gzipSync(content);
      headers["Content-Encoding"] = encoding;
      headers.Vary = "Accept-Encoding";
      headers["Content-Length"] = compressed.length;
      res.writeHead(200, headers);
      return res.end(compressed);
    }
    res.writeHead(200, headers);
    res.end(content);
  });
});

// WebSocket relay on the same port
const wss = new WebSocketServer({ server, maxPayload: 64 * 1024, perMessageDeflate: false });
const COLOR_NAMES = new Set(["RED", "BLUE", "GREEN", "YELLOW", "ORANGE", "PURPLE", "PINK", "CYAN"]);

const heartbeat = setInterval(() => {
  for (const room of rooms.values()) {
    for (const client of room.clients) {
      if (!client.isAlive) {
        client.terminate();
        continue;
      }
      client.isAlive = false;
      client.ping();
    }
  }
}, HEARTBEAT_INTERVAL_MS);
heartbeat.unref();
wss.on("close", () => clearInterval(heartbeat));

function closeRoom(roomId, messageType, message) {
  const room = rooms.get(roomId);
  if (!room) return false;
  rooms.delete(roomId);
  room.clients.forEach((client) => {
    if (client.readyState !== 1) return;
    client.send(JSON.stringify({ type: messageType, payload: { message } }));
    client.close(1000, "Game room closed");
  });
  return true;
}

function expireInactiveRooms(now = Date.now()) {
  for (const [roomId, room] of rooms) {
    if (room.clients.size === 0 && now - room.lastActivity >= ROOM_IDLE_TTL_MS) {
      closeRoom(roomId, "ROOM_EXPIRED", "This game room was removed after 2 hours without activity.");
    }
  }
}

const roomCleanup = setInterval(() => {
  expireInactiveRooms();
}, ROOM_CLEANUP_INTERVAL_MS);
roomCleanup.unref();
server.on("close", () => clearInterval(roomCleanup));

function sendToRoom(room, predicate, message) {
  const serialized = JSON.stringify(message);
  room.clients.forEach((client) => {
    if (client.readyState === 1 && predicate(client)) client.send(serialized);
  });
}

function getPlayerSyncPayload(roomId, room) {
  return {
    roomId,
    teams: room.teams,
    buzzerLock: room.buzzerLock,
    timerEndsAt: room.timerEndsAt
  };
}

function refreshPlayerSyncSnapshot(roomId, room) {
  room.playerSyncSnapshot = JSON.stringify(getPlayerSyncPayload(roomId, room));
}

function syncPlayersIfChanged(roomId, room) {
  const payload = getPlayerSyncPayload(roomId, room);
  const snapshot = JSON.stringify(payload);
  if (snapshot === room.playerSyncSnapshot) return;
  room.playerSyncSnapshot = snapshot;
  sendToRoom(room, (client) => client.isPlayer, { type: "STATE_SYNC", payload });
}

wss.on("connection", (ws, request) => {
  let roomId;
  try {
    roomId = new URL(request.url || "/", "http://localhost").searchParams.get("room");
  } catch {
    ws.close(1008, "Invalid game session");
    return;
  }
  const room = rooms.get(roomId);
  if (!roomId || !ROOM_ID_PATTERN.test(roomId) || !room) {
    ws.close(1008, "Invalid game session");
    return;
  }
  ws.roomId = roomId;
  room.clients.add(ws);
  room.lastActivity = Date.now();
  ws.isAlive = true;
  ws.on("pong", () => { ws.isAlive = true; });
  ws.on("close", () => {
    room.clients.delete(ws);
    room.lastActivity = Date.now();
  });

  ws.on("message", (raw) => {
    const now = Date.now();
    const sendToClients = (predicate, message) => sendToRoom(room, predicate, message);
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch (error) {
      console.warn("Ignoring malformed WebSocket message:", error.message);
      return;
    }

    const { type, payload = {} } = message;
    const bucket = type === "STATE_SYNC" ? "stateSyncTimestamps" : "messageTimestamps";
    ws[bucket] = (ws[bucket] || []).filter((timestamp) => now - timestamp < SOCKET_MESSAGE_WINDOW_MS);
    if (ws[bucket].length >= SOCKET_MESSAGE_LIMIT) {
      if (!ws.lastRateLimitNotice || now - ws.lastRateLimitNotice >= SOCKET_MESSAGE_WINDOW_MS) {
        ws.lastRateLimitNotice = now;
        ws.send(JSON.stringify({
          type: "RATE_LIMITED",
          payload: { retryAfterMs: SOCKET_MESSAGE_WINDOW_MS, messageType: type }
        }));
      }
      return;
    }
    ws[bucket].push(now);
    room.lastActivity = now;

    if (type === "REQUEST_SYNC") {
      if (payload.role === "player") {
        const playerPayload = getPlayerSyncPayload(ws.roomId, room);
        room.playerSyncSnapshot = JSON.stringify(playerPayload);
        ws.send(JSON.stringify({
          type: "STATE_SYNC",
          payload: playerPayload
        }));
      } else {
        sendToClients((client) => client !== ws && !client.isPlayer, message);
      }
      return;
    }

    if (type === "REGISTER_PLAYER") {
      if (payload.roomId !== ws.roomId) {
        ws.send(JSON.stringify({
          type: "PLAYER_REGISTRATION_ERROR",
          payload: {
            code: "ROOM_MISMATCH",
            message: "This buzzer is linked to a different TV room. Scan that TV's Player Buzzer QR code."
          }
        }));
        return;
      }
      const team = room.teams.find((candidate) => Number(candidate.id) === Number(payload.teamId)) ||
        room.teams.find((candidate) => typeof payload.teamName === "string" && candidate.name === payload.teamName);
      if (!team) {
        ws.send(JSON.stringify({
          type: "PLAYER_REGISTRATION_ERROR",
          payload: { code: "TEAM_NOT_FOUND", message: "That team is no longer available. Choose an available team." }
        }));
        return;
      }
      const memberIndex = payload.memberIndex;
      const memberName = Number.isSafeInteger(memberIndex) && memberIndex >= 0 && Array.isArray(team.members)
        ? String(team.members[memberIndex] || "").trim()
        : "";
      if (!memberName) {
        ws.send(JSON.stringify({
          type: "PLAYER_REGISTRATION_ERROR",
          payload: { code: "MEMBER_NOT_FOUND", message: "That team member is no longer available. Choose a named member." }
        }));
        return;
      }
      if (!ws.isPlayer) {
        ws.isPlayer = true;
        ws.playerId = crypto.randomUUID();
      }
      ws.playerTeamId = Number(team.id);
      ws.playerTeam = String(team.name || payload.teamName || "Player").slice(0, 32);
      ws.playerMemberIndex = memberIndex;
      ws.playerName = memberName;
      if (room.partyMode && ["bluff-input", "bluff-vote", "chameleon-vote", "herd-input", "color-clash"].includes(room.partyMode.mode)) {
        ws.send(JSON.stringify({ type: "PARTY_MODE", payload: room.partyMode }));
      }
      return;
    }
    if (type === "UNREGISTER_PLAYER") {
      ws.isPlayer = false;
      ws.playerId = null;
      ws.playerTeamId = null;
      ws.playerTeam = null;
      ws.playerMemberIndex = null;
      ws.playerName = null;
      return;
    }

    if (type === "DEAL_CHAMELEON" && !ws.isPlayer) {
      const { category, secretWord } = payload;
      if (typeof category !== "string" || typeof secretWord !== "string") return;
      const players = [...room.clients].filter((client) => client.readyState === 1 && client.isPlayer);
      room.chameleonRound = null;
      if (players.length < 3) {
        ws.send(JSON.stringify({
          type: "CHAMELEON_ERROR",
          payload: { message: `Connect at least 3 phones before dealing secret roles (${players.length} registered).` }
        }));
        return;
      }
      const imposterIndex = Math.floor(Math.random() * players.length);
      const candidates = players.map((player, index) => ({
        id: player.playerId,
        label: `${player.playerTeam || "Player"} (${index + 1})`
      }));
      room.chameleonRound = {
        category,
        secretWord,
        imposterId: players[imposterIndex].playerId,
        candidates,
        votes: new Map(),
        votingOpen: false
      };
      players.forEach((player, index) => {
        player.send(JSON.stringify({
          type: "PARTY_MODE",
          payload: {
            mode: "chameleon",
            category: category.slice(0, 80),
            playerId: player.playerId,
            isImposter: index === imposterIndex,
            secretWord: index === imposterIndex ? null : secretWord.slice(0, 80),
            candidates
          }
        }));
      });
      return;
    }

    if (type === "CHAMELEON_VOTE_OPEN" && !ws.isPlayer) {
      const round = room.chameleonRound;
      if (!round) {
        ws.send(JSON.stringify({
          type: "CHAMELEON_ERROR",
          payload: { message: "Deal secret roles before opening the vote." }
        }));
        return;
      }
      round.votes.clear();
      round.votingOpen = true;
      room.partyMode = { mode: "chameleon-vote", candidates: round.candidates };
      sendToClients((client) => client.isPlayer, { type: "PARTY_MODE", payload: room.partyMode });
      sendToClients((client) => !client.isPlayer, {
        type: "CHAMELEON_VOTE_UPDATE",
        payload: {
          voteCount: 0,
          playerCount: round.candidates.length,
          tally: round.candidates.map((candidate) => ({ ...candidate, votes: 0 }))
        }
      });
      return;
    }

    if (type === "CHAMELEON_VOTE" && ws.isPlayer) {
      const round = room.chameleonRound;
      const candidateId = payload.candidateId;
      if (!round?.votingOpen || !round.candidates.some((candidate) => candidate.id === candidateId) || round.votes.has(ws.playerId)) return;
      round.votes.set(ws.playerId, candidateId);
      const tally = round.candidates.map((candidate) => ({
        ...candidate,
        votes: [...round.votes.values()].filter((id) => id === candidate.id).length
      }));
      sendToClients((client) => !client.isPlayer, {
        type: "CHAMELEON_VOTE_UPDATE",
        payload: { voteCount: round.votes.size, playerCount: round.candidates.length, tally }
      });
      return;
    }

    if (type === "CHAMELEON_REVEAL" && !ws.isPlayer) {
      const round = room.chameleonRound;
      if (!round) {
        ws.send(JSON.stringify({
          type: "CHAMELEON_ERROR",
          payload: { message: "Deal secret roles before revealing the Chameleon." }
        }));
        return;
      }
      round.votingOpen = false;
      const tally = round.candidates.map((candidate) => ({
        ...candidate,
        votes: [...round.votes.values()].filter((id) => id === candidate.id).length
      }));
      const highestVoteCount = Math.max(0, ...tally.map((candidate) => candidate.votes));
      const caught = highestVoteCount > 0 && tally.some((candidate) =>
        candidate.id === round.imposterId && candidate.votes === highestVoteCount
      );
      room.partyMode = { mode: "buzzer" };
      sendToClients((client) => !client.isPlayer, {
        type: "CHAMELEON_REVEAL_RESULT",
        payload: {
          secretWord: round.secretWord,
          imposterName: round.candidates.find((candidate) => candidate.id === round.imposterId)?.label || "Unknown player",
          caught,
          tally
        }
      });
      sendToClients((client) => client.isPlayer, { type: "PARTY_MODE", payload: room.partyMode });
      room.chameleonRound = null;
      return;
    }

    if (type === "COLOR_CLASH_START" && !ws.isPlayer) {
      if (!COLOR_NAMES.has(payload.targetColor)) return;
      room.colorClashTarget = payload.targetColor;
      room.colorClashWon = false;
      room.partyMode = { mode: "color-clash" };
      sendToClients((client) => client.isPlayer, { type: "PARTY_MODE", payload: room.partyMode });
      return;
    }
    if (type === "COLOR_TAP" && ws.isPlayer) {
      if (!room.colorClashWon && payload.color === room.colorClashTarget && COLOR_NAMES.has(payload.color)) {
        room.colorClashWon = true;
        sendToClients(() => true, {
          type: "COLOR_CLASH_WIN",
          payload: { teamName: ws.playerTeam || payload.teamName || "A player", color: payload.color }
        });
        room.partyMode = { mode: "buzzer" };
      }
      return;
    }

    if (type === "PARTY_MODE" && !ws.isPlayer) {
      if (typeof payload.mode === "string") {
        room.partyMode = payload;
        if (payload.mode === "buzzer") room.chameleonRound = null;
      }
      sendToClients((client) => client !== ws, message);
      return;
    }

    if (type === "BUZZ_IN" && ws.isPlayer) {
      if (room.buzzerLock) return;
      const team = room.teams.find((candidate) => Number(candidate.id) === ws.playerTeamId);
      const memberName = team && Array.isArray(team.members)
        ? String(team.members[ws.playerMemberIndex] || "").trim()
        : "";
      if (
        team &&
        Number(payload.teamId) === ws.playerTeamId &&
        payload.memberIndex === ws.playerMemberIndex &&
        memberName &&
        memberName === ws.playerName
      ) {
        room.buzzerLock = {
          teamId: ws.playerTeamId,
          teamName: String(team.name || ws.playerTeam || "A team"),
          playerName: memberName,
          memberIndex: ws.playerMemberIndex,
          color: String(team.color || "#fbbf24")
        };
        refreshPlayerSyncSnapshot(ws.roomId, room);
        sendToClients(() => true, { type: "BUZZER_LOCKED", payload: room.buzzerLock });
      } else {
        ws.send(JSON.stringify({
          type: "PLAYER_REGISTRATION_ERROR",
          payload: { code: "MEMBER_NOT_FOUND", message: "Your team member selection changed. Choose your name again." }
        }));
      }
      return;
    }

    if (type === "SCORE_DELTA" && !ws.isPlayer) {
      const team = room.teams.find((candidate) => Number(candidate.id) === Number(payload.teamId));
      const delta = Number(payload.delta);
      if (!team || !Number.isFinite(delta) || Math.abs(delta) > 10_000) return;
      team.score = Math.max(0, (Number(team.score) || 0) + delta);
      refreshPlayerSyncSnapshot(ws.roomId, room);
      sendToClients((client) => client !== ws, {
        type: "SCORE_DELTA",
        payload: { teamId: Number(team.id), score: team.score, delta }
      });
      return;
    }

    if (type === "TIMER_START" && !ws.isPlayer) {
      const endsAt = Number(payload.endsAt);
      if (!Number.isFinite(endsAt) || endsAt <= Date.now() || endsAt > Date.now() + 5 * 60_000) return;
      room.timerEndsAt = endsAt;
      refreshPlayerSyncSnapshot(ws.roomId, room);
      sendToClients((client) => client !== ws, { type, payload: { endsAt } });
      return;
    }

    if (type === "TIMER_STOP" && !ws.isPlayer) {
      room.timerEndsAt = null;
      refreshPlayerSyncSnapshot(ws.roomId, room);
      sendToClients((client) => client !== ws, { type });
      return;
    }

    if (type === "BUZZER_LOCKED" && !ws.isPlayer) {
      if (!room.buzzerLock && payload.teamId != null) {
        room.buzzerLock = {
          teamId: Number(payload.teamId),
          teamName: String(payload.teamName || "A team"),
          playerName: String(payload.playerName || ""),
          memberIndex: Number.isSafeInteger(payload.memberIndex) ? payload.memberIndex : null,
          color: String(payload.color || "#fbbf24")
        };
        refreshPlayerSyncSnapshot(ws.roomId, room);
        sendToClients((client) => client !== ws, { type, payload: room.buzzerLock });
      }
      return;
    }

    if (type === "BUZZER_UNLOCKED" && !ws.isPlayer) {
      room.buzzerLock = null;
      refreshPlayerSyncSnapshot(ws.roomId, room);
      sendToClients((client) => client !== ws, { type });
      return;
    }

    if (type === "BUZZER_RESET" && !ws.isPlayer) {
      room.buzzerLock = null;
      refreshPlayerSyncSnapshot(ws.roomId, room);
      sendToClients((client) => client !== ws, { type: "BUZZER_UNLOCKED" });
      return;
    }

    if (type === "STATE_SYNC") {
      room.teams = Array.isArray(payload.teams) ? payload.teams : [];
      sendToClients((client) => client !== ws && !client.isPlayer, {
        ...message,
        payload: { ...payload, roomId: ws.roomId }
      });
      room.timerEndsAt = Number.isFinite(Number(payload.timerEndsAt)) &&
        Number(payload.timerEndsAt) > Date.now()
        ? Number(payload.timerEndsAt)
        : null;
      syncPlayersIfChanged(ws.roomId, room);
      return;
    }

    if (["BLUFF_SUBMIT", "BLUFF_VOTE", "HERD_SUBMIT"].includes(type) && ws.isPlayer) {
      const validText = typeof payload.text === "string" && payload.text.trim().length > 0 && payload.text.length <= 200;
      const validVote = type !== "BLUFF_VOTE" || (Number.isInteger(payload.choiceIdx) && payload.choiceIdx >= 0 && payload.choiceIdx < 20);
      if ((type === "BLUFF_SUBMIT" || type === "HERD_SUBMIT") && !validText) return;
      if (!validVote) return;
      const cleanPayload = {
        ...payload,
        sender: ws.playerTeam || "Player",
        playerId: ws.playerId
      };
      if (typeof cleanPayload.text === "string") cleanPayload.text = cleanPayload.text.trim().slice(0, 200);
      sendToClients((client) => !client.isPlayer, { type, payload: cleanPayload });
      return;
    }

    // Preserve the existing TV/host/buzzer message relay.
    sendToClients((client) => client !== ws, message);
  });
});

function getLocalIP() {
  const nets = os.networkInterfaces();
  const candidates = Object.entries(nets)
    .filter(([name]) => !/tailscale|vpn|virtual|tunnel/i.test(name))
    .flatMap(([name, addresses]) => addresses
      .filter((net) => net.family === "IPv4" && !net.internal)
      .map((net) => {
        const octets = net.address.split(".").map(Number);
        const isPrivate = octets[0] === 10 ||
          (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
          (octets[0] === 192 && octets[1] === 168);
        const isWiredOrWireless = /wi-?fi|wireless|ethernet/i.test(name);
        return { address: net.address, priority: isPrivate ? (isWiredOrWireless ? 0 : 1) : 2 };
      }))
    .sort((a, b) => a.priority - b.priority);

  return candidates[0]?.address || "localhost";
}

function getBaseUrl(req) {
  const host = typeof req.headers.host === "string" ? req.headers.host.trim() : "";
  if (/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host)) {
    return `http://${getLocalIP()}:${getPort()}`;
  }

  const forwardedProto = String(req.headers["x-forwarded-proto"] || "http")
    .split(",")[0]
    .trim()
    .toLowerCase();
  if (forwardedProto !== "http" && forwardedProto !== "https") {
    throw new Error(`Unsupported forwarded protocol: ${forwardedProto}`);
  }

  const url = new URL(`${forwardedProto}://${host}`);
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Invalid host header");
  }
  return `${url.protocol}//${url.host}`;
}

function getPort() {
  return server.address()?.port || PORT;
}

server.listen(PORT, "0.0.0.0", () => {
  const port = getPort();
  console.log("\n=== FAMILY TV TRIVIA SERVER RUNNING ===");
  console.log(`TV Screen:     http://localhost:${port}`);
  console.log(`Host Remote:   Scan the Host Remote QR code on the TV screen`);
  console.log(`Player Buzzer: Scan the Player Buzzer QR code on the TV screen`);
  console.log("Phones must be connected to the same Wi-Fi/LAN as this computer.\n");
});
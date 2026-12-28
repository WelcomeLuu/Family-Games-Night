const http = require("http");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { WebSocketServer } = require("ws");
const QRCode = require("qrcode");

const PORT = Number(process.env.PORT || 3000);
if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535) {
  throw new Error(`Invalid PORT value: ${process.env.PORT}`);
}
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_ROOT = path.join(ROOT, "public");
const DATA_ROOT = path.join(ROOT, "data");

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
  let cleanUrl;
  try {
    cleanUrl = decodeURIComponent(new URL(req.url || "/", `http://${req.headers.host || "localhost"}`).pathname);
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Bad request");
  }
  if (cleanUrl === "/api/host-qr" || cleanUrl === "/api/buzzer-qr") {
    const target = cleanUrl === "/api/host-qr" ? "host.html" : "buzzer.html";
    try {
      const pageUrl = `${getBaseUrl(req)}/${target}`;
      const qrDataUrl = await QRCode.toDataURL(pageUrl, {
        width: 240,
        margin: 2,
        color: { dark: "#090d1f", light: "#ffffff" }
      });
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ url: pageUrl, qrDataUrl }));
    } catch (error) {
      console.error(`Could not generate QR code for ${target}:`, error);
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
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
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    res.end(content);
  });
});

// WebSocket relay on the same port
const wss = new WebSocketServer({ server });
const COLOR_NAMES = new Set(["RED", "BLUE", "GREEN", "YELLOW", "ORANGE", "PURPLE", "PINK", "CYAN"]);
wss.teams = [];

const heartbeat = setInterval(() => {
  wss.clients.forEach((client) => {
    if (!client.isAlive) return client.terminate();
    client.isAlive = false;
    client.ping();
  });
}, 30000);
heartbeat.unref();
wss.on("close", () => clearInterval(heartbeat));

function sendToClients(predicate, message) {
  const serialized = JSON.stringify(message);
  wss.clients.forEach((client) => {
    if (client.readyState === 1 && predicate(client)) client.send(serialized);
  });
}

wss.on("connection", (ws) => {
  ws.isAlive = true;
  ws.on("pong", () => { ws.isAlive = true; });

  ws.on("message", (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch (error) {
      console.warn("Ignoring malformed WebSocket message:", error.message);
      return;
    }

    const { type, payload = {} } = message;
    if (type === "REQUEST_SYNC") {
      if (payload.role === "player") {
        ws.send(JSON.stringify({
          type: "STATE_SYNC",
          payload: { teams: wss.teams, buzzerLock: wss.buzzerLock || null }
        }));
      } else {
        sendToClients((client) => client !== ws && !client.isPlayer, message);
      }
      return;
    }

    if (type === "REGISTER_PLAYER") {
      const team = wss.teams.find((candidate) => Number(candidate.id) === Number(payload.teamId)) ||
        wss.teams.find((candidate) => typeof payload.teamName === "string" && candidate.name === payload.teamName);
      if (!team) {
        ws.send(JSON.stringify({ type: "PLAYER_REGISTRATION_ERROR" }));
        return;
      }
      if (!ws.isPlayer) {
        ws.isPlayer = true;
        ws.playerId = crypto.randomUUID();
      }
      ws.playerTeamId = Number(team.id);
      ws.playerTeam = String(team.name || payload.teamName || "Player").slice(0, 32);
      if (wss.partyMode && ["bluff-input", "bluff-vote", "chameleon-vote", "herd-input", "color-clash"].includes(wss.partyMode.mode)) {
        ws.send(JSON.stringify({ type: "PARTY_MODE", payload: wss.partyMode }));
      }
      return;
    }
    if (type === "UNREGISTER_PLAYER") {
      ws.isPlayer = false;
      ws.playerId = null;
      ws.playerTeamId = null;
      ws.playerTeam = null;
      return;
    }

    if (type === "DEAL_CHAMELEON" && !ws.isPlayer) {
      const { category, secretWord } = payload;
      if (typeof category !== "string" || typeof secretWord !== "string") return;
      const players = [...wss.clients].filter((client) => client.readyState === 1 && client.isPlayer);
      wss.chameleonRound = null;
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
      wss.chameleonRound = {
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
      const round = wss.chameleonRound;
      if (!round) {
        ws.send(JSON.stringify({
          type: "CHAMELEON_ERROR",
          payload: { message: "Deal secret roles before opening the vote." }
        }));
        return;
      }
      round.votes.clear();
      round.votingOpen = true;
      wss.partyMode = { mode: "chameleon-vote", candidates: round.candidates };
      sendToClients((client) => client.isPlayer, { type: "PARTY_MODE", payload: wss.partyMode });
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
      const round = wss.chameleonRound;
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
      const round = wss.chameleonRound;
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
      wss.partyMode = { mode: "buzzer" };
      sendToClients((client) => !client.isPlayer, {
        type: "CHAMELEON_REVEAL_RESULT",
        payload: {
          secretWord: round.secretWord,
          imposterName: round.candidates.find((candidate) => candidate.id === round.imposterId)?.label || "Unknown player",
          caught,
          tally
        }
      });
      sendToClients((client) => client.isPlayer, { type: "PARTY_MODE", payload: wss.partyMode });
      wss.chameleonRound = null;
      return;
    }

    if (type === "COLOR_CLASH_START" && !ws.isPlayer) {
      if (!COLOR_NAMES.has(payload.targetColor)) return;
      wss.colorClashTarget = payload.targetColor;
      wss.colorClashWon = false;
      wss.partyMode = { mode: "color-clash" };
      sendToClients((client) => client.isPlayer, { type: "PARTY_MODE", payload: wss.partyMode });
      return;
    }
    if (type === "COLOR_TAP" && ws.isPlayer) {
      if (!wss.colorClashWon && payload.color === wss.colorClashTarget && COLOR_NAMES.has(payload.color)) {
        wss.colorClashWon = true;
        sendToClients(() => true, {
          type: "COLOR_CLASH_WIN",
          payload: { teamName: ws.playerTeam || payload.teamName || "A player", color: payload.color }
        });
        wss.partyMode = { mode: "buzzer" };
      }
      return;
    }

    if (type === "PARTY_MODE" && !ws.isPlayer) {
      if (typeof payload.mode === "string") {
        wss.partyMode = payload;
        if (payload.mode === "buzzer") wss.chameleonRound = null;
      }
      sendToClients((client) => client !== ws, message);
      return;
    }

    if (type === "BUZZ_IN" && ws.isPlayer) {
      const team = wss.teams.find((candidate) => Number(candidate.id) === ws.playerTeamId);
      if (!wss.buzzerLock && team && Number(payload.teamId) === ws.playerTeamId) {
        wss.buzzerLock = {
          teamId: ws.playerTeamId,
          teamName: String(team.name || ws.playerTeam || "A team"),
          color: String(team.color || "#fbbf24")
        };
        sendToClients(() => true, { type: "BUZZER_LOCKED", payload: wss.buzzerLock });
      }
      return;
    }

    if (type === "BUZZER_LOCKED" && !ws.isPlayer) {
      if (!wss.buzzerLock && payload.teamId != null) {
        wss.buzzerLock = {
          teamId: Number(payload.teamId),
          teamName: String(payload.teamName || "A team"),
          color: String(payload.color || "#fbbf24")
        };
        sendToClients((client) => client !== ws, { type, payload: wss.buzzerLock });
      }
      return;
    }

    if (type === "BUZZER_UNLOCKED" && !ws.isPlayer) {
      wss.buzzerLock = null;
      sendToClients((client) => client !== ws, { type });
      return;
    }

    if (type === "BUZZER_RESET" && !ws.isPlayer) {
      wss.buzzerLock = null;
      sendToClients((client) => client !== ws, { type: "BUZZER_UNLOCKED" });
      return;
    }

    if (type === "STATE_SYNC") {
      wss.teams = Array.isArray(payload.teams) ? payload.teams : [];
      if (typeof wss.buzzerLock === "undefined") wss.buzzerLock = payload.buzzerLock || null;
      sendToClients((client) => client !== ws && !client.isPlayer, message);
      const safePayload = {
        activeScreen: payload.activeScreen,
        teams: wss.teams,
        buzzerLock: wss.buzzerLock
      };
      sendToClients((client) => client.isPlayer, { type: "STATE_SYNC", payload: safePayload });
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
  const ip = getLocalIP();
  console.log("\n=== FAMILY TV TRIVIA SERVER RUNNING ===");
  console.log(`TV Screen:     http://localhost:${port}`);
  console.log(`Host Remote:   http://${ip}:${port}/host.html`);
  console.log(`Player Buzzer: http://${ip}:${port}/buzzer.html`);
  console.log("Phones must be connected to the same Wi-Fi/LAN as this computer.\n");
});
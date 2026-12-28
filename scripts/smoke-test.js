const assert = require("node:assert/strict");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const vm = require("node:vm");
const WebSocket = require("ws");

const ROOT = path.resolve(__dirname, "..");
const PUBLIC_ROOT = path.join(ROOT, "public");
const DATA_ROOT = path.join(ROOT, "data");

function checkClientFiles() {
  const index = fs.readFileSync(path.join(PUBLIC_ROOT, "index.html"), "utf8");
  const localRefs = [
    ...index.matchAll(/<(?:script|link)\b[^>]*(?:src|href)=["']([^"']+)["'][^>]*>/gi)
  ].map((match) => match[1]).filter((url) => !/^(?:[a-z]+:|#|\/\/)/i.test(url));

  for (const url of localRefs) {
    const filePath = path.resolve(PUBLIC_ROOT, url.replace(/^\/+/, ""));
    assert.ok(filePath.startsWith(`${PUBLIC_ROOT}${path.sep}`), `Unsafe local reference: ${url}`);
    assert.ok(fs.existsSync(filePath), `Missing Index resource: ${url}`);
  }

  const data = JSON.parse(fs.readFileSync(path.join(DATA_ROOT, "data.json"), "utf8"));
  for (const item of [...data.brands, ...data.landmarks]) {
    if (!item.imageUrl) continue;
    const imagePath = path.resolve(PUBLIC_ROOT, item.imageUrl.replace(/^\/+/, ""));
    assert.ok(fs.existsSync(imagePath), `Missing game image: ${item.imageUrl}`);
  }

  for (const filename of fs.readdirSync(path.join(PUBLIC_ROOT, "js")).filter((name) => name.endsWith(".js"))) {
    const { status, stderr } = spawnSync(
      process.execPath,
      ["--check", path.join(PUBLIC_ROOT, "js", filename)],
      { encoding: "utf8" }
    );
    assert.equal(status, 0, `${filename} syntax check failed:\n${stderr}`);
  }

  for (const filename of ["host.html", "buzzer.html"]) {
    const html = fs.readFileSync(path.join(PUBLIC_ROOT, filename), "utf8");
    assert.match(html, /<meta name="viewport"/i, `${filename} is missing its mobile viewport`);
    assert.match(html, /<style\b[\s\S]*<\/style>/i, `${filename} is missing its embedded styles`);
    for (const script of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
      if (script[1].trim()) new vm.Script(script[1], { filename });
    }
  }

  for (const screenId of ["screen-groove-check", "screen-step-charades"]) {
    assert.ok(index.includes(`id="${screenId}"`), `Index is missing ${screenId}`);
  }

  const host = fs.readFileSync(path.join(PUBLIC_ROOT, "host.html"), "utf8");
  for (const screenId of ["screen-groove-check", "screen-step-charades"]) {
    assert.ok(host.includes(`activeScreen === "${screenId}"`), `Host does not handle ${screenId}`);
  }
  for (const command of ["DANCE_PREV", "DANCE_NEXT", "CHARADE_PREV", "CHARADE_NEXT"]) {
    assert.ok(host.includes(`send('${command}')`), `Host is missing ${command}`);
  }

  const dance = fs.readFileSync(path.join(PUBLIC_ROOT, "js", "games-mzansi-dance.js"), "utf8");
  for (const command of ['DANCE_PREV: "btn-groove-prev"', 'CHARADE_PREV: "btn-charade-prev"']) {
    assert.ok(dance.includes(command), `Dance game command is missing: ${command}`);
  }
  assert.ok(dance.includes("onTVSocketMessage((event) =>"), "Dance host commands are not reconnect-safe");

  for (const filename of fs.readdirSync(DATA_ROOT).filter((name) => name.endsWith(".json"))) {
    JSON.parse(fs.readFileSync(path.join(DATA_ROOT, filename), "utf8"));
  }
}

function waitForMessage(socket, type, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const onMessage = (raw) => {
      let message;
      try {
        message = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (message.type !== type) return;
      cleanup();
      resolve(message);
    };
    const onClose = () => {
      cleanup();
      reject(new Error(`Socket closed while waiting for ${type}`));
    };
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out waiting for ${type}`));
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timeout);
      socket.off("message", onMessage);
      socket.off("close", onClose);
    };
    socket.on("message", onMessage);
    socket.on("close", onClose);
  });
}

function waitForMessages(socket, type, count, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const messages = [];
    const onMessage = (raw) => {
      let message;
      try {
        message = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (message.type !== type) return;
      messages.push(message);
      if (messages.length < count) return;
      cleanup();
      resolve(messages);
    };
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out waiting for ${count} ${type} messages`));
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timeout);
      socket.off("message", onMessage);
    };
    socket.on("message", onMessage);
  });
}

function connectSocket(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    socket.once("open", () => resolve(socket));
    socket.once("error", reject);
  });
}

function startServer() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(ROOT, "src", "server.js")], {
      cwd: ROOT,
      env: { ...process.env, PORT: "0" },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let output = "";
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error(`Server did not start:\n${output}`));
    }, 8000);
    const onData = (chunk) => {
      output += chunk.toString();
      const match = output.match(/TV Screen:\s+http:\/\/localhost:(\d+)/);
      if (!match) return;
      clearTimeout(timeout);
      resolve({ child, port: Number(match[1]) });
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", (chunk) => { output += chunk.toString(); });
    child.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once("exit", (code) => {
      if (code !== null && !output.includes("TV Screen:")) {
        clearTimeout(timeout);
        reject(new Error(`Server exited with code ${code}:\n${output}`));
      }
    });
  });
}

async function checkServer() {
  const { child, port } = await startServer();
  const sockets = [];
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const resources = [
      "/", "/host.html", "/buzzer.html", "/css/styles.css",
      "/js/app.js", "/js/games-extra.js", "/js/games-chaos.js",
      "/js/games-mzansi-dance.js", "/assets/brands/acer.svg",
      "/data/data.json", "/data/games-extra.json",
      "/data/games-chaos.json", "/data/games-mzansi-dance.json"
    ];
    for (const resource of resources) {
      const response = await fetch(`${baseUrl}${resource}`);
      assert.equal(response.status, 200, `${resource} did not load`);
    }

    const qrResponse = await fetch(`${baseUrl}/api/host-qr`);
    assert.equal(qrResponse.status, 200, "Host QR endpoint failed");
    const qr = await qrResponse.json();
    assert.match(qr.url, /\/host\.html$/);
    assert.match(qr.qrDataUrl, /^data:image\/png;base64,/);

    const cloudQrResponse = await new Promise((resolve, reject) => {
      const request = http.get({
        hostname: "127.0.0.1",
        port,
        path: "/api/buzzer-qr",
        headers: { host: "family-night.onrender.com", "x-forwarded-proto": "https" }
      }, (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => { body += chunk; });
        response.on("end", () => resolve({ status: response.statusCode, body }));
      });
      request.once("error", reject);
    });
    assert.equal(cloudQrResponse.status, 200, "Cloud buzzer QR endpoint failed");
    const cloudQr = JSON.parse(cloudQrResponse.body);
    assert.equal(cloudQr.url, "https://family-night.onrender.com/buzzer.html");

    const traversal = await fetch(`${baseUrl}/data/%2e%2e%2fsrc%2fserver.js`);
    assert.ok(traversal.status >= 400, "Data route allowed traversal outside the data folder");
    assert.ok(!(await traversal.text()).includes("WebSocketServer"), "Traversal exposed server source");

    const wsUrl = `ws://127.0.0.1:${port}`;
    const host = await connectSocket(wsUrl);
    const tv = await connectSocket(wsUrl);
    const phoneA = await connectSocket(wsUrl);
    const phoneB = await connectSocket(wsUrl);
    sockets.push(host, tv, phoneA, phoneB);

    const teams = [
      { id: 1, name: "Team One", color: "#ef4444" },
      { id: 2, name: "Team Two", color: "#3b82f6" },
      { id: 3, name: "New Team", color: "#22c55e" }
    ];
    const tvSync = waitForMessage(tv, "STATE_SYNC");
    host.send(JSON.stringify({ type: "STATE_SYNC", payload: { activeScreen: "screen-hub", teams } }));
    await tvSync;

    const phoneSyncA = waitForMessage(phoneA, "STATE_SYNC");
    const phoneSyncB = waitForMessage(phoneB, "STATE_SYNC");
    host.send(JSON.stringify({ type: "STATE_SYNC", payload: { activeScreen: "screen-hub", teams } }));
    await Promise.all([phoneSyncA, phoneSyncB]);
    phoneA.send(JSON.stringify({ type: "REGISTER_PLAYER", payload: { teamId: 1 } }));
    phoneB.send(JSON.stringify({ type: "REGISTER_PLAYER", payload: { teamId: 2 } }));

    const locked = Promise.all([
      waitForMessage(host, "BUZZER_LOCKED"),
      waitForMessage(tv, "BUZZER_LOCKED"),
      waitForMessage(phoneA, "BUZZER_LOCKED"),
      waitForMessage(phoneB, "BUZZER_LOCKED")
    ]);
    phoneA.send(JSON.stringify({ type: "BUZZ_IN", payload: { teamId: 1 } }));
    const [hostLock] = await locked;
    assert.equal(hostLock.payload.teamId, 1);

    let duplicateLock = false;
    const detectDuplicate = (raw) => {
      try { duplicateLock ||= JSON.parse(raw.toString()).type === "BUZZER_LOCKED"; } catch {}
    };
    host.on("message", detectDuplicate);
    phoneB.send(JSON.stringify({ type: "BUZZ_IN", payload: { teamId: 2 } }));
    await new Promise((resolve) => setTimeout(resolve, 100));
    host.off("message", detectDuplicate);
    assert.equal(duplicateLock, false, "Second phone bypassed the buzzer lock");

    const unlocked = Promise.all([
      waitForMessage(phoneA, "BUZZER_UNLOCKED"),
      waitForMessage(phoneB, "BUZZER_UNLOCKED")
    ]);
    host.send(JSON.stringify({ type: "BUZZER_RESET" }));
    await unlocked;

    const latePhone = await connectSocket(wsUrl);
    sockets.push(latePhone);
    const latePhoneSync = waitForMessage(latePhone, "STATE_SYNC");
    latePhone.send(JSON.stringify({ type: "REQUEST_SYNC", payload: { role: "player" } }));
    const sync = await latePhoneSync;
    assert.deepEqual(sync.payload.teams.map((team) => team.name), ["Team One", "Team Two", "New Team"]);
    latePhone.send(JSON.stringify({ type: "REGISTER_PLAYER", payload: { teamId: 3 } }));
    const lateTeamLock = waitForMessage(host, "BUZZER_LOCKED");
    latePhone.send(JSON.stringify({ type: "BUZZ_IN", payload: { teamId: 3 } }));
    const lock = await lateTeamLock;
    assert.equal(lock.payload.teamId, 3);
    assert.equal(lock.payload.teamName, "New Team");
    const latePhoneUnlocked = waitForMessage(latePhone, "BUZZER_UNLOCKED");
    host.send(JSON.stringify({ type: "BUZZER_RESET" }));
    await latePhoneUnlocked;

    const danceLaunch = waitForMessage(tv, "LAUNCH_GAME");
    host.send(JSON.stringify({ type: "LAUNCH_GAME", payload: { game: "groove-check" } }));
    assert.equal((await danceLaunch).payload.game, "groove-check");

    const partyModeA = waitForMessage(phoneA, "PARTY_MODE");
    const partyModeB = waitForMessage(phoneB, "PARTY_MODE");
    host.send(JSON.stringify({ type: "PARTY_MODE", payload: { mode: "bluff-vote" } }));
    await Promise.all([partyModeA, partyModeB]);

    const votesReceived = waitForMessages(host, "BLUFF_VOTE", 2);
    phoneA.send(JSON.stringify({ type: "BLUFF_VOTE", payload: { choiceIdx: 0 } }));
    phoneB.send(JSON.stringify({ type: "BLUFF_VOTE", payload: { choiceIdx: 1 } }));
    const votes = await votesReceived;
    assert.equal(new Set(votes.map((vote) => vote.payload.playerId)).size, 2, "Votes from separate phones were not both accepted");
  } finally {
    sockets.forEach((socket) => socket.close());
    child.kill();
    await new Promise((resolve) => child.once("exit", resolve));
  }
}

async function main() {
  checkClientFiles();
  await checkServer();
  console.log("Smoke tests passed: resources, data, host wiring, phone voting, and buzzer relay.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

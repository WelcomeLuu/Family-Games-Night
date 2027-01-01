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
  assert.ok(index.includes('id="room-id-label"'), "TV hub does not show its room ID");
  assert.ok(index.includes('id="btn-close-room"'), "TV hub is missing its close-room control");

  const host = fs.readFileSync(path.join(PUBLIC_ROOT, "host.html"), "utf8");
  assert.ok(host.includes('id="host-room-id"'), "Host remote does not show its TV room");
  assert.ok(host.includes("Math.random() * 1_000"), "Host reconnects do not use jittered backoff");
  assert.ok(host.includes('id="round-timer"'), "Host remote does not show the synchronized timer");
  const buzzer = fs.readFileSync(path.join(PUBLIC_ROOT, "buzzer.html"), "utf8");
  assert.ok(buzzer.includes('id="room-id-badge"'), "Player buzzer does not show its TV room");
  assert.ok(buzzer.includes('navigator.wakeLock.request("screen")'), "Player buzzer does not request a screen wake lock");
  assert.ok(buzzer.includes("Math.random() * 1_000"), "Player buzzer reconnects do not use jittered backoff");
  assert.ok(buzzer.includes('id="round-timer"'), "Player buzzer does not show the synchronized timer");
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
  assert.ok(dance.includes("www.youtube-nocookie.com/embed/"), "Dance example videos do not use YouTube's privacy-enhanced embed");
  assert.ok(dance.includes("function ensureDancePack()"), "Dance data is not lazy-loaded");
  const extra = fs.readFileSync(path.join(PUBLIC_ROOT, "js", "games-extra.js"), "utf8");
  const chaosPack = fs.readFileSync(path.join(PUBLIC_ROOT, "js", "games-chaos.js"), "utf8");
  assert.ok(extra.includes("function ensureExtraGames()"), "Extra game data is not lazy-loaded");
  assert.ok(chaosPack.includes("function ensureChaosPack()"), "Chaos game data is not lazy-loaded");
  assert.ok(!extra.includes("const extraGamesReady = (async"), "Extra data is fetched eagerly");
  assert.ok(!chaosPack.includes("const chaosPackReady = (async"), "Chaos data is fetched eagerly");
  const app = fs.readFileSync(path.join(PUBLIC_ROOT, "js", "app.js"), "utf8");
  assert.ok(app.includes("function preloadUpcomingImages"), "Next-round images are not preloaded on demand");
  assert.ok(app.includes("preloadUpcomingImages(list, state.brandIndex)"));
  assert.ok(app.includes("preloadUpcomingImages(list, state.landmarkIndex)"));
  assert.ok(app.includes("publishBuzzerMessage(\"SCORE_DELTA\""), "Score changes are not sent as delta packets");
  assert.ok(app.includes("}, 300);"), "Local state writes are not debounced");
  assert.ok(index.includes('id="btn-charade-example"'), "Step Charades is missing its example-video control");
  const danceData = JSON.parse(fs.readFileSync(path.join(DATA_ROOT, "games-mzansi-dance.json"), "utf8"));
  assert.equal(danceData.grooveCheck.length, 16, "Expected 16 Groove Check clips");
  assert.ok(danceData.grooveCheck.every((move) =>
    /^[\w-]{11}$/.test(move.exampleVideoId) && Number.isInteger(move.exampleVideoSeconds) && move.exampleVideoSeconds > 0
  ), "A Groove Check move is missing valid example clip data");
  assert.ok(danceData.stepCharades.some((move) => move.exampleVideoId), "Step Charades has no matching example clips");
  const chaos = fs.readFileSync(path.join(PUBLIC_ROOT, "js", "games-chaos.js"), "utf8");
  assert.ok(chaos.includes('startChaosTimer("num-timer", 25, 3)'), "Number Panic timer is not 25 seconds");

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

function requestHttp(port, pathname, headers = {}) {
  return new Promise((resolve, reject) => {
    const request = http.get({ hostname: "127.0.0.1", port, path: pathname, headers }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve({
        status: response.statusCode,
        headers: response.headers,
        body: Buffer.concat(chunks)
      }));
    });
    request.once("error", reject);
  });
}

function startServer() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(ROOT, "src", "server.js")], {
      cwd: ROOT,
      env: { ...process.env, PORT: "0", ROOM_IDLE_TTL_MS: "3000", HEARTBEAT_INTERVAL_MS: "200" },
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
    const initialHealth = await fetch(`${baseUrl}/healthz`);
    assert.equal(initialHealth.status, 200, "Health endpoint did not respond");
    assert.deepEqual(await initialHealth.json(), {
      status: "ok",
      activeRooms: 0,
      activeSockets: 0,
      playerSockets: 0
    });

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
      assert.ok(response.headers.get("cache-control"), `${resource} is missing cache policy`);
    }
    for (const resource of ["/", "/host.html", "/buzzer.html", "/js/app.js"]) {
      const response = await requestHttp(port, resource);
      assert.equal(response.status, 200, `${resource} did not load`);
      assert.equal(response.headers["cache-control"], "no-cache", `${resource} can remain stale after a deploy`);
      assert.ok(response.headers.etag, `${resource} is missing an ETag`);
      const revalidated = await requestHttp(port, resource, { "if-none-match": response.headers.etag });
      assert.equal(revalidated.status, 304, `${resource} ETag did not trigger revalidation`);
      assert.equal(revalidated.headers["cache-control"], "no-cache");
    }
    const cachedImage = await requestHttp(port, "/assets/brands/acer.svg");
    assert.equal(cachedImage.headers["cache-control"], "public, max-age=300", "Static image caching was changed");
    const compressed = await requestHttp(port, "/data/games-extra.json", { "accept-encoding": "gzip" });
    assert.equal(compressed.status, 200);
    assert.equal(compressed.headers["content-encoding"], "gzip", "Static JSON was not compressed");
    assert.equal(compressed.body[0], 0x1f, "Compressed JSON is not gzip encoded");
    assert.equal(compressed.headers.vary, "Accept-Encoding");
    const cachedData = await fetch(`${baseUrl}/data/games-extra.json`, {
      headers: { "if-none-match": compressed.headers.etag }
    });
    assert.equal(cachedData.status, 304, "Static asset ETag did not produce a cache hit");

    const sessionResponse = await fetch(`${baseUrl}/api/sessions`, { method: "POST" });
    assert.equal(sessionResponse.status, 201, "Game session could not be created");
    const { roomId } = await sessionResponse.json();
    assert.match(roomId, /^[0-9a-f-]{36}$/i, "Game session ID is invalid");
    const sessionCheck = await fetch(`${baseUrl}/api/sessions/${roomId}`);
    assert.equal(sessionCheck.status, 200, "Created game session could not be restored");

    const qrResponse = await fetch(`${baseUrl}/api/host-qr?room=${roomId}`);
    assert.equal(qrResponse.status, 200, "Host QR endpoint failed");
    const qr = await qrResponse.json();
    assert.match(qr.url, new RegExp(`/host\\.html\\?room=${roomId}$`));
    assert.match(qr.qrDataUrl, /^data:image\/png;base64,/);

    const localBuzzerQrResponse = await fetch(`${baseUrl}/api/buzzer-qr?room=${roomId}`);
    assert.equal(localBuzzerQrResponse.status, 200, "Player Buzzer QR endpoint failed");
    const localBuzzerQr = await localBuzzerQrResponse.json();
    assert.equal(new URL(localBuzzerQr.url).pathname, "/buzzer.html");
    assert.equal(new URL(localBuzzerQr.url).searchParams.get("room"), roomId);
    assert.match(localBuzzerQr.qrDataUrl, /^data:image\/png;base64,/);

    const cloudQrResponse = await new Promise((resolve, reject) => {
      const request = http.get({
        hostname: "127.0.0.1",
        port,
        path: `/api/buzzer-qr?room=${roomId}`,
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
    assert.equal(cloudQr.url, `https://family-night.onrender.com/buzzer.html?room=${roomId}`);

    const traversal = await fetch(`${baseUrl}/data/%2e%2e%2fsrc%2fserver.js`);
    assert.ok(traversal.status >= 400, "Data route allowed traversal outside the data folder");
    assert.ok(!(await traversal.text()).includes("WebSocketServer"), "Traversal exposed server source");

    const buzzerRoomId = new URL(localBuzzerQr.url).searchParams.get("room");
    const wsUrl = `ws://127.0.0.1:${port}?room=${encodeURIComponent(buzzerRoomId)}`;
    const host = await connectSocket(wsUrl);
    const tv = await connectSocket(wsUrl);
    const phoneA = await connectSocket(wsUrl);
    const phoneB = await connectSocket(wsUrl);
    sockets.push(host, tv, phoneA, phoneB);
    const connectedHealth = await (await fetch(`${baseUrl}/healthz`)).json();
    assert.equal(connectedHealth.activeSockets, 4, "Health endpoint did not count connected sockets");

    const teams = [
      { id: 1, name: "Team One", color: "#ef4444", members: ["Player One", "Player Two"] },
      { id: 2, name: "Team Two", color: "#3b82f6", members: ["Player Three"] },
      { id: 3, name: "New Team", color: "#22c55e", members: ["Player Four"] }
    ];
    const tvSync = waitForMessage(tv, "STATE_SYNC");
    host.send(JSON.stringify({ type: "STATE_SYNC", payload: { activeScreen: "screen-hub", teams } }));
    assert.equal((await tvSync).payload.roomId, roomId);

    const phoneSyncA = waitForMessage(phoneA, "STATE_SYNC");
    const phoneSyncB = waitForMessage(phoneB, "STATE_SYNC");
    phoneA.send(JSON.stringify({ type: "REQUEST_SYNC", payload: { role: "player" } }));
    phoneB.send(JSON.stringify({ type: "REQUEST_SYNC", payload: { role: "player" } }));
    const playerSyncs = await Promise.all([phoneSyncA, phoneSyncB]);
    assert.ok(playerSyncs.every((sync) => sync.payload.roomId === roomId), "Buzzer received state for another room");
    phoneA.send(JSON.stringify({ type: "REGISTER_PLAYER", payload: { roomId, teamId: 1, memberIndex: 0 } }));
    phoneB.send(JSON.stringify({ type: "REGISTER_PLAYER", payload: { roomId, teamId: 2, memberIndex: 0 } }));
    const registeredHealth = await (await fetch(`${baseUrl}/healthz`)).json();
    assert.equal(registeredHealth.playerSockets, 2, "Health endpoint did not count registered buzzer players");

    const sameTeamLock = waitForMessage(host, "BUZZER_LOCKED");
    phoneB.send(JSON.stringify({ type: "REGISTER_PLAYER", payload: { roomId, teamId: 1, memberIndex: 1 } }));
    phoneB.send(JSON.stringify({ type: "BUZZ_IN", payload: { teamId: 1, memberIndex: 1 } }));
    const sameTeamWinner = await sameTeamLock;
    assert.equal(sameTeamWinner.payload.playerName, "Player Two");
    assert.equal(sameTeamWinner.payload.memberIndex, 1, "Buzzer did not identify the selected member");
    const sameTeamUnlock = Promise.all([
      waitForMessage(phoneA, "BUZZER_UNLOCKED"),
      waitForMessage(phoneB, "BUZZER_UNLOCKED")
    ]);
    host.send(JSON.stringify({ type: "BUZZER_RESET" }));
    await sameTeamUnlock;
    phoneB.send(JSON.stringify({ type: "REGISTER_PLAYER", payload: { roomId, teamId: 2, memberIndex: 0 } }));

    let unchangedPlayerSyncs = 0;
    const countUnchangedPlayerSyncs = (raw) => {
      try {
        if (JSON.parse(raw.toString()).type === "STATE_SYNC") unchangedPlayerSyncs++;
      } catch {}
    };
    phoneA.on("message", countUnchangedPlayerSyncs);
    const tvContextSync = waitForMessage(tv, "STATE_SYNC");
    host.send(JSON.stringify({ type: "STATE_SYNC", payload: {
      activeScreen: "screen-feud",
      teams,
      context: { question: "Context-only change" }
    } }));
    await tvContextSync;
    await new Promise((resolve) => setTimeout(resolve, 100));
    phoneA.off("message", countUnchangedPlayerSyncs);
    assert.equal(unchangedPlayerSyncs, 0, "Context-only host updates resent full state to players");

    await new Promise((resolve) => setTimeout(resolve, 1000));
    const timerEndsAt = Date.now() + 15_000;
    const timerStart = waitForMessage(phoneA, "TIMER_START");
    const timerStartForRemote = waitForMessage(tv, "TIMER_START");
    host.send(JSON.stringify({ type: "TIMER_START", payload: { endsAt: timerEndsAt } }));
    assert.equal((await timerStart).payload.endsAt, timerEndsAt);
    assert.equal((await timerStartForRemote).payload.endsAt, timerEndsAt);
    const timerSync = waitForMessage(phoneA, "STATE_SYNC");
    phoneA.send(JSON.stringify({ type: "REQUEST_SYNC", payload: { role: "player" } }));
    assert.equal((await timerSync).payload.timerEndsAt, timerEndsAt);
    const timerStop = waitForMessage(phoneA, "TIMER_STOP");
    const timerStopForRemote = waitForMessage(tv, "TIMER_STOP");
    host.send(JSON.stringify({ type: "TIMER_STOP" }));
    await timerStop;
    await timerStopForRemote;

    const scoreDelta = waitForMessage(phoneA, "SCORE_DELTA");
    host.send(JSON.stringify({ type: "SCORE_DELTA", payload: { teamId: 1, delta: 17 } }));
    assert.equal((await scoreDelta).payload.score, 17, "Score delta was not relayed");
    const scoreSync = waitForMessage(phoneA, "STATE_SYNC");
    phoneA.send(JSON.stringify({ type: "REQUEST_SYNC", payload: { role: "player" } }));
    assert.equal((await scoreSync).payload.teams[0].score, 17, "Server did not retain score delta state");
    const scoreRollback = waitForMessage(phoneA, "SCORE_DELTA");
    host.send(JSON.stringify({ type: "SCORE_DELTA", payload: { teamId: 1, delta: -17 } }));
    assert.equal((await scoreRollback).payload.score, 0);

    await new Promise((resolve) => setTimeout(resolve, 1000));

    const locked = Promise.all([
      waitForMessage(host, "BUZZER_LOCKED"),
      waitForMessage(tv, "BUZZER_LOCKED"),
      waitForMessage(phoneA, "BUZZER_LOCKED"),
      waitForMessage(phoneB, "BUZZER_LOCKED")
    ]);
    phoneA.send(JSON.stringify({ type: "BUZZ_IN", payload: { teamId: 1, memberIndex: 0 } }));
    const [hostLock] = await locked;
    assert.equal(hostLock.payload.teamId, 1);
    assert.equal(hostLock.payload.playerName, "Player One");

    let duplicateLock = false;
    const detectDuplicate = (raw) => {
      try { duplicateLock ||= JSON.parse(raw.toString()).type === "BUZZER_LOCKED"; } catch {}
    };
    host.on("message", detectDuplicate);
    phoneB.send(JSON.stringify({ type: "BUZZ_IN", payload: { teamId: 2, memberIndex: 0 } }));
    await new Promise((resolve) => setTimeout(resolve, 100));
    host.off("message", detectDuplicate);
    assert.equal(duplicateLock, false, "Second phone bypassed the buzzer lock");

    const unlocked = Promise.all([
      waitForMessage(phoneA, "BUZZER_UNLOCKED"),
      waitForMessage(phoneB, "BUZZER_UNLOCKED")
    ]);
    host.send(JSON.stringify({ type: "BUZZER_RESET" }));
    await unlocked;

    const sleepingPhone = await connectSocket(wsUrl);
    sockets.push(sleepingPhone);
    const initialSleepingSync = waitForMessage(sleepingPhone, "STATE_SYNC");
    sleepingPhone.send(JSON.stringify({ type: "REQUEST_SYNC", payload: { role: "player" } }));
    await initialSleepingSync;
    sleepingPhone.send(JSON.stringify({ type: "REGISTER_PLAYER", payload: { roomId, teamId: 2, memberIndex: 0 } }));
    await new Promise((resolve) => setTimeout(resolve, 50));

    let simultaneousLockCount = 0;
    const countSimultaneousLocks = (raw) => {
      try {
        if (JSON.parse(raw.toString()).type === "BUZZER_LOCKED") simultaneousLockCount++;
      } catch {}
    };
    host.on("message", countSimultaneousLocks);
    const simultaneousLock = Promise.all([
      waitForMessage(host, "BUZZER_LOCKED"),
      waitForMessage(sleepingPhone, "BUZZER_LOCKED")
    ]);
    phoneA.send(JSON.stringify({ type: "BUZZ_IN", payload: { teamId: 1, memberIndex: 0 } }));
    phoneB.send(JSON.stringify({ type: "BUZZ_IN", payload: { teamId: 2, memberIndex: 0 } }));
    const [winningLock, sleepingPhoneLock] = await simultaneousLock;
    assert.equal(sleepingPhoneLock.payload.teamId, winningLock.payload.teamId);
    await new Promise((resolve) => setTimeout(resolve, 100));
    host.off("message", countSimultaneousLocks);
    assert.equal(simultaneousLockCount, 1, "Simultaneous buzzes produced more than one winner");
    const recoveryEndsAt = Date.now() + 60_000;
    const sleepTimerStart = waitForMessage(sleepingPhone, "TIMER_START");
    host.send(JSON.stringify({ type: "TIMER_START", payload: { endsAt: recoveryEndsAt } }));
    assert.equal((await sleepTimerStart).payload.endsAt, recoveryEndsAt);
    const sleepingPhoneClosed = new Promise((resolve) => sleepingPhone.once("close", resolve));
    sleepingPhone.close();
    await sleepingPhoneClosed;
    const reconnectedPhone = await connectSocket(wsUrl);
    sockets.push(reconnectedPhone);
    const recoveredState = waitForMessage(reconnectedPhone, "STATE_SYNC");
    reconnectedPhone.send(JSON.stringify({ type: "REQUEST_SYNC", payload: { role: "player" } }));
    const recoverySync = await recoveredState;
    assert.equal(recoverySync.payload.buzzerLock.teamId, winningLock.payload.teamId, "Reconnect sync did not restore the buzzer lock");
    assert.equal(recoverySync.payload.timerEndsAt, recoveryEndsAt, "Reconnect sync did not restore the active timer");
    const simultaneousUnlock = waitForMessage(phoneA, "BUZZER_UNLOCKED");
    host.send(JSON.stringify({ type: "BUZZER_RESET" }));
    await simultaneousUnlock;
    host.send(JSON.stringify({ type: "TIMER_STOP" }));
    await new Promise((resolve) => setTimeout(resolve, 1000));

    const ratePhone = await connectSocket(wsUrl);
    sockets.push(ratePhone);
    const rateSyncs = waitForMessages(ratePhone, "STATE_SYNC", 5);
    const rateWarning = waitForMessage(ratePhone, "RATE_LIMITED");
    for (let index = 0; index < 6; index++) {
      ratePhone.send(JSON.stringify({ type: "REQUEST_SYNC", payload: { role: "player" } }));
    }
    assert.equal((await rateSyncs).length, 5, "Per-socket rate limit allowed excess messages");
    assert.equal((await rateWarning).payload.retryAfterMs, 1000);

    const zombie = new WebSocket(wsUrl, { autoPong: false });
    sockets.push(zombie);
    await new Promise((resolve, reject) => {
      zombie.once("open", resolve);
      zombie.once("error", reject);
    });
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Heartbeat did not terminate an unresponsive socket")), 2000);
      zombie.once("close", () => {
        clearTimeout(timeout);
        resolve();
      });
    });
    const healthAfterZombie = await (await fetch(`${baseUrl}/healthz`)).json();
    assert.equal(healthAfterZombie.activeSockets, 6, "Heartbeat did not remove the zombie socket from its room");

    const latePhone = await connectSocket(wsUrl);
    sockets.push(latePhone);
    const latePhoneSync = waitForMessage(latePhone, "STATE_SYNC");
    latePhone.send(JSON.stringify({ type: "REQUEST_SYNC", payload: { role: "player" } }));
    const sync = await latePhoneSync;
    assert.equal(sync.payload.roomId, roomId, "Buzzer QR joined a different room than the TV");
    assert.deepEqual(sync.payload.teams.map((team) => team.name), ["Team One", "Team Two", "New Team"]);
    const mismatchedRegistration = waitForMessage(latePhone, "PLAYER_REGISTRATION_ERROR");
    latePhone.send(JSON.stringify({ type: "REGISTER_PLAYER", payload: { roomId: "00000000-0000-4000-8000-000000000000", teamId: 3 } }));
    const mismatchError = await mismatchedRegistration;
    assert.equal(mismatchError.payload.code, "ROOM_MISMATCH");
    assert.match(mismatchError.payload.message, /different TV room/i);
    const missingTeam = waitForMessage(latePhone, "PLAYER_REGISTRATION_ERROR");
    latePhone.send(JSON.stringify({ type: "REGISTER_PLAYER", payload: { roomId, teamId: 999 } }));
    assert.equal((await missingTeam).payload.code, "TEAM_NOT_FOUND");
    const missingMember = waitForMessage(latePhone, "PLAYER_REGISTRATION_ERROR");
    latePhone.send(JSON.stringify({ type: "REGISTER_PLAYER", payload: { roomId, teamId: 3, memberIndex: 7 } }));
    assert.equal((await missingMember).payload.code, "MEMBER_NOT_FOUND");
    await new Promise((resolve) => setTimeout(resolve, 1000));
    latePhone.send(JSON.stringify({ type: "REGISTER_PLAYER", payload: { roomId, teamId: 3, memberIndex: 0 } }));
    const lateTeamLock = waitForMessage(host, "BUZZER_LOCKED");
    latePhone.send(JSON.stringify({ type: "BUZZ_IN", payload: { teamId: 3, memberIndex: 0 } }));
    const lock = await lateTeamLock;
    assert.equal(lock.payload.teamId, 3);
    assert.equal(lock.payload.teamName, "New Team");
    assert.equal(lock.payload.playerName, "Player Four");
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

    const otherSessionResponse = await fetch(`${baseUrl}/api/sessions`, { method: "POST" });
    assert.equal(otherSessionResponse.status, 201);
    const otherRoomId = (await otherSessionResponse.json()).roomId;
    const otherBuzzerQrResponse = await fetch(`${baseUrl}/api/buzzer-qr?room=${otherRoomId}`);
    assert.equal(otherBuzzerQrResponse.status, 200);
    const otherBuzzerQr = await otherBuzzerQrResponse.json();
    assert.equal(new URL(otherBuzzerQr.url).searchParams.get("room"), otherRoomId);
    assert.notEqual(otherBuzzerQr.url, localBuzzerQr.url, "Different TV rooms received the same buzzer QR URL");
    const otherWsUrl = `ws://127.0.0.1:${port}?room=${otherRoomId}`;
    const otherHost = await connectSocket(otherWsUrl);
    const otherTv = await connectSocket(otherWsUrl);
    const otherPhone = await connectSocket(otherWsUrl);
    sockets.push(otherHost, otherTv, otherPhone);
    const otherTeams = [{ id: 8, name: "Separate Session", color: "#a855f7" }];
    let leakedSessionState = false;
    const detectLeakedState = (raw) => {
      try {
        const message = JSON.parse(raw.toString());
        leakedSessionState ||= message.type === "STATE_SYNC" &&
          message.payload.teams?.some((team) => team.name === "Separate Session");
      } catch {}
    };
    tv.on("message", detectLeakedState);
    const otherTvSync = waitForMessage(otherTv, "STATE_SYNC");
    otherHost.send(JSON.stringify({ type: "STATE_SYNC", payload: { activeScreen: "screen-hub", teams: otherTeams } }));
    await otherTvSync;
    const otherSync = waitForMessage(otherPhone, "STATE_SYNC");
    otherPhone.send(JSON.stringify({ type: "REQUEST_SYNC", payload: { role: "player" } }));
    const otherPhoneSync = await otherSync;
    assert.equal(otherPhoneSync.payload.roomId, otherRoomId);
    assert.deepEqual(otherPhoneSync.payload.teams.map((team) => team.name), ["Separate Session"]);
    await new Promise((resolve) => setTimeout(resolve, 100));
    tv.off("message", detectLeakedState);
    assert.equal(leakedSessionState, false, "A session's state leaked to another TV");

    const manyPhones = await Promise.all(
      Array.from({ length: 52 }, () => connectSocket(wsUrl))
    );
    sockets.push(...manyPhones);
    const registeredSyncs = manyPhones.map((phone, index) => {
      const sync = waitForMessage(phone, "STATE_SYNC");
      phone.send(JSON.stringify({ type: "REGISTER_PLAYER", payload: { roomId, teamId: index % 2 + 1, memberIndex: 0 } }));
      phone.send(JSON.stringify({ type: "REQUEST_SYNC", payload: { role: "player" } }));
      return sync;
    });
    const massSyncs = await Promise.all(registeredSyncs);
    assert.ok(massSyncs.every((sync) => sync.payload.teams.length === teams.length));
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const massPartyMessages = manyPhones.map((phone) => waitForMessage(phone, "PARTY_MODE"));
    host.send(JSON.stringify({ type: "PARTY_MODE", payload: { mode: "bluff-vote" } }));
    await Promise.all(massPartyMessages);

    const roomSync = waitForMessage(otherPhone, "STATE_SYNC");
    otherPhone.send(JSON.stringify({ type: "REQUEST_SYNC", payload: { role: "player" } }));
    await roomSync;
    const reservedRooms = await Promise.all(Array.from({ length: 48 }, async () => {
      const response = await fetch(`${baseUrl}/api/sessions`, { method: "POST" });
      assert.equal(response.status, 201, "Server rejected a room before reaching capacity");
      return (await response.json()).roomId;
    }));
    const fullResponse = await fetch(`${baseUrl}/api/sessions`, { method: "POST" });
    assert.equal(fullResponse.status, 503, "Server accepted a TV room beyond its 50-room limit");
    assert.match((await fullResponse.json()).error, /50 game rooms are in use/i);

    const closedNotification = waitForMessage(otherPhone, "ROOM_CLOSED");
    const closeResponse = await fetch(`${baseUrl}/api/sessions/${otherRoomId}`, { method: "DELETE" });
    assert.equal(closeResponse.status, 200, "Host could not close its room");
    await closedNotification;
    assert.equal((await fetch(`${baseUrl}/api/sessions/${otherRoomId}`)).status, 404);

    assert.equal((await fetch(`${baseUrl}/api/sessions/${reservedRooms[0]}`, { method: "DELETE" })).status, 200);
    const idleRoomResponse = await fetch(`${baseUrl}/api/sessions`, { method: "POST" });
    assert.equal(idleRoomResponse.status, 201);
    const idleRoomId = (await idleRoomResponse.json()).roomId;
    await new Promise((resolve) => setTimeout(resolve, 4000));
    assert.equal((await fetch(`${baseUrl}/api/sessions/${idleRoomId}`)).status, 404, "Inactive room survived the two-hour timeout");
    assert.equal((await fetch(`${baseUrl}/api/sessions/${roomId}`)).status, 200, "Room with connected clients expired despite active sockets");
    assert.equal((await fetch(`${baseUrl}/api/sessions`, { method: "POST" })).status, 201, "Expired room did not free a slot");
  } finally {
    sockets.forEach((socket) => socket.close());
    child.kill();
    await new Promise((resolve) => child.once("exit", resolve));
  }
}

async function main() {
  checkClientFiles();
  await checkServer();
  console.log("Smoke tests passed: health, compression, rate limits, heartbeat cleanup, isolated rooms, and 55 clients.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

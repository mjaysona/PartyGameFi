(() => {
  const STORAGE_KEY = "partygamefi_state_v1";

  const defaultState = () => ({
    nextPlayerId: 1,
    nextGameId: 1,
    lastPrizePerWin: 0,
    players: [], // [{ id: 1, name: "Alice" }]
    activeGame: null, // { id, startedAt, prizePerWin, playerIds: [1, 2], wins: { "1": 2, "2": 0 }, rounds: [1, 1] }
    history: [], // [{ id, startedAt, endedAt, prizePerWin, results: [{ id, name, wins, winnings }], totalRounds }]
    lastEndedGame: null
  });

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return {
        ...defaultState(),
        ...parsed,
        players: Array.isArray(parsed.players) ? parsed.players : [],
        history: Array.isArray(parsed.history) ? parsed.history : []
      };
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  let state = loadState();
  let noticeTimer = null;

  // DOM elements
  const netBadge = document.getElementById("net-badge");
  const installBtn = document.getElementById("install-btn");
  const globalNotice = document.getElementById("global-notice");

  const lobbyView = document.getElementById("lobby-view");
  const gameView = document.getElementById("game-view");
  const summaryView = document.getElementById("summary-view");

  const resumeGameCard = document.getElementById("resume-game-card");
  const resumeGameTitle = document.getElementById("resume-game-title");
  const resumeGameMeta = document.getElementById("resume-game-meta");
  const resumeGameBtn = document.getElementById("resume-game-btn");
  const newGameCard = document.getElementById("new-game-card");
  const prizePerWinInput = document.getElementById("prize-per-win-input");
  const startGameBtn = document.getElementById("start-game-btn");
  const lobbyRegisterForm = document.getElementById("lobby-register-form");
  const lobbyPlayerInput = document.getElementById("lobby-player-input");
  const rosterCount = document.getElementById("roster-count");
  const lobbyRosterContainer = document.getElementById("lobby-roster-container");
  const historyCount = document.getElementById("history-count");
  const historyContainer = document.getElementById("history-container");
  const clearAllBtn = document.getElementById("clear-all-btn");

  const activeGameTitle = document.getElementById("active-game-title");
  const activeGameMeta = document.getElementById("active-game-meta");
  const gameHomeBtn = document.getElementById("game-home-btn");
  const openJoinModalBtn = document.getElementById("open-join-modal-btn");
  const joinModal = document.getElementById("join-modal");
  const closeJoinModalBtn = document.getElementById("close-join-modal-btn");
  const addJoinPlayerBtn = document.getElementById("add-join-player-btn");
  const confirmModal = document.getElementById("confirm-modal");
  const confirmModalTitle = document.getElementById("confirm-modal-title");
  const confirmModalMessage = document.getElementById("confirm-modal-message");
  const confirmCancelBtn = document.getElementById("confirm-cancel-btn");
  const confirmOkBtn = document.getElementById("confirm-ok-btn");
  const newGameModal = document.getElementById("new-game-modal");
  const summaryNewGameForm = document.getElementById("summary-new-game-form");
  const modalPrizeInput = document.getElementById("modal-prize-input");
  const modalAllPlayersNote = document.getElementById("modal-all-players-note");
  const cancelNewGameModalBtn = document.getElementById("cancel-new-game-modal-btn");
  const endGameBtn = document.getElementById("end-game-btn");
  const roundBadge = document.getElementById("round-badge");
  const winFormArea = document.getElementById("win-form-area");
  const winEmptyMsg = document.getElementById("win-empty-msg");
  const recordWinForm = document.getElementById("record-win-form");
  const winnerSelect = document.getElementById("winner-select");
  const undoWinBtn = document.getElementById("undo-win-btn");
  const gameJoinForm = document.getElementById("game-join-form");
  const gamePlayerInput = document.getElementById("game-player-input");
  const liveScoreboardContainer = document.getElementById("live-scoreboard-container");

  const summaryTitle = document.getElementById("summary-title");
  const summaryBanner = document.getElementById("summary-banner");
  const summaryTableContainer = document.getElementById("summary-table-container");
  const summaryNewGameBtn = document.getElementById("summary-new-game-btn");
  const summaryHomeBtn = document.getElementById("summary-home-btn");

  function showNotice(message, type = "ok") {
    globalNotice.textContent = message;
    globalNotice.className = `notice show ${type}`;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => {
      globalNotice.className = "notice";
    }, 4000);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatPeso(amount) {
    const num = Number(amount) || 0;
    const hasDecimals = Math.round(num * 100) % 100 !== 0;
    return `₱${num.toLocaleString("en-PH", {
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: 2
    })}`;
  }

  function normalizeName(name) {
    return name.trim().replace(/\s+/g, " ");
  }

  function findPlayerByName(name) {
    const target = normalizeName(name).toLowerCase();
    return state.players.find((p) => p.name.toLowerCase() === target) || null;
  }

  function getPlayerById(id) {
    return state.players.find((p) => p.id === id) || null;
  }

  function registerOrFindPlayer(rawName) {
    const clean = normalizeName(rawName);
    if (!clean) return { error: "Please enter a player name." };

    const existing = findPlayerByName(clean);
    if (existing) {
      return { player: existing, isExisting: true };
    }

    const player = { id: state.nextPlayerId, name: clean };
    state.nextPlayerId += 1;
    state.players.push(player);
    saveState();
    return { player, isExisting: false };
  }

  function navigate(hash) {
    if (window.location.hash !== hash) {
      window.location.hash = hash;
    } else {
      render();
    }
  }

  function parseRoute() {
    const hash = window.location.hash || "#/";
    const gameMatch = hash.match(/^#\/game\/(\d+)$/);
    if (gameMatch) {
      return { view: "game", id: Number(gameMatch[1]) };
    }
    const summaryMatch = hash.match(/^#\/summary\/(\d+)$/);
    if (summaryMatch) {
      return { view: "summary", id: Number(summaryMatch[1]) };
    }
    return { view: "home", id: null };
  }

  function startNewGame(options = {}) {
    if (state.activeGame) {
      navigate(`#/game/${state.activeGame.id}`);
      return;
    }

    const rawVal =
      typeof options.prizePerWin === "number"
        ? options.prizePerWin
        : parseFloat(prizePerWinInput.value);
    const prizePerWin = Number.isFinite(rawVal) && rawVal >= 0 ? rawVal : 0;

    // Automatically include all registered players in every session
    const initialPlayerIds = state.players.map((p) => p.id);
    const initialWins = {};
    for (const id of initialPlayerIds) {
      initialWins[id] = 0;
    }

    state.lastPrizePerWin = prizePerWin;
    state.activeGame = {
      id: state.nextGameId,
      startedAt: new Date().toISOString(),
      prizePerWin,
      playerIds: initialPlayerIds,
      wins: initialWins,
      rounds: []
    };
    state.nextGameId += 1;
    state.lastEndedGame = null;
    saveState();

    if (initialPlayerIds.length) {
      showNotice(
        `Game #${state.activeGame.id} started (${formatPeso(prizePerWin)} / win) with all ${initialPlayerIds.length} player${initialPlayerIds.length === 1 ? "" : "s"}!`,
        "ok"
      );
    } else {
      showNotice(
        `Game #${state.activeGame.id} started (${formatPeso(prizePerWin)} / win)!`,
        "ok"
      );
    }
    navigate(`#/game/${state.activeGame.id}`);
  }

  function joinPlayerToActiveGame(player, wasExisting) {
    const game = state.activeGame;
    if (!game) return;

    if (game.playerIds.includes(player.id)) {
      showNotice(`Player #${player.id} ${player.name} is already in this game.`, "warn");
      return;
    }

    game.playerIds.push(player.id);
    if (typeof game.wins[player.id] !== "number") {
      game.wins[player.id] = 0;
    }
    saveState();

    if (wasExisting) {
      showNotice(
        `Already registered! Joined #${player.id} ${player.name} using existing ID.`,
        "warn"
      );
    } else {
      showNotice(`Registered #${player.id} ${player.name} and joined the game!`, "ok");
    }
    render();
  }

  function buildStandings(game) {
    const prize = Number(game.prizePerWin) || 0;
    const rows = game.playerIds
      .map((id) => {
        const player = getPlayerById(id);
        const wins = typeof game.wins[id] === "number" ? game.wins[id] : 0;
        return {
          id,
          name: player ? player.name : `Player ${id}`,
          wins,
          winnings: wins * prize
        };
      })
      .sort((a, b) => b.wins - a.wins || a.id - b.id);
    return rows;
  }

  function renderScoreTable(rows, emptyText, showId = true) {
    if (!rows.length) {
      return `<div class="empty">${escapeHtml(emptyText)}</div>`;
    }
    const maxWins = Math.max(...rows.map((r) => r.wins));
    const body = rows
      .map((r) => {
        const isLeader = maxWins > 0 && r.wins === maxWins;
        const winnings = typeof r.winnings === "number" ? r.winnings : 0;
        return `
          <tr class="${isLeader ? "leader-row" : ""}">
            ${showId ? `<td class="col-id">#${r.id}</td>` : ""}
            <td>${escapeHtml(r.name)}${isLeader ? " ★" : ""}</td>
            <td class="col-wins">${r.wins}</td>
            <td class="col-peso">${formatPeso(winnings)}</td>
          </tr>
        `;
      })
      .join("");

    return `
      <table class="score-table">
        <thead>
          <tr>
            ${showId ? `<th class="col-id">ID</th>` : ""}
            <th>Player</th>
            <th class="col-wins">Wins</th>
            <th class="col-peso">Won (₱)</th>
          </tr>
        </thead>
        <tbody>${body}</tbody>
      </table>
    `;
  }

  function getPlayerLifetimeTotals(playerId) {
    let totalWins = 0;
    let totalWinnings = 0;
    for (const session of state.history) {
      if (!Array.isArray(session.results)) continue;
      const entry = session.results.find((r) => r.id === playerId);
      if (!entry) continue;
      const wins = Number(entry.wins) || 0;
      const sessionPrize = Number(session.prizePerWin) || 0;
      const winnings =
        typeof entry.winnings === "number" ? entry.winnings : wins * sessionPrize;
      totalWins += wins;
      totalWinnings += winnings;
    }
    return { totalWins, totalWinnings };
  }

  function renderLobby() {
    if (state.activeGame) {
      const g = state.activeGame;
      const rounds = g.rounds.length;
      const players = g.playerIds.length;
      const prize = Number(g.prizePerWin) || 0;
      resumeGameCard.classList.remove("hidden");
      newGameCard.classList.add("hidden");
      resumeGameTitle.textContent = `Game #${g.id} is in Session`;
      resumeGameMeta.textContent = `${rounds} round${rounds === 1 ? "" : "s"} • ${players} player${players === 1 ? "" : "s"} • ${formatPeso(prize)} / win`;
      resumeGameBtn.textContent = `Return to Game #${g.id}`;
    } else {
      resumeGameCard.classList.add("hidden");
      newGameCard.classList.remove("hidden");
      prizePerWinInput.value = String(state.lastPrizePerWin ?? 0);
    }

    rosterCount.textContent = `${state.players.length} total`;

    if (!state.players.length) {
      lobbyRosterContainer.innerHTML =
        `<div class="empty">No players registered yet. Register here or after starting a game.</div>`;
    } else {
      const rows = state.players
        .map((p) => {
          const { totalWins, totalWinnings } = getPlayerLifetimeTotals(p.id);
          return `
            <tr>
              <td class="col-id">#${p.id}</td>
              <td>${escapeHtml(p.name)}</td>
              <td class="col-wins">${totalWins}</td>
              <td class="col-peso">${formatPeso(totalWinnings)}</td>
            </tr>
          `;
        })
        .join("");
      lobbyRosterContainer.innerHTML = `
        <table class="score-table">
          <thead>
            <tr>
              <th class="col-id">ID</th>
              <th>Player</th>
              <th class="col-wins">Wins</th>
              <th class="col-peso">Won (₱)</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      `;
    }

    historyCount.textContent = `${state.history.length}`;
    if (!state.history.length) {
      historyContainer.innerHTML =
        `<div class="empty">No completed games yet.</div>`;
    } else {
      historyContainer.innerHTML = state.history
        .map((session) => {
          const ended = new Date(session.endedAt).toLocaleString([], {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit"
          });
          return `
            <details class="history-item">
              <summary>
                <span>Game #${session.id}</span>
                <span class="history-meta">${session.totalRounds} rounds • ${escapeHtml(ended)}</span>
              </summary>
              <div class="history-body">
                ${renderScoreTable(session.results, "No players joined.")}
              </div>
            </details>
          `;
        })
        .join("");
    }
  }

  function renderActiveGame() {
    const game = state.activeGame;
    const totalRounds = game.rounds.length;
    const playerCount = game.playerIds.length;
    const prize = Number(game.prizePerWin) || 0;
    activeGameTitle.textContent = `Game #${game.id}`;
    activeGameMeta.textContent = `${totalRounds} round${totalRounds === 1 ? "" : "s"} • ${playerCount} player${playerCount === 1 ? "" : "s"} • ${formatPeso(prize)} / win`;
    roundBadge.textContent = `Round ${totalRounds + 1}`;

    // Winner dropdown
    const prevSelected = winnerSelect.value;
    if (!game.playerIds.length) {
      winFormArea.classList.add("hidden");
      winEmptyMsg.classList.remove("hidden");
    } else {
      winFormArea.classList.remove("hidden");
      winEmptyMsg.classList.add("hidden");

      const joinedPlayers = game.playerIds
        .map((id) => getPlayerById(id))
        .filter(Boolean)
        .sort((a, b) => a.id - b.id);

      winnerSelect.innerHTML =
        `<option value="">-- Select winning player --</option>` +
        joinedPlayers
          .map(
            (p) =>
              `<option value="${p.id}">#${p.id} — ${escapeHtml(p.name)}</option>`
          )
          .join("");

      if (joinedPlayers.some((p) => String(p.id) === prevSelected)) {
        winnerSelect.value = prevSelected;
      }
      undoWinBtn.disabled = totalRounds === 0;
    }

    // Live scoreboard
    const standings = buildStandings(game);
    liveScoreboardContainer.innerHTML = renderScoreTable(
      standings,
      "No players in this game yet.",
      false
    );
  }

  function renderSummary(session) {
    currentSummarySession = session;
    summaryTitle.textContent = `Game #${session.id} Summary`;

    const maxWins = session.results.length
      ? Math.max(...session.results.map((r) => r.wins))
      : 0;
    const winners = session.results.filter((r) => r.wins === maxWins && maxWins > 0);

    if (!session.results.length) {
      summaryBanner.innerHTML = `
        <div class="label">Session Ended</div>
        <div class="names">No Players Joined</div>
        <div class="sub">0 rounds played</div>
      `;
    } else if (!winners.length) {
      summaryBanner.innerHTML = `
        <div class="label">Session Ended</div>
        <div class="names">No Wins Recorded</div>
        <div class="sub">${session.results.length} player(s) • 0 rounds</div>
      `;
    } else {
      const names = winners.map((w) => `#${w.id} ${escapeHtml(w.name)}`).join(" & ");
      summaryBanner.innerHTML = `
        <div class="label">${winners.length > 1 ? "Co-Winners" : "Winner"}</div>
        <div class="names">${names}</div>
        <div class="sub">${maxWins} win${maxWins === 1 ? "" : "s"} out of ${session.totalRounds} round${session.totalRounds === 1 ? "" : "s"}</div>
      `;
    }

    summaryTableContainer.innerHTML = renderScoreTable(
      session.results,
      "No players joined this session."
    );
  }

  function render() {
    lobbyView.classList.add("hidden");
    gameView.classList.add("hidden");
    summaryView.classList.add("hidden");

    const route = parseRoute();

    if (route.view === "game") {
      if (state.activeGame && state.activeGame.id === route.id) {
        gameView.classList.remove("hidden");
        renderActiveGame();
        return;
      }
      const past = state.history.find((s) => s.id === route.id);
      if (past) {
        navigate(`#/summary/${past.id}`);
        return;
      }
      navigate("#/");
      return;
    }

    if (route.view === "summary") {
      const session =
        (state.lastEndedGame && state.lastEndedGame.id === route.id
          ? state.lastEndedGame
          : null) || state.history.find((s) => s.id === route.id);
      if (session) {
        summaryView.classList.remove("hidden");
        renderSummary(session);
        return;
      }
      navigate("#/");
      return;
    }

    lobbyView.classList.remove("hidden");
    renderLobby();
  }

  // Reusable custom confirmation popup (replaces native confirm/alert)
  let confirmResolver = null;

  function showConfirmModal({ title, message, confirmText = "Confirm" }) {
    confirmModalTitle.textContent = title;
    confirmModalMessage.textContent = message;
    confirmOkBtn.textContent = confirmText;
    confirmModal.classList.remove("hidden");
    return new Promise((resolve) => {
      confirmResolver = resolve;
    });
  }

  function resolveConfirmModal(result) {
    confirmModal.classList.add("hidden");
    if (confirmResolver) {
      const fn = confirmResolver;
      confirmResolver = null;
      fn(result);
    }
  }

  confirmCancelBtn.addEventListener("click", () => resolveConfirmModal(false));
  confirmOkBtn.addEventListener("click", () => resolveConfirmModal(true));
  confirmModal.addEventListener("click", (e) => {
    if (e.target === confirmModal) resolveConfirmModal(false);
  });

  // Event listeners
  function updateAddJoinBtnState() {
    addJoinPlayerBtn.disabled = normalizeName(gamePlayerInput.value).length === 0;
  }

  function openJoinModal() {
    gamePlayerInput.value = "";
    updateAddJoinBtnState();
    joinModal.classList.remove("hidden");
    setTimeout(() => gamePlayerInput.focus(), 50);
  }

  function closeJoinModal() {
    joinModal.classList.add("hidden");
    gamePlayerInput.value = "";
    updateAddJoinBtnState();
  }

  gamePlayerInput.addEventListener("input", updateAddJoinBtnState);
  openJoinModalBtn.addEventListener("click", openJoinModal);
  closeJoinModalBtn.addEventListener("click", closeJoinModal);
  joinModal.addEventListener("click", (e) => {
    if (e.target === joinModal) closeJoinModal();
  });
  let currentSummarySession = null;

  function openNewGameModal() {
    const session = currentSummarySession || state.history[0] || null;
    const defaultPrize =
      session && typeof session.prizePerWin === "number"
        ? session.prizePerWin
        : state.lastPrizePerWin ?? 0;
    modalPrizeInput.value = String(defaultPrize);
    modalAllPlayersNote.textContent = state.players.length
      ? `All ${state.players.length} registered player${state.players.length === 1 ? "" : "s"} will be added automatically.`
      : "No players registered yet. You can register players after starting.";
    newGameModal.classList.remove("hidden");
  }

  function closeNewGameModal() {
    newGameModal.classList.add("hidden");
  }

  cancelNewGameModalBtn.addEventListener("click", closeNewGameModal);
  newGameModal.addEventListener("click", (e) => {
    if (e.target === newGameModal) closeNewGameModal();
  });

  summaryNewGameForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const parsedPrize = parseFloat(modalPrizeInput.value);
    const prizePerWin = Number.isFinite(parsedPrize) && parsedPrize >= 0 ? parsedPrize : 0;

    closeNewGameModal();
    startNewGame({ prizePerWin });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!confirmModal.classList.contains("hidden")) {
        resolveConfirmModal(false);
      } else if (!newGameModal.classList.contains("hidden")) {
        closeNewGameModal();
      } else if (!joinModal.classList.contains("hidden")) {
        closeJoinModal();
      }
    }
  });

  startGameBtn.addEventListener("click", () => startNewGame());
  resumeGameBtn.addEventListener("click", () => {
    if (state.activeGame) navigate(`#/game/${state.activeGame.id}`);
  });
  gameHomeBtn.addEventListener("click", () => navigate("#/"));
  window.addEventListener("hashchange", render);

  lobbyRegisterForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const res = registerOrFindPlayer(lobbyPlayerInput.value);
    if (res.error) {
      showNotice(res.error, "err");
      return;
    }
    if (res.isExisting) {
      showNotice(
        `Player "${res.player.name}" is already registered with ID #${res.player.id}.`,
        "warn"
      );
    } else {
      if (state.activeGame && !state.activeGame.playerIds.includes(res.player.id)) {
        state.activeGame.playerIds.push(res.player.id);
        state.activeGame.wins[res.player.id] = 0;
        saveState();
      }
      showNotice(`Registered #${res.player.id} ${res.player.name}!`, "ok");
    }
    lobbyPlayerInput.value = "";
    render();
  });

  gameJoinForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const res = registerOrFindPlayer(gamePlayerInput.value);
    if (res.error) {
      showNotice(res.error, "err");
      return;
    }
    joinPlayerToActiveGame(res.player, res.isExisting);
    closeJoinModal();
  });

  recordWinForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const game = state.activeGame;
    if (!game) return;
    const selectedId = Number(winnerSelect.value);
    if (!selectedId) {
      showNotice("Please select a winning player from the dropdown.", "warn");
      return;
    }
    const player = getPlayerById(selectedId);
    if (!player) return;

    game.wins[selectedId] = (game.wins[selectedId] || 0) + 1;
    game.rounds.push(selectedId);
    winnerSelect.value = "";
    saveState();
    showNotice(
      `Round ${game.rounds.length} win recorded for #${player.id} ${player.name}!`,
      "ok"
    );
    render();
  });

  undoWinBtn.addEventListener("click", () => {
    const game = state.activeGame;
    if (!game || !game.rounds.length) return;
    const lastWinnerId = game.rounds.pop();
    if (game.wins[lastWinnerId] > 0) {
      game.wins[lastWinnerId] -= 1;
    }
    const player = getPlayerById(lastWinnerId);
    saveState();
    showNotice(
      `Undid last win for ${player ? `#${player.id} ${player.name}` : `Player #${lastWinnerId}`}.`,
      "warn"
    );
    render();
  });

  endGameBtn.addEventListener("click", async () => {
    const game = state.activeGame;
    if (!game) return;
    const confirmed = await showConfirmModal({
      title: `End Game #${game.id}?`,
      message: "This will close the current game session and display the final summary.",
      confirmText: "End Session"
    });
    if (!confirmed) return;

    const results = buildStandings(game);
    const endedSession = {
      id: game.id,
      startedAt: game.startedAt,
      endedAt: new Date().toISOString(),
      prizePerWin: Number(game.prizePerWin) || 0,
      totalRounds: game.rounds.length,
      results
    };

    state.history.unshift(endedSession);
    state.activeGame = null;
    state.lastEndedGame = endedSession;
    saveState();
    showNotice(`Game #${endedSession.id} ended.`, "ok");
    navigate(`#/summary/${endedSession.id}`);
  });

  summaryNewGameBtn.addEventListener("click", openNewGameModal);

  summaryHomeBtn.addEventListener("click", () => {
    state.lastEndedGame = null;
    saveState();
    navigate("#/");
  });

  clearAllBtn.addEventListener("click", async () => {
    const confirmed = await showConfirmModal({
      title: "Reset All Saved Data?",
      message: "This will permanently delete all registered players, scores, and past game history.",
      confirmText: "Reset Everything"
    });
    if (!confirmed) return;
    state = defaultState();
    saveState();
    showNotice("All saved data cleared.", "warn");
    navigate("#/");
  });

  // Online / Offline indicator
  function updateNetwork() {
    if (navigator.onLine) {
      netBadge.textContent = "Online";
      netBadge.className = "badge ok";
    } else {
      netBadge.textContent = "Offline";
      netBadge.className = "badge warn";
    }
  }
  window.addEventListener("online", updateNetwork);
  window.addEventListener("offline", updateNetwork);
  updateNetwork();

  // PWA Install button
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    installBtn.classList.remove("hidden");
  });

  installBtn.addEventListener("click", async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    installBtn.classList.add("hidden");
  });

  // Service Worker registration
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch((err) => {
        console.error("SW registration failed:", err);
      });
    });
  }

  render();
})();

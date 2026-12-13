/* global ArcadeSDK */
(function () {
  const SUITS = ["♠", "♥", "♦", "♣"];
  const RANKS = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"];
  const RED = new Set(["♥", "♦"]);

  const status = document.getElementById("status");
  const youBooksEl = document.getElementById("youBooks");
  const cpuBooksEl = document.getElementById("cpuBooks");
  const pondCountEl = document.getElementById("pondCount");
  const youHandEl = document.getElementById("youHand");
  const cpuHandEl = document.getElementById("cpuHand");
  const youBookRow = document.getElementById("youBookRow");
  const cpuBookRow = document.getElementById("cpuBookRow");
  const banner = document.getElementById("banner");
  const newBtn = document.getElementById("newBtn");
  const exitBtn = document.getElementById("exitBtn");

  let arcade = null;
  let pond = [];
  let youHand = [];
  let cpuHand = [];
  let youBooks = [];
  let cpuBooks = [];
  let yourTurn = true;
  let busy = false;

  void (async () => {
    try {
      arcade = await ArcadeSDK.init();
      status.textContent = `Hi ${arcade.player.displayName}. Ask for ranks you hold!`;
      arcade.setStatus("Go Fish ready");
    } catch {
      status.textContent = "Preview — tap your cards to ask.";
    }
    startGame();
  })();

  exitBtn.addEventListener("click", () => arcade?.exit());
  newBtn.addEventListener("click", () => startGame());

  function makeDeck() {
    const d = [];
    for (const s of SUITS) {
      for (const r of RANKS) d.push({ rank: r, suit: s, color: RED.has(s) ? "red" : "black" });
    }
    for (let i = d.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [d[i], d[j]] = [d[j], d[i]];
    }
    return d;
  }

  function startGame() {
    const deck = makeDeck();
    youHand = deck.splice(0, 7);
    cpuHand = deck.splice(0, 7);
    pond = deck;
    youBooks = [];
    cpuBooks = [];
    yourTurn = true;
    busy = false;
    banner.hidden = true;
    pullBooks(youHand, youBooks);
    pullBooks(cpuHand, cpuBooks);
    render();
    status.textContent = "Your turn — tap a card rank to ask the CPU.";
  }

  function pullBooks(hand, books) {
    for (const r of RANKS) {
      const matches = hand.filter((c) => c.rank === r);
      if (matches.length >= 4) {
        for (let i = 0; i < 4; i += 1) {
          const idx = hand.findIndex((c) => c.rank === r);
          if (idx >= 0) hand.splice(idx, 1);
        }
        books.push(r);
      }
    }
  }

  function render() {
    youBooksEl.textContent = String(youBooks.length);
    cpuBooksEl.textContent = String(cpuBooks.length);
    pondCountEl.textContent = String(pond.length);
    youHandEl.innerHTML = "";
    youHand.forEach((c, i) => {
      const el = cardEl(c, true);
      el.addEventListener("click", () => askRank(c.rank));
      el.style.zIndex = String(i);
      youHandEl.appendChild(el);
    });
    cpuHandEl.innerHTML = "";
    for (let i = 0; i < cpuHand.length; i += 1) {
      cpuHandEl.appendChild(cardEl({ rank: "?", suit: "" }, false));
    }
    youBookRow.innerHTML = youBooks.map((r) => `<span class="book-stack">${r} ×4</span>`).join("");
    cpuBookRow.innerHTML = cpuBooks.map((r) => `<span class="book-stack">${r} ×4</span>`).join("");
  }

  function cardEl(c, face) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = `card-mini ${face ? c.color : ""} flip`;
    el.dataset.side = face ? "front" : "back";
    el.innerHTML = face
      ? `<span class="back"></span><span class="face">${c.rank}${c.suit}</span>`
      : `<span class="back"></span><span class="face">?</span>`;
    if (!yourTurn || busy) el.classList.add("disabled");
    return el;
  }

  async function askRank(rank) {
    if (!yourTurn || busy || !youHand.some((c) => c.rank === rank)) return;
    busy = true;
    status.textContent = `You ask: "Got any ${rank}s?"`;
    await wait(400);
    const taken = cpuHand.filter((c) => c.rank === rank);
    if (taken.length) {
      cpuHand = cpuHand.filter((c) => c.rank !== rank);
      youHand.push(...taken);
      banner.hidden = false;
      banner.textContent = `CPU gave you ${taken.length} card(s). Go again!`;
      pullBooks(youHand, youBooks);
      render();
      await wait(500);
      busy = false;
      if (checkEnd()) return;
      status.textContent = "They had some — pick another rank.";
      return;
    }
    banner.hidden = false;
    banner.textContent = "Go Fish!";
    await goFish(youHand, true, rank);
    pullBooks(youHand, youBooks);
    render();
    busy = false;
    if (checkEnd()) return;
    yourTurn = false;
    status.textContent = "CPU is thinking…";
    setTimeout(cpuTurn, 700);
  }

  async function goFish(hand, isYou, askedRank) {
    if (!pond.length) return false;
    const card = pond.shift();
    hand.push(card);
    await flipReveal(card);
    if (card.rank === askedRank) {
      banner.textContent = isYou ? "Drew your rank — go again!" : "CPU drew a match — goes again.";
      return true;
    }
    return false;
  }

  async function flipReveal(card) {
    status.textContent = `Draw: ${card.rank}${card.suit}`;
    await wait(450);
  }

  async function cpuTurn() {
    if (checkEnd()) return;
    busy = true;
    const ranks = [...new Set(cpuHand.map((c) => c.rank))];
    const rank = ranks[Math.floor(Math.random() * ranks.length)];
    status.textContent = `CPU asks for ${rank}s`;
    await wait(600);
    const taken = youHand.filter((c) => c.rank === rank);
    if (taken.length) {
      youHand = youHand.filter((c) => c.rank !== rank);
      cpuHand.push(...taken);
      banner.textContent = `You gave ${taken.length}. CPU goes again.`;
      pullBooks(cpuHand, cpuBooks);
      render();
      await wait(500);
      busy = false;
      if (checkEnd()) return;
      setTimeout(cpuTurn, 400);
      return;
    }
    banner.textContent = "CPU: Go Fish!";
    const again = await goFish(cpuHand, false, rank);
    pullBooks(cpuHand, cpuBooks);
    render();
    busy = false;
    if (checkEnd()) return;
    if (again) {
      setTimeout(cpuTurn, 500);
      return;
    }
    yourTurn = true;
    status.textContent = "Your turn.";
    render();
  }

  function checkEnd() {
    pullBooks(youHand, youBooks);
    pullBooks(cpuHand, cpuBooks);
    if (!youHand.length && !cpuHand.length) {
      const msg =
        youBooks.length > cpuBooks.length
          ? "You win with more books!"
          : youBooks.length < cpuBooks.length
            ? "CPU wins this pond."
            : "Tie game!";
      banner.hidden = false;
      banner.textContent = msg;
      status.textContent = `Final — You ${youBooks.length} : CPU ${cpuBooks.length} books.`;
      yourTurn = false;
      render();
      return true;
    }
    return false;
  }

  function wait(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }
})();
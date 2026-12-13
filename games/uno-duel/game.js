/* global ArcadeSDK */
(function () {
  const COLORS = ["red", "blue", "green", "yellow"];

  const status = document.getElementById("status");
  const discardEl = document.getElementById("discard");
  const yourHandEl = document.getElementById("yourHand");
  const aiCountEl = document.getElementById("aiCount");
  const colorPick = document.getElementById("colorPick");
  const drawBtn = document.getElementById("drawBtn");
  const drawPile = document.getElementById("drawPile");
  const newBtn = document.getElementById("newBtn");
  const exitBtn = document.getElementById("exitBtn");

  let arcade = null;
  let deck = [];
  let discard = [];
  let you = [];
  let ai = [];
  let currentColor = "red";
  let yourTurn = true;
  let busy = false;
  let wildPendingIdx = -1;

  void (async () => {
    try {
      arcade = await ArcadeSDK.init();
      status.textContent = `Hi ${arcade.player.displayName}. Match color or number — go out first!`;
      arcade.setStatus("UNO Duel ready");
    } catch {
      status.textContent = "Preview mode.";
    }
    newDeal();
  })();

  exitBtn.addEventListener("click", () => arcade?.exit());
  newBtn.addEventListener("click", () => newDeal());
  drawBtn.addEventListener("click", () => youDrawPass());
  drawPile.addEventListener("click", () => youDrawPass());
  colorPick.addEventListener("click", (e) => {
    const b = e.target.closest("[data-color]");
    if (!b || wildPendingIdx < 0) return;
    currentColor = b.dataset.color;
    colorPick.hidden = true;
    const card = you.splice(wildPendingIdx, 1)[0];
    wildPendingIdx = -1;
    resolveCard(card, true);
  });

  function buildDeck() {
    const d = [];
    for (const c of COLORS) {
      d.push({ color: c, value: "0", kind: "num" });
      for (let n = 1; n <= 9; n += 1) {
        d.push({ color: c, value: String(n), kind: "num" }, { color: c, value: String(n), kind: "num" });
      }
      for (const kind of ["skip", "reverse", "draw2"]) {
        d.push({ color: c, value: kind, kind }, { color: c, value: kind, kind });
      }
    }
    for (let i = 0; i < 4; i += 1) {
      d.push({ color: "wild", value: "wild", kind: "wild" });
      d.push({ color: "wild", value: "wild4", kind: "wild4" });
    }
    shuffle(d);
    return d;
  }

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i -= 1) {
      const j = (Math.random() * (i + 1)) | 0;
      [a[i], a[j]] = [a[j], a[i]];
    }
  }

  function refill() {
    if (deck.length) return;
    const top = discard.pop();
    deck = discard;
    discard = top ? [top] : [];
    shuffle(deck);
  }

  function drawTo(hand) {
    refill();
    if (!deck.length) return null;
    const c = deck.pop();
    hand.push(c);
    return c;
  }

  function newDeal() {
    deck = buildDeck();
    you = [];
    ai = [];
    discard = [];
    for (let i = 0; i < 7; i += 1) {
      drawTo(you);
      drawTo(ai);
    }
    let top;
    do {
      top = drawTo(discard);
    } while (top && (top.kind === "wild" || top.kind === "wild4"));
    currentColor = top ? top.color : "red";
    yourTurn = true;
    busy = false;
    wildPendingIdx = -1;
    colorPick.hidden = true;
    render();
    status.textContent = "Your turn.";
  }

  function top() {
    return discard[discard.length - 1];
  }

  function lbl(c) {
    if (c.kind === "num") return c.value;
    if (c.value === "draw2") return "+2";
    if (c.value === "wild4") return "W+2";
    if (c.kind === "wild") return "W";
    return c.value === "skip" ? "⊘" : "⇄";
  }

  function playable(card) {
    const t = top();
    if (card.kind === "wild" || card.kind === "wild4") return true;
    if (card.color === currentColor) return true;
    if (card.kind === "num" && t.kind === "num" && card.value === t.value) return true;
    if (card.kind !== "num" && card.kind === t.kind) return true;
    return false;
  }

  function render() {
    aiCountEl.textContent = String(ai.length);
    const t = top();
    discardEl.innerHTML = t
      ? `<div class="uno-card ${t.color === "wild" ? "wild" : t.color} play-anim">${lbl(t)}</div>`
      : "";
    yourHandEl.innerHTML = "";
    you.forEach((card, i) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = `uno-card ${card.color === "wild" ? "wild" : card.color}`;
      el.textContent = lbl(card);
      const ok = yourTurn && !busy && playable(card);
      el.disabled = !ok;
      el.onclick = () => youPlay(i);
      yourHandEl.appendChild(el);
    });
    drawBtn.disabled = !yourTurn || busy;
  }

  function youPlay(i) {
    if (!yourTurn || busy) return;
    const card = you[i];
    if (!playable(card)) return;
    if (card.kind === "wild" || card.kind === "wild4") {
      wildPendingIdx = i;
      colorPick.hidden = false;
      status.textContent = "Choose a color.";
      return;
    }
    you.splice(i, 1);
    resolveCard(card, true);
  }

  function youDrawPass() {
    if (!yourTurn || busy) return;
    drawTo(you);
    status.textContent = "You drew one and pass.";
    yourTurn = false;
    render();
    setTimeout(aiTurn, 700);
  }

  function resolveCard(card, fromYou) {
    busy = true;
    discard.push(card);
    if (card.color !== "wild") currentColor = card.color;
    render();
    if (fromYou && you.length === 0) {
      status.textContent = "You emptied your hand — you win!";
      busy = true;
      return;
    }
    if (!fromYou && ai.length === 0) {
      status.textContent = "AI goes out — try again!";
      busy = true;
      return;
    }
    let extraAi = false;
    let extraYou = false;
    let skipNext = false;
    if (card.value === "skip") skipNext = true;
    if (card.value === "reverse") {
      if (fromYou) {
        busy = false;
        status.textContent = "Reverse — your turn again!";
        render();
        return;
      }
      skipNext = true;
    }
    if (card.value === "draw2" || card.value === "wild4") {
      const n = 2;
      if (fromYou) for (let k = 0; k < n; k += 1) drawTo(ai);
      else for (let k = 0; k < n; k += 1) drawTo(you);
      skipNext = true;
    }
    if (fromYou) {
      yourTurn = skipNext ? false : true;
      busy = false;
      if (!yourTurn) {
        status.textContent = "AI's turn.";
        render();
        setTimeout(aiTurn, 750);
      } else {
        status.textContent = "Play again!";
        render();
      }
    } else {
      yourTurn = !skipNext;
      busy = false;
      status.textContent = yourTurn ? "Your turn." : "AI chains…";
      render();
      if (!yourTurn) setTimeout(aiTurn, 750);
    }
  }

  function aiTurn() {
    if (yourTurn || busy) return;
    busy = true;
    const opts = ai.map((c, i) => i).filter((i) => playable(ai[i]));
    if (!opts.length) {
      drawTo(ai);
      busy = false;
      yourTurn = true;
      status.textContent = "AI drew. Your turn.";
      render();
      return;
    }
    const i = opts[(Math.random() * opts.length) | 0];
    const card = ai.splice(i, 1)[0];
    if (card.kind === "wild" || card.kind === "wild4") {
      currentColor = COLORS[(Math.random() * COLORS.length) | 0];
    }
    status.textContent = `AI plays ${lbl(card)}.`;
    resolveCard(card, false);
  }
})();
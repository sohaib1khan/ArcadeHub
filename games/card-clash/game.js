/* global ArcadeSDK */
(async function () {
  const SUITS = [
    { sym: "♠", color: "black" },
    { sym: "♥", color: "red" },
    { sym: "♦", color: "red" },
    { sym: "♣", color: "black" },
  ];
  const RANKS = [
    { label: "A", value: 14 },
    { label: "K", value: 13 },
    { label: "Q", value: 12 },
    { label: "J", value: 11 },
    { label: "10", value: 10 },
    { label: "9", value: 9 },
    { label: "8", value: 8 },
    { label: "7", value: 7 },
    { label: "6", value: 6 },
    { label: "5", value: 5 },
    { label: "4", value: 4 },
    { label: "3", value: 3 },
    { label: "2", value: 2 },
  ];

  const status = document.getElementById("status");
  const youScoreEl = document.getElementById("youScore");
  const houseScoreEl = document.getElementById("houseScore");
  const potCountEl = document.getElementById("potCount");
  const youCardEl = document.getElementById("youCard");
  const houseCardEl = document.getElementById("houseCard");
  const banner = document.getElementById("banner");
  const dealBtn = document.getElementById("dealBtn");
  const newBtn = document.getElementById("newBtn");
  const exitBtn = document.getElementById("exitBtn");

  let arcade = null;
  let youDeck = [];
  let houseDeck = [];
  let pot = [];
  let busy = false;
  let rounds = 0;

  try {
    arcade = await ArcadeSDK.init();
    status.textContent = `Hi ${arcade.player.displayName}. Beat the house at War.`;
    arcade.setStatus("Card Clash ready");
  } catch {
    status.textContent = "Open from ArcadeHub Play — preview mode on.";
  }

  dealBtn.addEventListener("click", () => void playRound());
  newBtn.addEventListener("click", () => startMatch());
  exitBtn.addEventListener("click", () => arcade?.exit());
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.key === "Enter") {
      e.preventDefault();
      void playRound();
    }
  });

  function makeDeck() {
    const deck = [];
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        deck.push({ ...rank, suit: suit.sym, color: suit.color });
      }
    }
    for (let i = deck.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  function startMatch() {
    const deck = makeDeck();
    youDeck = deck.slice(0, 26);
    houseDeck = deck.slice(26);
    pot = [];
    rounds = 0;
    busy = false;
    renderScores();
    resetCard(youCardEl);
    resetCard(houseCardEl);
    banner.hidden = true;
    dealBtn.disabled = false;
    dealBtn.textContent = "Deal";
    status.textContent = "Cards shuffled. Deal to clash.";
    arcade?.setStatus("Playing Card Clash");
  }

  function renderScores() {
    youScoreEl.textContent = String(youDeck.length);
    houseScoreEl.textContent = String(houseDeck.length);
    potCountEl.textContent = String(pot.length);
  }

  function resetCard(el) {
    el.className = "card empty";
    el.dataset.side = "back";
    el.innerHTML = "";
  }

  function paintCard(el, card, faceUp) {
    el.className = "card flip-in";
    el.dataset.side = faceUp ? "front" : "back";
    el.innerHTML = `
      <div class="back" aria-hidden="true"></div>
      <div class="face ${card.color}">
        <div class="rank">${card.label}${card.suit}</div>
        <div class="suit">${card.suit}</div>
        <div class="rank bottom">${card.label}${card.suit}</div>
      </div>
    `;
    // Force reflow then flip.
    void el.offsetWidth;
    requestAnimationFrame(() => {
      el.dataset.side = "front";
    });
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function showBanner(text) {
    banner.hidden = false;
    banner.textContent = text;
    banner.style.animation = "none";
    void banner.offsetWidth;
    banner.style.animation = "";
  }

  async function playRound() {
    if (busy) return;
    if (!youDeck.length || !houseDeck.length) {
      endMatch();
      return;
    }
    busy = true;
    dealBtn.disabled = true;
    banner.hidden = true;
    youCardEl.classList.remove("winner", "loser");
    houseCardEl.classList.remove("winner", "loser");

    const yours = youDeck.shift();
    const house = houseDeck.shift();
    pot.push(yours, house);
    renderScores();

    paintCard(youCardEl, yours, false);
    await sleep(180);
    paintCard(houseCardEl, house, false);
    await sleep(520);

    rounds += 1;
    if (yours.value > house.value) {
      youCardEl.classList.add("winner");
      houseCardEl.classList.add("loser");
      showBanner("You take the pot!");
      await sleep(420);
      youDeck.push(...pot);
      pot = [];
      status.textContent = `Round ${rounds}: ${yours.label}${yours.suit} beats ${house.label}${house.suit}.`;
    } else if (house.value > yours.value) {
      houseCardEl.classList.add("winner");
      youCardEl.classList.add("loser");
      showBanner("House takes the pot!");
      await sleep(420);
      houseDeck.push(...pot);
      pot = [];
      status.textContent = `Round ${rounds}: ${house.label}${house.suit} beats ${yours.label}${yours.suit}.`;
    } else {
      showBanner("War! Cards stay in the pot.");
      status.textContent = `Round ${rounds}: Tie on ${yours.label}. Pot grows.`;
      await sleep(500);
    }

    renderScores();
    busy = false;
    dealBtn.disabled = false;

    if (!youDeck.length || !houseDeck.length) {
      endMatch();
      return;
    }
    if (rounds >= 40 || (youDeck.length + houseDeck.length < 8 && pot.length === 0)) {
      // Keep matches snappy for arcade play.
      endMatch();
    }
  }

  function endMatch() {
    busy = true;
    dealBtn.disabled = true;
    dealBtn.textContent = "Match Over";
    const youWin = youDeck.length > houseDeck.length;
    const tie = youDeck.length === houseDeck.length;
    const msg = tie ? "Draw — equal stacks." : youWin ? "You win the clash!" : "House wins the clash.";
    showBanner(msg);
    status.textContent = msg;
    arcade?.setStatus(msg);
    if (arcade && youWin) {
      void arcade.submitScore(youDeck.length + rounds).catch(() => {});
    }
    busy = false;
  }

  startMatch();
})();

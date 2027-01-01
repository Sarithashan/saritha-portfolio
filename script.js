'use strict';

/* 1. Today's date in the newspaper header */
document.getElementById("today").textContent = new Date().toLocaleDateString("en-GB", {
  weekday: "long", day: "numeric", month: "long", year: "numeric"
});

/* 2. THE PAGES: turn forwards and backwards */
const pages = Array.from(document.querySelectorAll(".page"));
const turnBtn = document.getElementById("turn");
const backBtn = document.getElementById("back");
const pageNo = document.getElementById("page-no");
let current = 0;

// earlier pages sit on top of later ones, like a stack of paper
pages.forEach(function (page, n) { page.style.zIndex = pages.length - n; });

const showPage = function (target) {
  target = Math.max(0, Math.min(target, pages.length - 1));
  pages.forEach(function (page, n) {
    page.classList.toggle("turned", n < target);
    page.inert = n !== target;
  });
  pages[target].scrollTop = 0;
  current = target;

  pageNo.textContent = "Page " + (current + 1) + " of " + pages.length;
  backBtn.hidden = current === 0;
  turnBtn.textContent = current === pages.length - 1 ? "Back to front page" : "Turn the page \u2192";
};

turnBtn.addEventListener("click", function () {
  showPage(current === pages.length - 1 ? 0 : current + 1);
});
backBtn.addEventListener("click", function () { showPage(current - 1); });

// keyboard arrows and swipes
document.addEventListener("keydown", function (e) {
  if (document.getElementById("menu").classList.contains("open") || document.querySelector("dialog[open]")) return;
  if (e.key === "ArrowRight") showPage(current + 1);
  if (e.key === "ArrowLeft") showPage(current - 1);
});
let start = null;
document.addEventListener("touchstart", function (e) {
  // a swipe on the project spines should scroll them, not turn the page
  const onSpines = e.target.closest(".spines") && window.innerWidth > 860;
  start = onSpines || document.querySelector("dialog[open]") || e.touches.length > 1 ? null : e.touches[0];
});
document.addEventListener("touchend", function (e) {
  if (!start) return;
  const dx = e.changedTouches[0].clientX - start.clientX;
  const dy = e.changedTouches[0].clientY - start.clientY;
  // turn only for a clearly sideways swipe
  if (Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    showPage(current + (dx < 0 ? 1 : -1));
  }
  start = null;
});

showPage(0);

/* 3. Full-screen menu: any link with data-goto jumps to that page */
const menu = document.getElementById("menu");
document.getElementById("menu-btn").addEventListener("click", function () { menu.classList.add("open"); });
document.getElementById("menu-close").addEventListener("click", function () { menu.classList.remove("open"); });
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") menu.classList.remove("open");
});

document.querySelectorAll("[data-goto]").forEach(function (link) {
  link.addEventListener("click", function (e) {
    e.preventDefault();
    menu.classList.remove("open");
    showPage(Number(link.dataset.goto));
  });
});

/* 4. Project spines: click one to open its story, the others close */
const projects = document.querySelectorAll(".proj");
projects.forEach(function (proj) {
  proj.querySelector(".spine").addEventListener("click", function () {
    projects.forEach(function (p) { p.classList.remove("open"); });
    proj.classList.add("open");
  });
});

/* 5. Viewer: enlarge a project picture or open a certificate */
const viewer = document.getElementById("viewer");
const openViewer = function (sources) {
  const body = document.getElementById("viewer-body");
  body.replaceChildren(...sources.map(function (src) {
    const img = new Image();
    img.src = src;
    img.alt = "Enlarged view";
    return img;
  }));
  viewer.showModal();
  viewer.scrollTop = 0;
};
document.querySelectorAll(".story img").forEach(function (img) {
  img.addEventListener("click", function () { openViewer([img.src]); });
});
// the certificate pictures are big, so certs.js is fetched only when one is first clicked
let certsLoading = null;
const loadCerts = function () {
  if (typeof CERTS !== "undefined") return Promise.resolve();
  if (!certsLoading) {
    certsLoading = new Promise(function (resolve, reject) {
      const tag = document.createElement("script");
      tag.src = "certs.js";
      tag.onload = resolve;
      tag.onerror = function () { certsLoading = null; reject(new Error("certs.js did not load")); };
      document.head.appendChild(tag);
    });
  }
  return certsLoading;
};
document.querySelectorAll("[data-cert]").forEach(function (row) {
  row.addEventListener("click", function () {
    loadCerts().then(function () {
      openViewer(CERTS[row.dataset.cert]);
    }).catch(function () {
      viewer.querySelector("#viewer-body").textContent = "The certificate could not be loaded. Please check your connection and try again.";
      viewer.showModal();
    });
  });
  row.addEventListener("keydown", function (e) { if (e.key === "Enter") row.click(); });
});
document.getElementById("viewer-close").addEventListener("click", function () { viewer.close(); });

/* 6. Mini game: Quality Inspector */
const byId = function (id) { return document.getElementById(id); };
const SHAPES = {
  apple: '<path d="M50 30C30 14 8 30 12 55C16 82 36 96 50 86C64 96 84 82 88 55C92 30 70 14 50 30Z" fill="#c2411f"/><path d="M50 30Q48 16 58 8" fill="none"/>',
  orange: '<circle cx="50" cy="54" r="38" fill="#e8892f"/><path d="M50 16q10-12 22-6q-8 12-22 6" fill="#56753a"/>',
  banana: '<path d="M14 30C20 70 58 90 90 62C64 70 36 56 28 24Z" fill="#e8c84a"/>'
};
const SPOTS = '<g fill="#3b2a1a" stroke="none"><circle cx="38" cy="55" r="9"/><circle cx="60" cy="68" r="6"/><circle cx="34" cy="44" r="3"/></g><circle cx="58" cy="64" r="3" fill="#a9b59a" stroke="none"/>';
let score = 0, timeLeft = 30, rotten = false, timer = null;

const readBest = function () {
  try { return Number(localStorage.getItem("inspectorBest")) || 0; } catch (e) { return 0; }
};
let best = readBest();
byId("g-best").textContent = best;

const nextFruit = function () {
  const names = Object.keys(SHAPES);
  const name = names[Math.floor(Math.random() * names.length)];
  rotten = Math.random() < 0.5;
  const box = byId("g-fruit");
  box.innerHTML = '<svg viewBox="0 0 100 100" stroke="#161513" stroke-width="3" role="img" aria-label="' +
    (rotten ? "spotted " : "clean ") + name + '">' + SHAPES[name] + (rotten ? SPOTS : "") + "</svg>";
  box.classList.remove("roll");
  void box.offsetWidth; // restarts the rolling animation
  box.classList.add("roll");
};

const setPlaying = function (on) {
  byId("g-start").disabled = on;
  byId("g-fresh").disabled = !on;
  byId("g-rotten").disabled = !on;
};

const endGame = function () {
  clearInterval(timer);
  timer = null;
  setPlaying(false);
  byId("g-fruit").innerHTML = "";
  let note = "Time! You scored " + score + ".";
  if (score > best) {
    best = score;
    note += " A new record!";
    try { localStorage.setItem("inspectorBest", best); } catch (e) { /* score is just not saved */ }
  }
  byId("g-best").textContent = best;
  byId("g-msg").textContent = note;
};

const judge = function (saysRotten) {
  if (!timer) return;
  const right = saysRotten === rotten;
  score = Math.max(0, score + (right ? 1 : -1));
  byId("g-score").textContent = score;
  byId("g-msg").textContent = right ? "Correct!" : "Wrong call.";
  nextFruit();
};

byId("g-start").addEventListener("click", function () {
  score = 0;
  timeLeft = 30;
  byId("g-score").textContent = score;
  byId("g-time").textContent = timeLeft;
  byId("g-msg").textContent = "Inspect!";
  setPlaying(true);
  nextFruit();
  timer = setInterval(function () {
    timeLeft -= 1;
    byId("g-time").textContent = timeLeft;
    if (timeLeft <= 0) endGame();
  }, 1000);
});
byId("g-fresh").addEventListener("click", function () { judge(false); });
byId("g-rotten").addEventListener("click", function () { judge(true); });
document.addEventListener("keydown", function (e) {
  if (e.key.toLowerCase() === "f") judge(false);
  if (e.key.toLowerCase() === "r") judge(true);
});

/* 7. Jumbled Type */
const WORDS = ["tensor", "neuron", "python", "vector", "gradient", "dataset", "token", "kernel", "epoch", "model"];
const jInput = byId("j-input");
let wordNo = Math.floor(Math.random() * WORDS.length);
let solved = 0;

const showWord = function () {
  const word = WORDS[wordNo];
  let mixed = word;
  while (mixed === word) {
    mixed = word.split("").sort(function () { return Math.random() - 0.5; }).join("");
  }
  byId("j-word").textContent = mixed.toUpperCase();
  jInput.value = "";
};
const nextWord = function () {
  wordNo = (wordNo + 1) % WORDS.length;
  showWord();
};
const checkWord = function () {
  if (jInput.value.trim().toLowerCase() === WORDS[wordNo]) {
    solved += 1;
    byId("j-score").textContent = solved;
    byId("j-msg").textContent = "Correct! Here is the next one.";
    nextWord();
  } else {
    byId("j-msg").textContent = "Not yet. Try again.";
  }
};
byId("j-check").addEventListener("click", checkWord);
byId("j-skip").addEventListener("click", function () {
  byId("j-msg").textContent = "That was " + WORDS[wordNo].toUpperCase() + ".";
  nextWord();
});
jInput.addEventListener("keydown", function (e) {
  e.stopPropagation(); // typing must not turn the page or play the fruit game
  if (e.key === "Enter") checkWord();
});
showWord();
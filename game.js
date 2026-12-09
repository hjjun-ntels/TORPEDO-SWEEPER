"use strict";

// 옛날 윈도우 지뢰찾기 '초급' 설정
const ROWS = 9;
const COLS = 9;
const MINES = 10;

const boardEl = document.getElementById("board");
const mineCounterEl = document.getElementById("mine-counter");
const timerEl = document.getElementById("timer");
const resetBtn = document.getElementById("reset");
const statusEl = document.getElementById("status");
const modeBtn = document.getElementById("mode-toggle");

const FACE = { idle: "🤿", tense: "😮", won: "😎", lost: "😵" };

let cells = [];
let state = "ready"; // ready | playing | won | lost
let revealedCount = 0;
let flagCount = 0;
let timerId = null;
let startTime = 0;

// ---------- 초기화 ----------
function init() {
  stopTimer();
  cancelTouch();
  state = "ready";
  revealedCount = 0;
  flagCount = 0;
  cells = [];

  boardEl.innerHTML = "";
  boardEl.className = "board";
  boardEl.style.setProperty("--cols", COLS);

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const el = document.createElement("div");
      el.className = "cell hidden";
      el.dataset.index = String(cells.length);
      el.setAttribute("role", "gridcell");
      boardEl.appendChild(el);
      cells.push({ r, c, mine: false, adj: 0, revealed: false, flagged: false, el });
    }
  }

  updateMineCounter();
  renderTimer(0);
  setFace("idle");
  setStatus("수중 음파 탐지 대기 중...");
}

function neighbors(index) {
  const { r, c } = cells[index];
  const result = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
        result.push(nr * COLS + nc);
      }
    }
  }
  return result;
}

// 첫 클릭한 칸과 그 주변 8칸에는 기뢰를 두지 않는다
function placeMines(safeIndex) {
  const forbidden = new Set([safeIndex, ...neighbors(safeIndex)]);
  const candidates = [];
  for (let i = 0; i < cells.length; i++) {
    if (!forbidden.has(i)) candidates.push(i);
  }

  // Fisher-Yates 부분 셔플
  for (let i = 0; i < MINES; i++) {
    const j = i + Math.floor(Math.random() * (candidates.length - i));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    cells[candidates[i]].mine = true;
  }

  for (let i = 0; i < cells.length; i++) {
    cells[i].adj = neighbors(i).filter((n) => cells[n].mine).length;
  }
}

// ---------- 게임 동작 ----------
function isOver() {
  return state === "won" || state === "lost";
}

function reveal(index) {
  if (isOver()) return;
  const cell = cells[index];
  if (cell.revealed || cell.flagged) return;

  if (state === "ready") {
    placeMines(index);
    state = "playing";
    startTimer();
    setStatus("탐색 중...");
  }

  if (cell.mine) {
    lose(index);
    return;
  }

  // 빈 칸이면 주변을 연쇄적으로 연다
  const stack = [index];
  while (stack.length > 0) {
    const i = stack.pop();
    const cur = cells[i];
    if (cur.revealed || cur.flagged || cur.mine) continue;

    cur.revealed = true;
    revealedCount++;
    renderCell(cur);

    if (cur.adj === 0) {
      for (const n of neighbors(i)) {
        if (!cells[n].revealed && !cells[n].flagged) stack.push(n);
      }
    }
  }

  checkWin();
}

// 숫자 칸에서 양쪽 클릭: 주변 부표 수가 숫자와 같으면 나머지 칸을 모두 연다
function chord(index) {
  if (state !== "playing") return;
  const cell = cells[index];
  if (!cell.revealed || cell.adj === 0) return;

  const around = neighbors(index);
  const flagged = around.filter((n) => cells[n].flagged).length;
  if (flagged !== cell.adj) return;

  for (const n of around) {
    if (isOver()) return;
    if (!cells[n].flagged && !cells[n].revealed) reveal(n);
  }
}

function toggleFlag(index) {
  if (isOver()) return;
  const cell = cells[index];
  if (cell.revealed) return;

  cell.flagged = !cell.flagged;
  flagCount += cell.flagged ? 1 : -1;
  renderCell(cell);
  updateMineCounter();
}

function checkWin() {
  if (revealedCount !== ROWS * COLS - MINES) return;

  state = "won";
  stopTimer();
  for (const cell of cells) {
    if (cell.mine && !cell.flagged) {
      cell.flagged = true;
      renderCell(cell);
    }
  }
  flagCount = MINES;
  updateMineCounter();
  boardEl.classList.add("won");
  setFace("won");

  const seconds = ((Date.now() - startTime) / 1000).toFixed(1);
  setStatus(`해역 확보 완료! ${seconds}초`, "win");
}

function lose(index) {
  state = "lost";
  stopTimer();

  for (const cell of cells) {
    if (cell.mine && !cell.flagged) {
      cell.el.className = "cell mine";
      cell.el.innerHTML = icon("mine");
    } else if (!cell.mine && cell.flagged) {
      cell.el.className = "cell wrong-flag";
    }
  }
  cells[index].el.classList.add("exploded");

  boardEl.classList.add("lost");
  setFace("lost");
  setStatus("기뢰 폭발! 현창을 눌러 다시 잠수하세요.", "lose");
}

// ---------- 렌더링 ----------
function icon(name) {
  return `<svg><use href="#icon-${name}"></use></svg>`;
}

function renderCell(cell) {
  const el = cell.el;
  if (cell.revealed) {
    el.className = `cell revealed${cell.adj > 0 ? ` n${cell.adj}` : ""}`;
    el.textContent = cell.adj > 0 ? String(cell.adj) : "";
  } else if (cell.flagged) {
    el.className = "cell hidden flagged";
    el.innerHTML = icon("flag");
  } else {
    el.className = "cell hidden";
    el.innerHTML = "";
  }
}

function formatCounter(value) {
  const clamped = Math.max(-99, Math.min(999, value));
  if (clamped < 0) return "-" + String(-clamped).padStart(2, "0");
  return String(clamped).padStart(3, "0");
}

function updateMineCounter() {
  mineCounterEl.textContent = formatCounter(MINES - flagCount);
}

function renderTimer(seconds) {
  timerEl.textContent = formatCounter(seconds);
}

function startTimer() {
  startTime = Date.now();
  renderTimer(0);
  timerId = setInterval(() => {
    renderTimer(Math.floor((Date.now() - startTime) / 1000));
  }, 200);
}

function stopTimer() {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
}

function setFace(name) {
  resetBtn.textContent = FACE[name];
}

function setStatus(text, kind = "") {
  statusEl.textContent = text;
  statusEl.className = `status ${kind}`.trim();
}

// ---------- 마우스 입력 ----------
// 좌/우 클릭은 버튼을 뗄 때 처리한다. 그래야 양쪽 클릭 도중에 부표가 잘못 꽂히지 않는다.
let leftDown = false;
let rightDown = false;
let chording = false;
let chordDone = false;

function cellIndexFrom(target) {
  const el = target instanceof Element ? target.closest(".cell") : null;
  if (!el || !boardEl.contains(el)) return -1;
  return Number(el.dataset.index);
}

function clearPressed() {
  for (const el of boardEl.querySelectorAll(".pressed")) el.classList.remove("pressed");
}

function updatePressed(target) {
  clearPressed();
  if (isOver()) return;
  const index = cellIndexFrom(target);
  if (index === -1) return;

  const targets = chording ? [index, ...neighbors(index)] : leftDown ? [index] : [];
  for (const i of targets) {
    const cell = cells[i];
    if (!cell.revealed && !cell.flagged) cell.el.classList.add("pressed");
  }
}

function resetMouse() {
  leftDown = false;
  rightDown = false;
  chording = false;
  chordDone = false;
  clearPressed();
  if (!isOver()) setFace("idle");
}

boardEl.addEventListener("contextmenu", (e) => e.preventDefault());

boardEl.addEventListener("mousedown", (e) => {
  if (isTouchEcho() || isOver()) return;
  if (e.button === 0) leftDown = true;
  else if (e.button === 2) rightDown = true;
  else if (e.button === 1) {
    e.preventDefault(); // 휠 클릭 자동 스크롤 방지
    chording = true;
  }
  if (leftDown && rightDown) chording = true;

  if (leftDown || chording) setFace("tense");
  updatePressed(e.target);
});

boardEl.addEventListener("mousemove", (e) => {
  if (leftDown || chording) updatePressed(e.target);
});

boardEl.addEventListener("mouseleave", clearPressed);

document.addEventListener("mouseup", (e) => {
  if (isTouchEcho()) return;
  const index = cellIndexFrom(e.target);

  if (chording) {
    if (!chordDone && index !== -1) chord(index);
    chordDone = true;
  } else if (index !== -1) {
    if (e.button === 0 && leftDown) reveal(index);
    else if (e.button === 2 && rightDown) toggleFlag(index);
  }

  if (e.button === 0) leftDown = false;
  else if (e.button === 2) rightDown = false;

  // 모든 버튼을 뗐으면 상태 초기화
  if (e.buttons === 0 || (!leftDown && !rightDown && e.button !== 1)) {
    resetMouse();
  } else {
    clearPressed();
  }
});

// ---------- 터치 입력 ----------
// 탭: 열기 (부표 모드에서는 부표), 길게 누르기: 부표 (부표 모드에서는 열기), 숫자 칸 탭: 주변 열기
const LONG_PRESS_MS = 350;
const MOVE_TOLERANCE_PX = 10;

let flagMode = false;
let touch = null; // { id, index, x, y, timer, done }
let lastTouchTime = 0;

// 터치 뒤에 브라우저가 흉내 내는 마우스 이벤트는 무시한다
function isTouchEcho() {
  return Date.now() - lastTouchTime < 800;
}

function findTouch(list, id) {
  for (const t of list) if (t.identifier === id) return t;
  return null;
}

function setFlagMode(on) {
  flagMode = on;
  modeBtn.setAttribute("aria-pressed", String(on));
}

function showTouchPressed(index) {
  clearPressed();
  const cell = cells[index];
  const targets = cell.revealed ? (cell.adj > 0 ? neighbors(index) : []) : [index];
  for (const i of targets) {
    const c = cells[i];
    if (!c.revealed && !c.flagged) c.el.classList.add("pressed");
  }
}

function cancelTouch() {
  if (!touch) return;
  clearTimeout(touch.timer);
  touch = null;
  clearPressed();
  if (!isOver()) setFace("idle");
}

function tap(index) {
  const cell = cells[index];
  if (cell.revealed) chord(index);
  else if (flagMode) toggleFlag(index);
  else reveal(index);
}

function longPress() {
  if (!touch) return;
  touch.done = true;
  clearPressed();
  const index = touch.index;
  if (cells[index].revealed) return;

  if (flagMode) reveal(index);
  else toggleFlag(index);
  if (navigator.vibrate) navigator.vibrate(30);
}

boardEl.addEventListener(
  "touchstart",
  (e) => {
    e.preventDefault(); // 확대, 텍스트 선택, 길게 누르기 메뉴, 흉내 마우스 이벤트 막기
    lastTouchTime = Date.now();

    // 두 손가락 이상이면 진행 중인 입력을 취소
    if (e.touches.length > 1) {
      cancelTouch();
      return;
    }
    if (isOver()) return;

    const t = e.changedTouches[0];
    const index = cellIndexFrom(t.target);
    if (index === -1) return;

    touch = {
      id: t.identifier,
      index,
      x: t.clientX,
      y: t.clientY,
      done: false,
      timer: setTimeout(longPress, LONG_PRESS_MS),
    };
    setFace("tense");
    showTouchPressed(index);
  },
  { passive: false }
);

boardEl.addEventListener(
  "touchmove",
  (e) => {
    e.preventDefault();
    if (!touch) return;
    const t = findTouch(e.changedTouches, touch.id);
    if (t && Math.hypot(t.clientX - touch.x, t.clientY - touch.y) > MOVE_TOLERANCE_PX) {
      cancelTouch(); // 손가락이 미끄러지면 아무것도 하지 않는다
    }
  },
  { passive: false }
);

boardEl.addEventListener(
  "touchend",
  (e) => {
    e.preventDefault();
    lastTouchTime = Date.now();
    if (!touch || !findTouch(e.changedTouches, touch.id)) return;

    const { index, done } = touch;
    cancelTouch();
    if (!done) tap(index);
  },
  { passive: false }
);

boardEl.addEventListener("touchcancel", cancelTouch);

modeBtn.addEventListener("click", () => setFlagMode(!flagMode));

resetBtn.addEventListener("click", init);

document.addEventListener("keydown", (e) => {
  if (e.key === "F2") {
    e.preventDefault();
    init();
  }
});

// ---------- 배경 기포 ----------
function createBubbles(count) {
  const container = document.getElementById("bubbles");
  for (let i = 0; i < count; i++) {
    const b = document.createElement("span");
    const size = 4 + Math.random() * 14;
    b.style.width = `${size}px`;
    b.style.height = `${size}px`;
    b.style.left = `${Math.random() * 100}%`;
    b.style.animationDuration = `${10 + Math.random() * 14}s`;
    b.style.animationDelay = `${-Math.random() * 20}s`;
    b.style.setProperty("--drift", `${(Math.random() - 0.5) * 120}px`);
    container.appendChild(b);
  }
}

createBubbles(22);
init();

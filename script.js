const WORD_POOL = [
  "api", "array", "auth", "binary", "branch", "bug", "cache", "cipher", "class", "cloud",
  "code", "commit", "compile", "cookie", "crypto", "cursor", "daemon", "data", "debug", "deploy",
  "docker", "domain", "encode", "engine", "fiber", "firewall", "function", "gateway", "github", "graph",
  "hash", "hook", "index", "input", "kernel", "lambda", "latency", "library", "logic", "matrix",
  "memory", "method", "module", "network", "object", "packet", "parser", "patch", "payload", "pixel",
  "process", "promise", "python", "query", "queue", "reactor", "render", "router", "script", "search",
  "server", "socket", "stack", "stream", "syntax", "system", "thread", "token", "vector", "virtual",
  "widget", "workflow", "database", "endpoint", "operator", "protocol", "resource", "response", "rollback", "variable"
];

const DIFFICULTIES = {
  easy: {
    label: "Easy",
    speedMult: 0.82,
    spawnMult: 1.22,
    rampMult: 1.2,
    activeWaveMs: 13000,
    breakWaveMs: 5200,
    lifePenaltyMiss: 1,
    bombPenalty: 1
  },
  normal: {
    label: "Normal",
    speedMult: 1,
    spawnMult: 1,
    rampMult: 1,
    activeWaveMs: 14000,
    breakWaveMs: 4200,
    lifePenaltyMiss: 1,
    bombPenalty: 1
  },
  hard: {
    label: "Hard",
    speedMult: 1.24,
    spawnMult: 0.8,
    rampMult: 0.88,
    activeWaveMs: 15000,
    breakWaveMs: 3000,
    lifePenaltyMiss: 1,
    bombPenalty: 2
  }
};

const SETTINGS = {
  startingLives: 3,
  maxLives: 3,
  pointsPerWord: 10,
  baseFallSpeed: 78,
  baseSpawnInterval: 1500,
  minSpawnInterval: 460,
  levelRampEveryMs: 15000,
  speedIncreasePerLevel: 0.17,
  spawnTightenPerLevel: 110,
  maxWordsOnScreen: 14,
  comboStep: 4,
  maxMultiplier: 6,
  overlapPadding: 20,
  topOverlapBand: 90,
  highScoreKey: "typing-speed-battle-high-score"
};

const scoreEl = document.getElementById("score");
const livesEl = document.getElementById("lives");
const levelEl = document.getElementById("level");
const comboEl = document.getElementById("combo");
const multiplierEl = document.getElementById("multiplier");
const highScoreEl = document.getElementById("high-score");
const waveStateEl = document.getElementById("wave-state");
const progressFillEl = document.getElementById("level-progress-fill");
const nextLevelTimerEl = document.getElementById("next-level-timer");

const gameArea = document.getElementById("game-area");
const inputEl = document.getElementById("word-input");
const submitBtn = document.getElementById("submit-btn");
const difficultyEl = document.getElementById("difficulty");
const startBtn = document.getElementById("start-btn");
const pauseBtn = document.getElementById("pause-btn");
const resumeBtn = document.getElementById("resume-btn");
const restartBtn = document.getElementById("restart-btn");
const statusMsgEl = document.getElementById("status-msg");
const focusWarningEl = document.getElementById("focus-warning");

let state = null;
let animationId = null;
let audioCtx = null;

function loadHighScore() {
  const raw = window.localStorage.getItem(SETTINGS.highScoreKey);
  const parsed = Number.parseInt(raw || "0", 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function saveHighScore(value) {
  window.localStorage.setItem(SETTINGS.highScoreKey, String(value));
}

function ensureAudioContext() {
  if (!audioCtx) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (Context) {
      audioCtx = new Context();
    }
  }
}

function playTone(freq, duration, volume, type) {
  if (!audioCtx) {
    return;
  }

  const oscillator = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  oscillator.type = type;
  oscillator.frequency.value = freq;
  gain.gain.value = volume;

  oscillator.connect(gain);
  gain.connect(audioCtx.destination);

  const now = audioCtx.currentTime;
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  oscillator.start(now);
  oscillator.stop(now + duration);
}

function createInitialState(modeKey) {
  return {
    modeKey,
    score: 0,
    lives: SETTINGS.startingLives,
    level: 1,
    combo: 0,
    highScore: loadHighScore(),
    words: [],
    isRunning: false,
    isPaused: false,
    isGameOver: false,
    isBreak: false,
    spawnTimer: 0,
    levelTimer: 0,
    waveTimer: 0,
    lastTimestamp: 0,
    nextWordId: 1,
    autoPausedByBlur: false
  };
}

function getMode() {
  return DIFFICULTIES[state.modeKey];
}

function comboMultiplier() {
  const bonus = Math.floor(state.combo / SETTINGS.comboStep);
  return Math.min(1 + bonus, SETTINGS.maxMultiplier);
}

function updateHud() {
  scoreEl.textContent = String(state.score);
  livesEl.textContent = String(state.lives);
  levelEl.textContent = String(state.level);
  comboEl.textContent = String(state.combo);
  multiplierEl.textContent = `x${comboMultiplier()}`;
  highScoreEl.textContent = String(state.highScore);
  waveStateEl.textContent = state.isBreak ? "Break" : "Burst";

  const effectiveRampMs = SETTINGS.levelRampEveryMs * getMode().rampMult;
  const progress = (state.levelTimer / effectiveRampMs) * 100;
  progressFillEl.style.width = `${Math.min(progress, 100)}%`;
  const remainingSeconds = Math.max(0, Math.ceil((effectiveRampMs - state.levelTimer) / 1000));
  nextLevelTimerEl.textContent = `Next level in ${remainingSeconds}s`;
}

function setStatus(text) {
  statusMsgEl.textContent = text;
}

function currentFallSpeed() {
  const mode = getMode();
  const levelScale = 1 + (state.level - 1) * SETTINGS.speedIncreasePerLevel;
  return SETTINGS.baseFallSpeed * levelScale * mode.speedMult;
}

function currentSpawnInterval() {
  const mode = getMode();
  const interval = SETTINGS.baseSpawnInterval - (state.level - 1) * SETTINGS.spawnTightenPerLevel;
  const tightened = Math.max(interval, SETTINGS.minSpawnInterval);
  return tightened * mode.spawnMult;
}

function wordLengthRangeForLevel() {
  if (state.level <= 2) {
    return [3, 6];
  }
  if (state.level <= 5) {
    return [4, 8];
  }
  return [5, 12];
}

function randomWordText() {
  const [minLen, maxLen] = wordLengthRangeForLevel();
  const candidates = WORD_POOL.filter((word) => word.length >= minLen && word.length <= maxLen);
  const source = candidates.length > 0 ? candidates : WORD_POOL;
  return source[Math.floor(Math.random() * source.length)];
}

function chooseWordType() {
  const roll = Math.random();
  if (roll < 0.1) {
    return "bonus";
  }
  if (roll < 0.16) {
    return "shield";
  }
  if (roll < 0.23) {
    return "bomb";
  }
  return "normal";
}

function hasOverlap(x, width) {
  return state.words.some((word) => {
    if (word.y > SETTINGS.topOverlapBand) {
      return false;
    }
    const leftA = x;
    const rightA = x + width + SETTINGS.overlapPadding;
    const leftB = word.x - SETTINGS.overlapPadding;
    const rightB = word.x + word.node.offsetWidth;
    return leftA < rightB && rightA > leftB;
  });
}

function spawnWord() {
  if (state.words.length >= SETTINGS.maxWordsOnScreen || state.isBreak) {
    return;
  }

  const text = randomWordText();
  const type = chooseWordType();

  const node = document.createElement("span");
  node.className = `falling-word word-${type}`;
  node.textContent = text;
  gameArea.appendChild(node);

  const width = node.offsetWidth;
  const maxX = Math.max(0, gameArea.clientWidth - width - 4);

  let x = 0;
  let placed = false;
  for (let i = 0; i < 20; i += 1) {
    const candidate = Math.floor(Math.random() * (maxX + 1));
    if (!hasOverlap(candidate, width)) {
      x = candidate;
      placed = true;
      break;
    }
  }
  if (!placed) {
    x = Math.floor(Math.random() * (maxX + 1));
  }

  const wordObj = {
    id: state.nextWordId,
    text,
    type,
    x,
    y: -26,
    node
  };

  state.nextWordId += 1;
  node.style.transform = `translate(${x}px, ${wordObj.y}px)`;
  state.words.push(wordObj);
}

function removeWordByIndex(index) {
  const [removed] = state.words.splice(index, 1);
  if (removed && removed.node.parentNode) {
    removed.node.parentNode.removeChild(removed.node);
  }
  return removed;
}

function clearAllWords() {
  for (const word of state.words) {
    if (word.node.parentNode) {
      word.node.parentNode.removeChild(word.node);
    }
  }
  state.words = [];
}

function updateHighScoreIfNeeded() {
  if (state.score > state.highScore) {
    state.highScore = state.score;
    saveHighScore(state.highScore);
  }
}

function loseLife(amount, reason) {
  state.lives = Math.max(0, state.lives - amount);
  state.combo = 0;
  updateHud();

  if (reason === "miss") {
    setStatus("Missed a word. Life lost.");
    playTone(170, 0.12, 0.06, "triangle");
  } else if (reason === "bomb") {
    setStatus("Bomb typed. Penalty applied.");
    playTone(130, 0.16, 0.07, "square");
  }

  if (state.lives <= 0) {
    endGame();
  }
}

function addLife() {
  if (state.lives < SETTINGS.maxLives) {
    state.lives += 1;
    setStatus("Shield captured. +1 life.");
    playTone(620, 0.1, 0.04, "sine");
  } else {
    setStatus("Shield captured. Lives already full.");
    playTone(520, 0.08, 0.03, "sine");
  }
  updateHud();
}

function calculatePoints(type) {
  const baseByType = type === "bonus" ? SETTINGS.pointsPerWord * 2 : SETTINGS.pointsPerWord;
  const scaled = baseByType * state.level;
  return scaled * comboMultiplier();
}

function rewardForWord(type) {
  if (type === "bomb") {
    loseLife(getMode().bombPenalty, "bomb");
    return;
  }

  if (type === "shield") {
    addLife();
    state.combo += 1;
    updateHud();
    return;
  }

  const gained = calculatePoints(type);
  state.score += gained;
  state.combo += 1;

  if (type === "bonus") {
    setStatus(`Bonus hit! +${gained} points.`);
    playTone(700, 0.08, 0.04, "sawtooth");
  } else {
    setStatus(`+${gained} points`);
    playTone(460, 0.05, 0.035, "sine");
  }

  updateHighScoreIfNeeded();
  updateHud();
}

function handleSubmit() {
  if (!state.isRunning || state.isPaused || state.isGameOver) {
    return;
  }

  const typed = inputEl.value.trim().toLowerCase();
  if (!typed) {
    return;
  }

  const matchIndex = state.words.findIndex((word) => word.text.toLowerCase() === typed);
  if (matchIndex === -1) {
    state.combo = 0;
    setStatus("No match.");
    playTone(240, 0.06, 0.03, "triangle");
    updateHud();
    inputEl.value = "";
    return;
  }

  const matched = removeWordByIndex(matchIndex);
  rewardForWord(matched.type);

  inputEl.value = "";
}

function tickLevel(deltaMs) {
  const mode = getMode();
  state.levelTimer += deltaMs;
  const effectiveRampMs = SETTINGS.levelRampEveryMs * mode.rampMult;

  while (state.levelTimer >= effectiveRampMs) {
    state.level += 1;
    state.levelTimer -= effectiveRampMs;
    setStatus(`Level up! ${state.level}`);
    playTone(780, 0.08, 0.04, "sine");
  }
}

function tickWave(deltaMs) {
  const mode = getMode();
  state.waveTimer += deltaMs;

  if (!state.isBreak && state.waveTimer >= mode.activeWaveMs) {
    state.isBreak = true;
    state.waveTimer = 0;
    setStatus("Wave break: breathe and clean up remaining words.");
  } else if (state.isBreak && state.waveTimer >= mode.breakWaveMs) {
    state.isBreak = false;
    state.waveTimer = 0;
    setStatus("New burst wave started.");
  }
}

function moveWords(deltaSeconds) {
  const speed = currentFallSpeed();
  const bottomLimit = gameArea.clientHeight;

  for (let i = state.words.length - 1; i >= 0; i -= 1) {
    const word = state.words[i];
    word.y += speed * deltaSeconds;
    word.node.style.transform = `translate(${word.x}px, ${word.y}px)`;

    if (word.y + word.node.offsetHeight >= bottomLimit) {
      removeWordByIndex(i);
      loseLife(getMode().lifePenaltyMiss, "miss");
      if (state.isGameOver) {
        return;
      }
    }
  }
}

function step(timestamp) {
  if (!state.isRunning || state.isPaused || state.isGameOver) {
    return;
  }

  if (!state.lastTimestamp) {
    state.lastTimestamp = timestamp;
  }

  const deltaMs = timestamp - state.lastTimestamp;
  state.lastTimestamp = timestamp;

  moveWords(deltaMs / 1000);
  tickLevel(deltaMs);
  tickWave(deltaMs);

  state.spawnTimer += deltaMs;
  const spawnInterval = currentSpawnInterval();
  while (state.spawnTimer >= spawnInterval) {
    state.spawnTimer -= spawnInterval;
    spawnWord();
  }

  updateHud();
  animationId = window.requestAnimationFrame(step);
}

function updateControlStates() {
  const active = state && state.isRunning && !state.isGameOver;
  const paused = active && state.isPaused;

  startBtn.disabled = active;
  pauseBtn.disabled = !active || paused;
  resumeBtn.disabled = !paused;
  restartBtn.hidden = !state || !state.isGameOver;

  inputEl.disabled = !active || paused;
  submitBtn.disabled = !active || paused;
  difficultyEl.disabled = active;
}

function startGame() {
  ensureAudioContext();

  if (animationId !== null) {
    window.cancelAnimationFrame(animationId);
    animationId = null;
  }

  if (state) {
    clearAllWords();
  }

  state = createInitialState(difficultyEl.value);
  state.isRunning = true;

  setStatus(`Mode: ${DIFFICULTIES[state.modeKey].label}. Type fast.`);
  focusWarningEl.hidden = true;
  updateHud();
  updateControlStates();

  inputEl.value = "";
  inputEl.focus();

  animationId = window.requestAnimationFrame(step);
}

function pauseGame(autoPause) {
  if (!state || !state.isRunning || state.isPaused || state.isGameOver) {
    return;
  }

  state.isPaused = true;
  state.autoPausedByBlur = Boolean(autoPause);

  if (animationId !== null) {
    window.cancelAnimationFrame(animationId);
    animationId = null;
  }

  focusWarningEl.hidden = !autoPause;
  setStatus(autoPause ? "Paused due to focus loss." : "Paused.");
  updateControlStates();
}

function resumeGame() {
  if (!state || !state.isRunning || !state.isPaused || state.isGameOver) {
    return;
  }

  state.isPaused = false;
  state.autoPausedByBlur = false;
  state.lastTimestamp = 0;

  focusWarningEl.hidden = true;
  setStatus("Resumed.");
  updateControlStates();
  inputEl.focus();

  animationId = window.requestAnimationFrame(step);
}

function endGame() {
  state.isGameOver = true;
  state.isRunning = false;
  state.isPaused = false;

  if (animationId !== null) {
    window.cancelAnimationFrame(animationId);
    animationId = null;
  }

  updateHighScoreIfNeeded();
  updateHud();

  setStatus(`Game Over. Final Score: ${state.score}`);
  playTone(100, 0.25, 0.08, "sawtooth");
  focusWarningEl.hidden = true;
  updateControlStates();
}

startBtn.addEventListener("click", startGame);
restartBtn.addEventListener("click", startGame);
pauseBtn.addEventListener("click", () => pauseGame(false));
resumeBtn.addEventListener("click", resumeGame);
submitBtn.addEventListener("click", handleSubmit);

inputEl.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    handleSubmit();
  }
});

window.addEventListener("blur", () => {
  if (state && state.isRunning && !state.isPaused && !state.isGameOver) {
    pauseGame(true);
  }
});

window.addEventListener("focus", () => {
  if (state && state.autoPausedByBlur && state.isPaused && !state.isGameOver) {
    setStatus("Tab focused. Press Resume to continue.");
  }
});

state = createInitialState(difficultyEl.value);
updateHud();
updateControlStates();

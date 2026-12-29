'use strict';

(() => {
  const { SIZE, newGame, move, getStatus, continueGame } = Game2048;
  const BEST_KEY = '2048:best';
  const SWIPE_DISTANCE = 30;
  const DIRECTIONS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

  const $ = (id) => document.getElementById(id);
  const board = $('board');
  const tileLayer = $('tiles');
  const notice = $('notice');
  const continueButton = $('continue');
  const noticeNewGameButton = $('notice-new-game');

  let state;
  let best = readBest();

  // 최고 점수

  function readBest() {
    try {
      const saved = localStorage.getItem(BEST_KEY);
      const value = /^\d+$/.test(saved) ? Number(saved) : 0;
      return Number.isSafeInteger(value) ? value : 0;
    } catch {
      return 0;
    }
  }

  function updateBest() {
    if (state.score <= best) return;
    // 다른 탭에서 더 높은 점수를 저장했으면 덮어쓰지 않는다.
    best = Math.max(state.score, readBest());
    try {
      localStorage.setItem(BEST_KEY, String(best));
    } catch { /* 저장이 막혀 있으면 이 화면에서만 기억한다. */ }
  }

  // 화면 그리기

  const tileElements = new Map();
  let leaving = [];
  let leavingTimer;

  function removeLeaving() {
    clearTimeout(leavingTimer);
    leaving.forEach((element) => element.remove());
    leaving = [];
  }

  function placeTile(element, index) {
    element.style.setProperty('--x', index % SIZE);
    element.style.setProperty('--y', Math.floor(index / SIZE));
  }

  function createTile({ id, value }, className) {
    const element = document.createElement('div');
    const face = document.createElement('div');
    element.className = `tile ${className}`;
    face.className = 'face';
    face.dataset.value = value;
    face.dataset.digits = String(value).length;
    face.textContent = value;
    element.append(face);
    tileElements.set(id, element);
    return element;
  }

  // 화면은 언제나 현재 상태에 맞춘다. 앞선 애니메이션이 덜 끝났어도 기다리지 않는다.
  function renderTiles(merges) {
    removeLeaving();
    for (const element of tileElements.values()) element.className = 'tile';

    const mergedIds = new Set();
    for (const { index, id, from } of merges) {
      mergedIds.add(id);
      for (const oldId of from) {
        const element = tileElements.get(oldId);
        placeTile(element, index);
        element.classList.add('leaving');
        leaving.push(element);
        tileElements.delete(oldId);
      }
    }

    const currentIds = new Set();
    state.cells.forEach((tile, index) => {
      if (!tile) return;
      currentIds.add(tile.id);
      const existing = tileElements.get(tile.id);
      const element = existing ?? createTile(tile, mergedIds.has(tile.id) ? 'merged' : 'new');
      placeTile(element, index);
      if (!existing) tileLayer.append(element);
    });
    for (const [id, element] of tileElements) {
      if (currentIds.has(id)) continue;
      element.remove();
      tileElements.delete(id);
    }

    if (leaving.length > 0) leavingTimer = setTimeout(removeLeaving, 200);
  }

  function describeBoard() {
    const rows = Array.from({ length: SIZE }, (_, row) => {
      const values = state.cells.slice(row * SIZE, (row + 1) * SIZE).map((tile) => tile?.value ?? '빈칸');
      return `${row + 1}행 ${values.join(', ')}`;
    });
    return rows.join('. ');
  }

  function renderNotice(status) {
    const ended = status !== 'playing';
    board.classList.toggle('ended', ended);

    if (!ended) {
      // 안내 안에 있던 초점만 판으로 돌린다. 위쪽 "새 게임"을 눌렀으면 초점은 그대로 둔다.
      if (notice.contains(document.activeElement)) board.focus({ preventScroll: true });
      notice.hidden = true;
      return;
    }

    const won = status === 'won';
    $('notice-title').textContent = won ? '2048을 만들었어요!' : '게임 오버';
    $('notice-text').textContent = won ? `현재 점수 ${state.score}점` : `최종 점수 ${state.score}점`;
    notice.hidden = false;
    continueButton.hidden = !won;
    (won ? continueButton : noticeNewGameButton).focus();
  }

  let announceTimer;

  // 연달아 움직일 때 낭독이 밀리지 않게 마지막 내용만 알린다.
  function announce(status) {
    const results = { playing: '', won: '2048을 만들었어요! ', over: '게임 오버. ' };
    const message = `${results[status]}점수 ${state.score}점, 최고 점수 ${best}점`;
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => { $('status').textContent = message; }, 400);
  }

  function render(merges = []) {
    const status = getStatus(state);
    updateBest();
    renderTiles(merges);
    tileLayer.setAttribute('aria-label', describeBoard());
    $('score').textContent = state.score;
    $('best').textContent = best;
    renderNotice(status);
    announce(status);
  }

  // 조작

  function startNewGame() {
    state = newGame(Math.random);
    render();
  }

  function play(direction) {
    const result = move(state, direction, Math.random);
    if (!result.moved) return;
    state = result.state;
    render(result.merges);
  }

  document.addEventListener('keydown', (event) => {
    const direction = DIRECTIONS[event.key];
    if (!direction || event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return;
    event.preventDefault();
    play(direction);
  });

  let swipeStart = null;

  // 두 번째 손가락은 판 밖에 닿을 수도 있어서 문서 전체에서 살핀다.
  document.addEventListener('touchstart', (event) => {
    const touch = event.touches[0];
    swipeStart = event.touches.length === 1 && board.contains(event.target)
      ? { x: touch.clientX, y: touch.clientY }
      : null;
  }, { passive: true });

  document.addEventListener('touchcancel', () => { swipeStart = null; });

  document.addEventListener('touchend', (event) => {
    if (!swipeStart) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - swipeStart.x;
    const dy = touch.clientY - swipeStart.y;
    swipeStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_DISTANCE) return;
    if (Math.abs(dx) >= Math.abs(dy)) play(dx > 0 ? 'right' : 'left');
    else play(dy > 0 ? 'down' : 'up');
  });

  $('new-game').addEventListener('click', startNewGame);
  noticeNewGameButton.addEventListener('click', startNewGame);
  continueButton.addEventListener('click', () => {
    state = continueGame(state);
    render();
  });

  $('cells').append(...Array.from({ length: SIZE * SIZE }, () => document.createElement('div')));
  startNewGame();
})();

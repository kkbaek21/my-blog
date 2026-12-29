'use strict';

(() => {
  const { SIZE, PALETTE, createDrawing, isEmpty, paintLine, serialize, parse } = PixelDrawing;
  const DRAWING_KEY = 'pixel-art:drawing';
  const PNG_CELL = 32;
  const MOVES = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

  const $ = (id) => document.getElementById(id);
  const board = $('board');
  const eraserButton = $('eraser');
  const clearButton = $('clear');
  const saveButton = $('save');

  let drawing = readDrawing();
  let cleared = null; // "되살리기"로 돌아올 그림
  let tool = 0; // 팔레트 번호. 지우개는 null
  let cursor = { x: 0, y: 0 }; // 키보드로 옮기는 칸
  let stroke = null; // 끄는 중이면 { pointerId, cell }

  // 자동 저장

  function readDrawing() {
    try {
      return parse(localStorage.getItem(DRAWING_KEY));
    } catch {
      return createDrawing();
    }
  }

  function storeDrawing() {
    try {
      localStorage.setItem(DRAWING_KEY, serialize(drawing));
    } catch { /* 저장이 막혀 있으면 이 화면에서만 기억한다. */ }
  }

  // 화면 그리기

  const cellElements = drawing.map(() => {
    const element = document.createElement('div');
    element.className = 'cell';
    return element;
  });

  const colorButtons = PALETTE.map(({ name, color }, index) => {
    const button = document.createElement('button');
    const check = document.createElement('span');
    button.type = 'button';
    button.className = 'color';
    button.title = name;
    button.setAttribute('aria-label', name);
    button.style.setProperty('--color', color);
    check.className = 'check';
    check.setAttribute('aria-hidden', 'true');
    button.append(check);
    button.addEventListener('click', () => selectTool(index));
    return button;
  });

  function render() {
    drawing.forEach((value, index) => {
      cellElements[index].style.backgroundColor = value === null ? '' : PALETTE[value].color;
    });
    clearButton.textContent = cleared ? '되살리기' : '전체 지우기';

    const empty = isEmpty(drawing);
    // 비활성화된 버튼은 초점을 잃으므로 먼저 격자로 옮긴다.
    if (empty && document.activeElement === saveButton) board.focus({ preventScroll: true });
    saveButton.disabled = empty;
  }

  function renderCursor() {
    board.querySelector('.current')?.classList.remove('current');
    cellElements[cursor.y * SIZE + cursor.x].classList.add('current');
  }

  function announce(message) {
    $('status').textContent = message;
  }

  function announceCursor() {
    const value = drawing[cursor.y * SIZE + cursor.x];
    announce(`${cursor.y + 1}행 ${cursor.x + 1}열, ${value === null ? '빈칸' : PALETTE[value].name}`);
  }

  // 조작

  function selectTool(value) {
    tool = value;
    colorButtons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === tool)));
    eraserButton.setAttribute('aria-pressed', String(tool === null));
  }

  function setDrawing(next) {
    drawing = next;
    storeDrawing();
    render();
  }

  function draw(from, to) {
    const next = paintLine(drawing, from, to, tool);
    if (next === drawing) return;
    // 비운 뒤 그림이 바뀌었으면 새로 칠한 것이다. 빈칸을 지우는 것은 바뀐 것이 아니다.
    cleared = null;
    setDrawing(next);
  }

  function clearOrRestore() {
    if (cleared) {
      const restored = cleared;
      cleared = null;
      setDrawing(restored);
      announce('그림을 되살렸어요.');
    } else if (!isEmpty(drawing)) {
      cleared = drawing;
      setDrawing(createDrawing());
      announce('그림을 모두 지웠어요.');
    }
  }

  function savePng() {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE * PNG_CELL;
    canvas.height = SIZE * PNG_CELL;
    const context = canvas.getContext('2d');
    drawing.forEach((value, index) => {
      if (value === null) return;
      context.fillStyle = PALETTE[value].color;
      context.fillRect((index % SIZE) * PNG_CELL, Math.floor(index / SIZE) * PNG_CELL, PNG_CELL, PNG_CELL);
    });
    canvas.toBlob((blob) => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'pixel-art.png';
      link.click();
      // 바로 해제하면 내려받기가 실패하는 브라우저가 있어 넉넉히 기다린다.
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    }, 'image/png');
  }

  // 마우스와 터치

  // 격자 밖이면 0보다 작거나 SIZE 이상인 칸이 된다. 가장자리로 당기지 않는다.
  function cellAt(event) {
    const rect = board.getBoundingClientRect();
    return {
      x: Math.floor(((event.clientX - rect.left) / rect.width) * SIZE),
      y: Math.floor(((event.clientY - rect.top) / rect.height) * SIZE),
    };
  }

  function continueStroke(event) {
    const cell = cellAt(event);
    if (cell.x === stroke.cell.x && cell.y === stroke.cell.y) return;
    draw(stroke.cell, cell);
    stroke.cell = cell;
  }

  function endStroke(event) {
    if (event.pointerId === stroke?.pointerId) stroke = null;
  }

  board.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    // 터치로 끌면 브라우저가 초점을 옮겨 주지 않는다.
    board.focus({ preventScroll: true });
    board.classList.remove('keyboard');
    board.setPointerCapture(event.pointerId);

    const cell = cellAt(event);
    stroke = { pointerId: event.pointerId, cell };
    draw(cell, cell);
    cursor = {
      x: Math.min(Math.max(cell.x, 0), SIZE - 1),
      y: Math.min(Math.max(cell.y, 0), SIZE - 1),
    };
    renderCursor();
  });

  board.addEventListener('pointermove', (event) => {
    if (event.pointerId !== stroke?.pointerId) return;
    // 왼쪽 버튼을 뗀 것을 놓쳤거나, 다른 버튼을 누른 채 왼쪽 버튼만 뗐다.
    if (!(event.buttons & 1)) stroke = null;
    else continueStroke(event);
  });

  board.addEventListener('pointerup', (event) => {
    if (event.pointerId !== stroke?.pointerId) return;
    continueStroke(event);
    stroke = null;
  });

  board.addEventListener('pointercancel', endStroke);
  board.addEventListener('lostpointercapture', endStroke);

  // 튕기듯 떼면 Chrome이 관성 스크롤로 보고 바로 다음에 누른 버튼을 무시하므로 막는다.
  board.addEventListener('touchmove', (event) => event.preventDefault(), { passive: false });

  // 길게 누르거나 끄는 도중 오른쪽 버튼을 눌러도 메뉴가 그리기를 끊지 않게 한다.
  board.addEventListener('contextmenu', (event) => {
    if (stroke) event.preventDefault();
  });

  // 키보드

  board.addEventListener('focus', () => {
    if (!board.matches(':focus-visible')) return;
    board.classList.add('keyboard');
    announceCursor();
  });

  board.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return;
    const step = MOVES[event.key];
    if (step) {
      const x = cursor.x + step[0];
      const y = cursor.y + step[1];
      if (x >= 0 && x < SIZE && y >= 0 && y < SIZE) cursor = { x, y };
      renderCursor();
    } else if (event.key === ' ' || event.key === 'Enter') {
      draw(cursor, cursor);
    } else {
      return;
    }
    event.preventDefault();
    board.classList.add('keyboard');
    announceCursor();
  });

  eraserButton.addEventListener('click', () => selectTool(null));
  clearButton.addEventListener('click', clearOrRestore);
  saveButton.addEventListener('click', savePng);

  board.append(...cellElements);
  $('palette').append(...colorButtons);
  selectTool(tool);
  render();
  renderCursor();
})();

'use strict';

// 그림 데이터만 다룬다. 그림을 고치지 않고 새 그림을 돌려준다.
// 그림은 길이 256인 배열이고, 칸은 null(빈칸) 또는 팔레트 번호다.
const PixelDrawing = (() => {
  const SIZE = 16;
  const PALETTE = [
    { name: '검정', color: '#000000' },
    { name: '진회색', color: '#555555' },
    { name: '회색', color: '#AAAAAA' },
    { name: '흰색', color: '#FFFFFF' },
    { name: '빨강', color: '#E53935' },
    { name: '주황', color: '#FB8C00' },
    { name: '노랑', color: '#FFEB3B' },
    { name: '연두', color: '#8BC34A' },
    { name: '초록', color: '#2E7D32' },
    { name: '청록', color: '#00ACC1' },
    { name: '하늘', color: '#81D4FA' },
    { name: '파랑', color: '#1E62D0' },
    { name: '보라', color: '#7B3FC4' },
    { name: '분홍', color: '#F48FB1' },
    { name: '갈색', color: '#795548' },
    { name: '살구', color: '#FFCC99' },
  ];

  // 저장할 때 빈칸은 ".", 색은 팔레트 번호를 16진수 한 글자로 적는다.
  const SAVED_FORMAT = /^[0-9a-f.]{256}$/;

  function createDrawing() {
    return Array(SIZE * SIZE).fill(null);
  }

  function isEmpty(drawing) {
    return drawing.every((value) => value === null);
  }

  // 두 칸을 잇는 칸을 차례로 돌려준다(브레젠험). 양 끝을 포함하고, 격자 밖의 칸도 그대로 들어 있다.
  function cellsBetween(from, to) {
    const dx = Math.abs(to.x - from.x);
    const dy = Math.abs(to.y - from.y);
    const stepX = Math.sign(to.x - from.x);
    const stepY = Math.sign(to.y - from.y);
    const cells = [];
    let { x, y } = from;
    let error = dx - dy;
    for (let left = Math.max(dx, dy); left >= 0; left -= 1) {
      cells.push({ x, y });
      const doubled = error * 2;
      if (doubled > -dy) { error -= dy; x += stepX; }
      if (doubled < dx) { error += dx; y += stepY; }
    }
    return cells;
  }

  // from에서 to까지 value로 칠한다(null이면 지운다). 격자 밖의 칸은 건너뛴다.
  // 바뀐 칸이 없으면 받은 그림을 그대로 돌려준다.
  function paintLine(drawing, from, to, value) {
    const next = [...drawing];
    let changed = false;
    for (const { x, y } of cellsBetween(from, to)) {
      if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) continue;
      const index = y * SIZE + x;
      if (next[index] === value) continue;
      next[index] = value;
      changed = true;
    }
    return changed ? next : drawing;
  }

  function serialize(drawing) {
    return drawing.map((value) => (value === null ? '.' : value.toString(16))).join('');
  }

  // 저장값이 없거나 잘못됐으면 빈 그림을 돌려준다.
  function parse(saved) {
    if (typeof saved !== 'string' || !SAVED_FORMAT.test(saved)) return createDrawing();
    return Array.from(saved, (letter) => (letter === '.' ? null : parseInt(letter, 16)));
  }

  return { SIZE, PALETTE, createDrawing, isEmpty, cellsBetween, paintLine, serialize, parse };
})();

if (typeof module !== 'undefined') module.exports = PixelDrawing;

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  SIZE, PALETTE, createDrawing, isEmpty, cellsBetween, paintLine, serialize, parse,
} = require('./drawing.js');

const at = (x, y) => ({ x, y });

// 칠해진 칸을 "x,y" 목록으로 돌려준다.
function painted(drawing) {
  return drawing.flatMap((value, index) => (
    value === null ? [] : [`${index % SIZE},${Math.floor(index / SIZE)}`]
  ));
}

test('팔레트는 계획의 16색이다', () => {
  assert.deepEqual(PALETTE.map(({ name, color }) => `${name} ${color}`), [
    '검정 #000000', '진회색 #555555', '회색 #AAAAAA', '흰색 #FFFFFF',
    '빨강 #E53935', '주황 #FB8C00', '노랑 #FFEB3B', '연두 #8BC34A',
    '초록 #2E7D32', '청록 #00ACC1', '하늘 #81D4FA', '파랑 #1E62D0',
    '보라 #7B3FC4', '분홍 #F48FB1', '갈색 #795548', '살구 #FFCC99',
  ]);
});

test('새 그림은 빈칸 256개다', () => {
  const drawing = createDrawing();
  assert.equal(drawing.length, 256);
  assert.ok(isEmpty(drawing));
});

test('한 칸을 칠하고, 다른 색으로 바꾸고, 지운다', () => {
  const empty = createDrawing();
  const black = paintLine(empty, at(3, 2), at(3, 2), 0);
  assert.equal(black[2 * SIZE + 3], 0);
  assert.deepEqual(painted(black), ['3,2']);
  assert.ok(!isEmpty(black), '검정(0번)도 칠한 칸이다');

  const red = paintLine(black, at(3, 2), at(3, 2), 4);
  assert.equal(red[2 * SIZE + 3], 4);
  assert.ok(isEmpty(paintLine(red, at(3, 2), at(3, 2), null)));

  assert.ok(isEmpty(empty), '받은 그림을 고치지 않는다');
  assert.equal(black[2 * SIZE + 3], 0);
});

test('바뀐 칸이 없으면 받은 그림을 그대로 돌려준다', () => {
  const empty = createDrawing();
  assert.equal(paintLine(empty, at(0, 0), at(15, 15), null), empty);
  const drawing = paintLine(empty, at(1, 1), at(1, 1), 5);
  assert.equal(paintLine(drawing, at(1, 1), at(1, 1), 5), drawing);
});

test('가로, 세로, 대각선으로 잇는다', () => {
  assert.deepEqual(cellsBetween(at(1, 4), at(4, 4)), [at(1, 4), at(2, 4), at(3, 4), at(4, 4)]);
  assert.deepEqual(cellsBetween(at(4, 3), at(4, 1)), [at(4, 3), at(4, 2), at(4, 1)]);
  assert.deepEqual(cellsBetween(at(2, 0), at(0, 2)), [at(2, 0), at(1, 1), at(0, 2)]);
  assert.deepEqual(cellsBetween(at(7, 7), at(7, 7)), [at(7, 7)]);
});

test('어느 두 칸을 이어도 양 끝이 들어가고 끊기지 않는다', () => {
  for (const from of [at(0, 0), at(7, 5), at(15, 2)]) {
    for (let index = 0; index < SIZE * SIZE; index += 1) {
      const to = at(index % SIZE, Math.floor(index / SIZE));
      const cells = cellsBetween(from, to);
      assert.deepEqual(cells[0], from);
      assert.deepEqual(cells.at(-1), to);
      cells.slice(1).forEach((cell, i) => {
        const distance = Math.max(Math.abs(cell.x - cells[i].x), Math.abs(cell.y - cells[i].y));
        assert.equal(distance, 1);
      });
    }
  }
});

test('격자 밖을 지나는 구간은 칠하지 않는다', () => {
  const empty = createDrawing();
  assert.deepEqual(painted(paintLine(empty, at(13, 5), at(20, 5), 1)), ['13,5', '14,5', '15,5']);
  assert.equal(paintLine(empty, at(16, 0), at(16, 15), 1), empty);
  assert.equal(paintLine(empty, at(-1, 3), at(-1, 9), 1), empty);
  assert.equal(paintLine(empty, at(2, -1), at(9, -4), 1), empty);
  // 밖에서 밖으로 격자를 가로지르면 지나간 칸만 칠한다.
  assert.equal(painted(paintLine(empty, at(-5, 8), at(30, 8), 1)).length, SIZE);
});

test('비운 그림에 새로 칠해도 비우기 전 그림은 그대로다', () => {
  const before = paintLine(createDrawing(), at(0, 0), at(5, 5), 9);
  const copy = [...before];
  const cleared = createDrawing();
  assert.ok(isEmpty(cleared));
  assert.deepEqual(painted(paintLine(cleared, at(2, 2), at(2, 2), 3)), ['2,2']);
  assert.deepEqual(before, copy);
  assert.ok(isEmpty(createDrawing()), '빈 그림은 매번 새로 만든다');
});

test('저장값으로 바꿨다가 그대로 되돌린다', () => {
  let drawing = createDrawing();
  PALETTE.forEach((_, index) => { drawing = paintLine(drawing, at(index, 1), at(index, 1), index); });
  const saved = serialize(drawing);
  assert.equal(saved, `${'.'.repeat(16)}0123456789abcdef${'.'.repeat(224)}`);
  assert.deepEqual(parse(saved), drawing);
  assert.deepEqual(parse(serialize(createDrawing())), createDrawing());
});

test('저장값이 없거나 잘못됐으면 빈 그림이다', () => {
  const wrong = [
    null, undefined, '', 'null', '[]', '{"a":1}', 42,
    '0'.repeat(255), '0'.repeat(257), `${'0'.repeat(256)}\n`,
    'g'.repeat(256), 'A'.repeat(256), ' '.repeat(256), `${'0'.repeat(254)}🎨`,
  ];
  for (const saved of wrong) assert.deepEqual(parse(saved), createDrawing(), String(saved));
});

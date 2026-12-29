'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { newGame, move, getStatus, continueGame } = require('./game.js');

// 난수를 순서대로 돌려준다. 남은 값이 없으면 실패한다.
function sequence(...values) {
  return () => {
    assert.ok(values.length > 0, '난수를 예상보다 많이 썼다');
    return values.shift();
  };
}

const noRandom = sequence();
const _ = 0;

function stateOf(rows, extra = {}) {
  const cells = rows.flat().map((value, index) => (value ? { id: index + 1, value } : null));
  return { cells, score: 0, won: false, continued: false, nextId: 100, ...extra };
}

function rowsOf(state) {
  const values = state.cells.map((tile) => tile?.value ?? 0);
  return [0, 4, 8, 12].map((start) => values.slice(start, start + 4));
}

// 새 타일은 마지막 빈칸에 2로 생기게 한다.
const lastCell = () => sequence(0.999, 0);

function slideLeft(row) {
  return rowsOf(move(stateOf([row, [_, _, _, _], [_, _, _, _], [_, _, _, _]]), 'left', lastCell()).state)[0];
}

test('시작하면 서로 다른 칸에 타일 두 개가 놓인다', () => {
  const state = newGame(sequence(0, 0, 0, 0.95));
  assert.deepEqual(rowsOf(state), [[2, 4, _, _], [_, _, _, _], [_, _, _, _], [_, _, _, _]]);
  assert.equal(state.score, 0);
  assert.equal(getStatus(state), 'playing');
});

test('네 방향으로 끝까지 밀린다', () => {
  const start = stateOf([[_, _, _, _], [_, 2, _, _], [_, _, 4, _], [_, _, _, _]]);
  const expected = {
    left: [[_, _, _, _], [2, _, _, _], [4, _, _, _], [_, _, _, 2]],
    right: [[_, _, _, _], [_, _, _, 2], [_, _, _, 4], [_, _, _, 2]],
    up: [[_, 2, 4, _], [_, _, _, _], [_, _, _, _], [_, _, _, 2]],
    down: [[_, _, _, _], [_, _, _, _], [_, _, _, _], [_, 2, 4, 2]],
  };
  for (const [direction, rows] of Object.entries(expected)) {
    assert.deepEqual(rowsOf(move(start, direction, lastCell()).state), rows, direction);
  }
});

test('미는 방향 쪽부터, 한 번에 한 번만 합친다', () => {
  assert.deepEqual(slideLeft([2, 2, 2, _]), [4, 2, _, _]);
  assert.deepEqual(slideLeft([2, 2, 2, 2]), [4, 4, _, _]);
  assert.deepEqual(slideLeft([2, 2, 4, _]), [4, 4, _, _]);
  assert.deepEqual(slideLeft([2, _, _, 2]), [4, _, _, _]);
  assert.deepEqual(slideLeft([2, 4, 2, _]).slice(0, 3), [2, 4, 2]);
});

test('2 2 2는 어느 방향이든 미는 쪽 둘이 합쳐진다', () => {
  const row = stateOf([[2, 2, 2, _], [_, _, _, _], [_, _, _, _], [_, _, _, _]]);
  assert.deepEqual(rowsOf(move(row, 'right', lastCell()).state)[0], [_, _, 2, 4]);

  const column = stateOf([[2, _, _, _], [2, _, _, _], [2, _, _, _], [_, _, _, _]]);
  const first = (direction) => rowsOf(move(column, direction, lastCell()).state).map((cells) => cells[0]);
  assert.deepEqual(first('up'), [4, 2, _, _]);
  assert.deepEqual(first('down'), [_, _, 2, 4]);
});

test('합쳐서 생긴 숫자만큼 점수를 더한다', () => {
  const start = stateOf([[2, 2, 4, 4], [8, 8, _, _], [_, _, _, _], [_, _, _, _]], { score: 10 });
  const { state, merges } = move(start, 'left', lastCell());
  assert.equal(state.score, 10 + 4 + 8 + 16);
  assert.deepEqual(merges.map(({ index, from }) => ({ index, from })), [
    { index: 0, from: [1, 2] },
    { index: 1, from: [3, 4] },
    { index: 4, from: [5, 6] },
  ]);
  assert.equal(move(stateOf([[_, 2, _, _], [_, _, _, _], [_, _, _, _], [_, _, _, _]]), 'left', lastCell()).state.score, 0);
});

test('판이 그대로면 상태도 그대로고 난수도 쓰지 않는다', () => {
  const start = stateOf([[2, 4, _, _], [4, _, _, _], [_, _, _, _], [_, _, _, _]]);
  const result = move(start, 'left', noRandom);
  assert.equal(result.moved, false);
  assert.equal(result.state, start);
});

test('판이 바뀌면 빈칸 하나에만 새 타일이 생기고 받은 상태는 고치지 않는다', () => {
  const start = stateOf([[_, 2, _, _], [_, _, _, _], [_, _, _, _], [_, _, _, _]]);
  const before = structuredClone(start);
  const { state, moved } = move(start, 'left', sequence(0, 0));
  assert.equal(moved, true);
  assert.deepEqual(rowsOf(state), [[2, 2, _, _], [_, _, _, _], [_, _, _, _], [_, _, _, _]]);
  assert.deepEqual(start, before);
});

test('새 타일은 90%가 2, 10%가 4다', () => {
  const start = stateOf([[_, 2, _, _], [_, _, _, _], [_, _, _, _], [_, _, _, _]]);
  const spawned = (chance) => rowsOf(move(start, 'left', sequence(0, chance)).state)[0][1];
  const values = Array.from({ length: 100 }, (__, i) => spawned((i + 0.5) / 100));
  assert.equal(values.filter((value) => value === 2).length, 90);
  assert.equal(values.filter((value) => value === 4).length, 10);
});

test('새 타일은 모든 빈칸에 고르게 생긴다', () => {
  const start = stateOf([[_, 2, _, _], [_, _, _, _], [_, _, _, _], [_, _, _, _]]);
  const places = Array.from({ length: 15 }, (__, i) => (
    move(start, 'left', sequence((i + 0.5) / 15, 0)).state.cells.findIndex((tile, index) => index > 0 && tile)
  ));
  assert.deepEqual(places, Array.from({ length: 15 }, (__, i) => i + 1));
});

test('처음 2048을 만들면 이기고, 계속하면 다시 알리지 않는다', () => {
  const start = stateOf([[1024, 1024, _, _], [1024, 1024, _, _], [_, _, _, _], [_, _, _, _]]);
  const won = move(start, 'left', lastCell()).state;
  assert.equal(getStatus(won), 'won');
  assert.equal(move(won, 'right', noRandom).moved, false);

  const next = move(continueGame(won), 'up', lastCell()).state;
  assert.equal(rowsOf(next)[0][0], 4096);
  assert.equal(getStatus(next), 'playing');

  const again = stateOf([[1024, 1024, _, _], [_, _, _, _], [_, _, _, _], [_, _, _, _]], { won: true, continued: true });
  assert.equal(getStatus(move(again, 'left', lastCell()).state), 'playing');
  assert.equal(getStatus(newGame(Math.random)), 'playing');
});

test('빈칸도 합칠 이웃도 없으면 끝난다', () => {
  const full = [[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 2]];
  assert.equal(getStatus(stateOf(full)), 'over');
  assert.equal(move(stateOf(full), 'left', noRandom).moved, false);

  const withChange = (row, column, value) => {
    const rows = full.map((cells) => [...cells]);
    rows[row][column] = value;
    return getStatus(stateOf(rows));
  };
  assert.equal(withChange(3, 3, _), 'playing', '빈칸');
  assert.equal(withChange(0, 3, 2), 'playing', '가로 이웃');
  // 줄 끝과 다음 줄 처음은 이웃이 아니다.
  assert.equal(getStatus(stateOf([[2, 4, 8, 16], [16, 8, 4, 2], [2, 4, 8, 16], [16, 8, 4, 2]])), 'over');
  assert.equal(getStatus(stateOf([[2, 4, 8, 16], [2, 8, 4, 32], [4, 16, 8, 2], [16, 8, 4, 32]])), 'playing', '세로 이웃');
});

test('이긴 순간 더 움직일 수 없으면 승리 다음에 게임 오버다', () => {
  const start = stateOf([[1024, 1024, 8, 16], [4, 16, 32, 64], [8, 32, 64, 128], [16, 64, 128, 256]]);
  const won = move(start, 'left', sequence(0, 0)).state;
  assert.deepEqual(rowsOf(won)[0], [2048, 8, 16, 2]);
  assert.equal(getStatus(won), 'won');
  assert.equal(getStatus(continueGame(won)), 'over');
});

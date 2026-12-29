'use strict';

// 2048 규칙만 다룬다. 상태를 고치지 않고 새 상태를 돌려준다.
// 판은 길이 16인 배열이고, 칸은 null 또는 { id, value }다. id는 화면에서 같은 타일을 따라가는 데 쓴다.
const Game2048 = (() => {
  const SIZE = 4;
  const GOAL = 2048;

  // 방향마다 줄 네 개의 칸 번호를, 미는 쪽부터 차례로 적는다.
  const LINES = { left: [], right: [], up: [], down: [] };
  for (let i = 0; i < SIZE; i += 1) {
    const row = Array.from({ length: SIZE }, (_, j) => i * SIZE + j);
    const column = Array.from({ length: SIZE }, (_, j) => j * SIZE + i);
    LINES.left.push(row);
    LINES.right.push([...row].reverse());
    LINES.up.push(column);
    LINES.down.push([...column].reverse());
  }

  function addRandomTile(state, random) {
    const empty = state.cells.flatMap((tile, index) => (tile ? [] : [index]));
    const index = empty[Math.floor(random() * empty.length)];
    const value = random() < 0.9 ? 2 : 4;
    const cells = [...state.cells];
    cells[index] = { id: state.nextId, value };
    return { ...state, cells, nextId: state.nextId + 1 };
  }

  function newGame(random) {
    const empty = {
      cells: Array(SIZE * SIZE).fill(null),
      score: 0,
      won: false,
      continued: false,
      nextId: 1,
    };
    return addRandomTile(addRandomTile(empty, random), random);
  }

  // 판이 바뀌지 않으면 받은 상태를 그대로 돌려준다.
  // merges는 합쳐진 타일의 { index, id, from: [사라진 타일 id 두 개] } 목록이다.
  function move(state, direction, random) {
    if (getStatus(state) !== 'playing') return { state, moved: false, merges: [] };

    const cells = Array(SIZE * SIZE).fill(null);
    const merges = [];
    let { score, won, nextId } = state;

    for (const line of LINES[direction]) {
      const tiles = line.map((index) => state.cells[index]).filter(Boolean);
      let slot = 0;
      for (let i = 0; i < tiles.length; i += 1) {
        const index = line[slot];
        slot += 1;
        if (tiles[i].value !== tiles[i + 1]?.value) {
          cells[index] = tiles[i];
          continue;
        }
        const value = tiles[i].value * 2;
        cells[index] = { id: nextId, value };
        merges.push({ index, id: nextId, from: [tiles[i].id, tiles[i + 1].id] });
        nextId += 1;
        score += value;
        if (value === GOAL) won = true;
        i += 1;
      }
    }

    if (cells.every((tile, index) => tile === state.cells[index])) {
      return { state, moved: false, merges: [] };
    }
    return {
      state: addRandomTile({ ...state, cells, score, won, nextId }, random),
      moved: true,
      merges,
    };
  }

  function canMove({ cells }) {
    return cells.some((tile, index) => {
      if (!tile) return true;
      const right = index % SIZE < SIZE - 1 ? cells[index + 1] : null;
      const below = cells[index + SIZE];
      return tile.value === right?.value || tile.value === below?.value;
    });
  }

  // 이긴 순간 더 움직일 수 없어도 승리를 먼저 알린다.
  function getStatus(state) {
    if (state.won && !state.continued) return 'won';
    return canMove(state) ? 'playing' : 'over';
  }

  function continueGame(state) {
    return { ...state, continued: true };
  }

  return { SIZE, newGame, move, getStatus, continueGame };
})();

if (typeof module !== 'undefined') module.exports = Game2048;

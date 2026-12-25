import { expect, test } from "bun:test";
import { grid, move, remember, type Layout, type Direction, type Memory } from "../src/ui/navigation";

const directions: Direction[] = ["up", "down", "left", "right"];
function layout(columns = 3): Layout {
  return {
    entries: [...grid("cards", ["a", "b", "c", "d", "e"], columns), ...grid("footer", ["go"], 1)],
    exits: { cards: { down: "footer" }, footer: { up: "cards" } },
  };
}

const edges = {
  a: ["a", "d", "a", "b"],
  b: ["b", "e", "a", "c"],
  c: ["c", "e", "b", "c"],
  d: ["a", "go", "d", "e"],
  e: ["b", "go", "d", "e"],
  go: ["a", "go", "go", "go"],
};
for (const [id, row] of Object.entries(edges)) {
  directions.forEach((dir, i) => test(`${id} ${dir}`, () => {
    const result = move(layout(), id, dir);
    expect(result.id).toBe(row[i]);
    expect(result.kind).toBe(row[i] === id ? "stay" : "focus");
  }));
}

test("ragged row remembers desired column even across footer", () => {
  let id = "c";
  let memory: Memory | undefined;
  for (const [dir, target] of [["down", "e"], ["down", "go"], ["up", "e"], ["up", "c"],
                               ["down", "e"], ["left", "d"], ["up", "a"]] as const) {
    const result = move(layout(), id, dir, memory);
    expect(result.id).toBe(target);
    ({ id, memory } = result);
  }
});

test("disabled rows are skipped and ties go left", () => {
  const entries = grid("items", [..."abcdefghi"], 3);
  for (const item of entries) item.enabled = !"defh".includes(item.id);
  expect(move({ entries }, "b", "down").id).toBe("g");
  expect(move({ entries }, "g", "right").id).toBe("i");
  expect(move({ entries }, "i", "up").id).toBe("c");
});

test("all enabled entries reachable and bridges reversible after reflow", () => {
  for (const columns of [1, 2, 3, 5]) {
    const board = layout(columns);
    const reached = new Set(["a"]);
    for (const id of reached) {
      for (const dir of directions) {
        const result = move(board, id, dir);
        reached.add(result.id);
        if (id !== "go" && result.id === "go") {
          expect(move(board, "go", "up", result.memory).id).toBe(id);
        }
      }
    }
    expect(reached.size).toBe(board.entries.length);
  }
  const old = move(layout(), "e", "down");
  const restored = move(layout(2), "go", "up", old.memory);
  expect(restored.id).toBe("e");
  expect(move(layout(2), "e", "up", restored.memory).id).toBe("c");
});

test("restore by slot after removal, then previous, then safe exit", () => {
  const memory = move(layout(), "d", "down").memory;
  const board = layout();
  board.entries = [...grid("cards", ["a", "b", "c", "e"], 3), ...grid("footer", ["go"], 1)];
  expect(move(board, "go", "up", memory).id).toBe("e");
  board.entries[3].destructive = true;
  expect(move(board, "go", "up", memory).id).toBe("c");
  for (const entry of board.entries.slice(0, 3)) entry.enabled = false;
  board.entries = [...board.entries, ...grid("header", ["back"], 1)];
  board.safeExit = { cards: "back" };
  expect(move(board, "go", "up", memory).id).toBe("back");
  board.entries.at(-1)!.destructive = true;
  expect(move(board, "go", "up", memory).kind).toBe("stay");
});

test("native selection replaces old column, memory is immutable and isolated", () => {
  const board = layout();
  const previous = move(board, "c", "down").memory;
  const fresh = remember(board, "e", previous);
  expect(move(board, "e", "up", fresh).id).toBe("b");
  expect(move(board, "e", "up", previous).id).toBe("c");
  expect(move(board, "go", "up").id).toBe("a");
});

test("empty, missing, disabled and isolated controls stay put", () => {
  for (const entries of [[], grid("x", ["a"], 1), grid("x", ["b"], 1)]) {
    for (const dir of directions) expect(move({ entries }, "a", dir).kind).toBe("stay");
  }
  const board = layout();
  board.entries[0].enabled = false;
  expect(move(board, "a", "right").kind).toBe("stay");
  expect(() => grid("x", [], 0)).toThrow();
});

test("reflow resets a ragged-row preference even if the cell stays in place", () => {
  const entries = grid("cards", [..."abcdefg"], 4);
  const old = move({ entries }, "d", "down");
  expect(old.id).toBe("g");
  const compact = grid("cards", [..."abcdef"], 3);
  compact[5].id = "g";
  // Same row and column, different grid width. Expanding again must not remember column 3.
  const focus = remember({ entries: compact }, "g", old.memory);
  expect(move({ entries }, "g", "up", focus).id).toBe("c");
});

test("horizontal exits restore the originating row, including an explicit destructive selection", () => {
  const entries = [...grid("list", ["equip", "sell"], 1), ...grid("details", ["inspect"], 1)];
  entries[1].destructive = true;
  const board: Layout = { entries, exits: { list: { right: "details" }, details: { left: "list" } } };
  const out = move(board, "sell", "right");
  expect(out.id).toBe("inspect");
  expect(move(board, out.id, "left", out.memory).id).toBe("sell");
  entries[1].enabled = false;
  expect(move(board, out.id, "left", out.memory).id).toBe("equip");
});

test("a disabled middle cell never changes horizontal movement or creates a wrap", () => {
  const entries = grid("cards", [..."abcdefghi"], 3);
  entries[1].enabled = false;
  expect(move({ entries }, "a", "right").id).toBe("c");
  expect(move({ entries }, "c", "right").kind).toBe("stay");
  expect(move({ entries }, "c", "left").id).toBe("a");
});

test("layout input order does not decide ties or mutate the caller", () => {
  const entries = grid("cards", [..."abcdef"], 3).reverse();
  entries.find(e => e.id === "e")!.enabled = false;
  Object.freeze(entries);
  expect(move({ entries }, "b", "down").id).toBe("d");
  expect(entries[0].id).toBe("f");
});

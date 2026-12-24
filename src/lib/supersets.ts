type Block = {
  superset?: number | null;
  sets: { setType: string; completed: boolean }[];
};

// Count working sets only. After one exercise in a round, visit the
// remaining exercises in order. Never change which sets are checked.
export function afterSet(groups: Block[], gi: number, si: number) {
  const block = groups[gi];
  const normal = { target: -1, rest: true };
  if (block?.superset == null || !block.sets[si] || block.sets[si].setType === "warmup")
    return normal;
  const round = block.sets.slice(0, si).filter((s) => s.setType !== "warmup").length;
  const members = groups.flatMap((g, index) => (g.superset === block.superset ? [index] : []));
  if (members.length < 2) return normal;
  const pos = members.indexOf(gi);
  for (const index of [...members.slice(pos + 1), ...members.slice(0, pos)]) {
    const peer = groups[index].sets.filter((s) => s.setType !== "warmup")[round];
    if (peer && !peer.completed) return { target: index, rest: false };
  }
  const target = members.find((index) =>
    groups[index].sets.some((s, j) => !s.completed && !(gi === index && j === si)),
  );
  return { target: target ?? -1, rest: true };
}

type Linked = { superset?: number | null };
export type Run = { superset: number | null; members: number[] };

// Neighbouring lifts of one superset form a single visual block. A lift whose
// partners were all removed is an ordinary lift again.
export function runs(groups: Linked[]): Run[] {
  const count = new Map<number, number>();
  for (const g of groups)
    if (g.superset != null) count.set(g.superset, (count.get(g.superset) ?? 0) + 1);
  const list: Run[] = [];
  groups.forEach((g, i) => {
    const superset = g.superset != null && count.get(g.superset)! > 1 ? g.superset : null;
    const last = list.at(-1);
    if (superset != null && last?.superset === superset) last.members.push(i);
    else list.push({ superset, members: [i] });
  });
  return list;
}

// "A1", "A2", "B1"… in workout order, also when the members are not adjacent.
export function supersetTags(groups: Linked[]): (string | null)[] {
  const letters: number[] = [];
  const seen = new Map<number, number>();
  const tags: (string | null)[] = groups.map(() => null);
  for (const run of runs(groups)) {
    if (run.superset == null) continue;
    if (!letters.includes(run.superset)) letters.push(run.superset);
    for (const i of run.members) {
      const n = (seen.get(run.superset) ?? 0) + 1;
      seen.set(run.superset, n);
      tags[i] = String.fromCharCode(65 + (letters.indexOf(run.superset) % 26)) + n;
    }
  }
  return tags;
}

// Working rounds only: a round is done when every lift that has it is checked.
export function roundsOf(groups: Block[], superset: number) {
  const rows = groups
    .filter((g) => g.superset === superset)
    .map((g) => g.sets.filter((s) => s.setType !== "warmup"));
  const total = Math.max(0, ...rows.map((r) => r.length));
  let done = 0;
  for (let i = 0; i < total; i++) if (rows.every((r) => !r[i] || r[i].completed)) done++;
  return { done, total };
}

// Move within a superset first; at its edge the whole superset moves, and other
// lifts jump over it, so reordering never splits a pair. Null: nowhere to go.
export function moveLift<T extends Linked>(groups: T[], gi: number, dir: -1 | 1) {
  const list = runs(groups).map((r) => r.members);
  const at = list.findIndex((m) => m.includes(gi));
  if (at < 0) return null;
  const pos = list[at].indexOf(gi);
  if (list[at][pos + dir] !== undefined) {
    const members = [...list[at]];
    [members[pos], members[pos + dir]] = [members[pos + dir], members[pos]];
    list[at] = members;
  } else if (list[at + dir]) [list[at], list[at + dir]] = [list[at + dir], list[at]];
  else return null;
  const order = list.flat();
  return { groups: order.map((i) => groups[i]), index: order.indexOf(gi) };
}

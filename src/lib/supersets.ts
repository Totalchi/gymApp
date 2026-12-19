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

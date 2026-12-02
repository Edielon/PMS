/* PMS — activity network helpers: successor map and topological sort. */

/** Map of id -> [{ id: successorId, type, lagWd }] built from predecessor lists (missing ids skipped). */
export function successorsOf(acts) {
  const ids = new Set(acts.map((a) => a.id));
  const succ = Object.fromEntries(acts.map((a) => [a.id, []]));
  for (const a of acts)
    for (const p of a.predecessors || [])
      if (ids.has(p.activityId)) succ[p.activityId].push({ id: a.id, type: p.type, lagWd: p.lagWd || 0 });
  return succ;
}

/**
 * Kahn's algorithm. Links to missing activities are ignored here (checks report them).
 * Returns { order, cycle }: on a cycle, order is [] and cycle is the loop path with the
 * first id repeated at the end, e.g. ['A','B','A'].
 */
export function topoSort(acts) {
  const ids = new Set(acts.map((a) => a.id));
  const succ = successorsOf(acts);
  const indeg = Object.fromEntries(acts.map((a) => [a.id, 0]));
  for (const a of acts) for (const p of a.predecessors || []) if (ids.has(p.activityId)) indeg[a.id]++;
  const queue = acts.filter((a) => indeg[a.id] === 0).map((a) => a.id);
  const order = [];
  while (queue.length) {
    const id = queue.shift();
    order.push(id);
    for (const s of succ[id]) if (--indeg[s.id] === 0) queue.push(s.id);
  }
  if (order.length === acts.length) return { order, cycle: null };
  return { order: [], cycle: findCycle(acts, ids) };
}

function findCycle(acts, ids) {
  const preds = Object.fromEntries(
    acts.map((a) => [a.id, (a.predecessors || []).map((p) => p.activityId).filter((x) => ids.has(x))]),
  );
  const state = {};
  const stack = [];
  let found = null;
  const visit = (id) => {
    state[id] = 1;
    stack.push(id);
    for (const p of preds[id]) {
      if (found) return;
      if (state[p] === 1) {
        const loop = stack.slice(stack.indexOf(p)).reverse();
        found = [...loop, loop[0]];
        return;
      }
      if (!state[p]) visit(p);
    }
    stack.pop();
    state[id] = 2;
  };
  for (const a of acts) if (!state[a.id] && !found) visit(a.id);
  // reverse() above turns the predecessor walk into successor (dependency) order: A → B means B follows A.
  return found;
}

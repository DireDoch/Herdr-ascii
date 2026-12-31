// The commit graph, exact: one row per commit, one lane per line still waiting for
// its commit. No cap on lanes and nothing merged for looks. Pure, node-tested.
//
// Commits come newest first, no parent before its children (`--date-order`). A row:
//   lane     the commit's own lane
//   into     lanes whose line ends here, from the row above (its children)
//   out      lanes its lines leave by, in the order of its parents
//   through  lanes that go straight past
//   width    lanes this row needs
// A lane can be in both `out` and `through`: the line joins one already going to that parent.
export function createGraph() {
  const lanes = []; // lane -> hash its line is going to, or null when free
  const free = () => { const i = lanes.indexOf(null); return i < 0 ? lanes.length : i; };

  // The same few lists of lanes come back row after row: kept once, not once per commit
  // (see PLAIN in read.js). Rows are never changed, so sharing is safe.
  const lists = new Map();
  const once = (list) => { const key = list.join(); if (!lists.has(key)) lists.set(key, list); return lists.get(key); };

  function row({ hash, parents }) {
    const into = [], through = [];
    lanes.forEach((to, i) => { if (to === hash) into.push(i); else if (to !== null) through.push(i); });
    const lane = into[0] ?? free();
    for (const i of into) lanes[i] = null;
    const out = parents.map((parent, n) => {
      // The first parent goes on in the commit's own lane; the others join a line
      // already going there, or open a lane.
      const at = n === 0 ? lane : lanes.indexOf(parent);
      const to = at < 0 ? free() : at;
      lanes[to] = parent;
      return to;
    });
    while (lanes.length && lanes.at(-1) === null) lanes.pop();
    return { lane, into: once(into), out: once(out), through: once(through), width: Math.max(lane, ...into, ...out, ...through) + 1 };
  }

  return {
    // The next commits' rows. Rows already given never change, so a long history can
    // be laid out in slices and continued when more of it is loaded.
    append: (commits) => commits.map(row),
  };
}

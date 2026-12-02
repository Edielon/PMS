/* PMS — baseline snapshot and float erosion (main brief §3.2, §3.5). */

export function snapshotBaseline(cpm) {
  const acts = {};
  for (const [id, r] of Object.entries(cpm.results || {}))
    acts[id] = { ES: r.ES, EF: r.EF, LS: r.LS, LF: r.LF, TF: r.TF, FF: r.FF, esDate: r.esDate, efDate: r.efDate };
  return { finish: cpm.finish, finishDate: cpm.finishDate, acts };
}

/** Baseline TF − current TF per activity; null where either side has no float (missing or completed). */
export function floatErosion(baseline, cpm) {
  const out = {};
  for (const [id, r] of Object.entries(cpm.results || {})) {
    const b = baseline && baseline.acts && baseline.acts[id];
    out[id] = b && b.TF != null && r.TF != null ? b.TF - r.TF : null;
  }
  return out;
}

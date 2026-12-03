/* PMS — links between fragnet instances (generator brief §G4.3–G4.4):
 * level chains, scoped suggested cross-links and the two wildcard rules.
 * Every function returns links as { from, to, type, lagWd } activity-id pairs.
 */
import { actId } from './generator.js';

const isWild = (ref) => String(ref).startsWith('*');
export const crossLinkId = (l) => `${l.from}>${l.to}`;

/** Start activities have no internal predecessor; end activities are no internal activity's predecessor (§G4.4). */
export function startCodes(f) {
  return f.activities.filter((a) => !(a.predecessors || []).length).map((a) => a.code);
}
export function endCodes(f) {
  const used = new Set(f.activities.flatMap((a) => (a.predecessors || []).map((p) => p.activity)));
  return f.activities.filter((a) => !used.has(a.code)).map((a) => a.code);
}

/** §G4.3: level n → n+1 for fragnets with a levelChain. */
export function chainLinks(library, instances, levels) {
  const out = [];
  for (const f of library.fragnets) {
    if (!f.levelChain) continue;
    // Level instances only (an instance made from a level has the level as its key); labelled areas never chain.
    const byLevel = Object.fromEntries(
      instances.filter((i) => i.fragnetId === f.id && i.levelId != null && i.instanceKey === i.levelId).map((i) => [i.levelId, i]),
    );
    for (let n = 0; n + 1 < levels.length; n++) {
      const a = byLevel[levels[n]];
      const b = byLevel[levels[n + 1]];
      if (a && b)
        out.push({ from: actId(f.id, f.levelChain.from, a.instanceKey), to: actId(f.id, f.levelChain.to, b.instanceKey), type: f.levelChain.type, lagWd: f.levelChain.lagWd });
    }
  }
  return out;
}

/** §G4.3 + §G4.4: suggested cross-links. Returns { links, skipped: [{ link, reason }] }. */
export function crossLinks(library, instances, levels, crossLinkOff = []) {
  const links = [];
  const wild = [];
  const skipped = [];
  const off = new Set(crossLinkOff);
  const ofFragnet = (fid) => instances.filter((i) => i.fragnetId === fid);
  const fragnet = (fid) => library.fragnets.find((f) => f.id === fid);
  const lvlIdx = (lv) => levels.indexOf(lv);
  for (const l of library.crossLinks) {
    const id = crossLinkId(l);
    if (off.has(id)) {
      skipped.push({ link: id, reason: 'unticked by the user' });
      continue;
    }
    // Wildcards (§G4.4)
    if (isWild(l.to) || isWild(l.from)) {
      const named = isWild(l.to) ? l.from : l.to;
      const [nfid, ncode] = named.split(':');
      const anchors = ofFragnet(nfid);
      if (!anchors.length) {
        skipped.push({ link: id, reason: `${nfid} is not selected` });
        continue;
      }
      const before = wild.length;
      for (const anchor of anchors) {
        if (isWild(l.to)) {
          for (const inst of instances.filter((i) => i.fragnetId !== nfid))
            for (const c of startCodes(fragnet(inst.fragnetId)))
              wild.push({ from: actId(nfid, ncode, anchor.instanceKey), to: actId(inst.fragnetId, c, inst.instanceKey), type: l.type, lagWd: l.lagWd });
        } else {
          const exclude = new Set(['F01-MOB', 'F30-TNC', 'F02-DEMOB', nfid]);
          for (const inst of instances.filter((i) => !exclude.has(i.fragnetId)))
            for (const c of endCodes(fragnet(inst.fragnetId)))
              wild.push({ from: actId(inst.fragnetId, c, inst.instanceKey), to: actId(nfid, ncode, anchor.instanceKey), type: l.type, lagWd: l.lagWd });
        }
      }
      if (wild.length === before) skipped.push({ link: id, reason: 'no other fragnet selected' });
      continue;
    }
    const [ffid, fcode] = l.from.split(':');
    const [tfid, tcode] = l.to.split(':');
    const A = ofFragnet(ffid);
    const B = ofFragnet(tfid);
    if (!A.length || !B.length) {
      skipped.push({ link: id, reason: `${!A.length ? ffid : tfid} is not selected` });
      continue;
    }
    const lowest = levels[0];
    const pairs = [];
    for (const a of A)
      for (const b of B) {
        let ok;
        switch (l.scope) {
          case 'same level':
            ok = a.levelId != null && a.levelId === b.levelId;
            break;
          case 'next level up':
            ok = a.levelId != null && b.levelId != null && lvlIdx(b.levelId) === lvlIdx(a.levelId) + 1;
            break;
          case 'ground level':
            ok = (a.levelId == null || a.levelId === lowest) && (b.levelId == null || b.levelId === lowest);
            break;
          case 'wet areas of the same level':
            ok = a.levelId != null && a.levelId === b.levelId && (a.fragnetId === 'F27-WPRF' ? a.wetArea : b.wetArea);
            break;
          default:
            ok = true;
        }
        if (ok) pairs.push([a, b]);
      }
    if (!pairs.length) skipped.push({ link: id, reason: `no matching instances for scope "${l.scope || 'all'}"` });
    for (const [a, b] of pairs) links.push({ from: actId(ffid, fcode, a.instanceKey), to: actId(tfid, tcode, b.instanceKey), type: l.type, lagWd: l.lagWd });
  }
  return { links, wildcard: wild, skipped };
}

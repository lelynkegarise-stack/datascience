import { parseCsv } from './csv.mjs';

// ---------------------------------------------------------
// FlavorGraph loading and ingredient matching (port of input.py)
// ---------------------------------------------------------
export function normalizeName(text) {
  return String(text).toLowerCase().replaceAll('_', ' ').split(/\s+/).filter(Boolean).join(' ').trim();
}

const UNIT_PATTERN = /\b\d*\s*[½¼¾⅓⅔⅛]?\s*(cups?|tablespoons?|tbsp|teaspoons?|tsp|pounds?|lbs?|ounces?|oz|grams?|g|kg|ml|cloves?|slices?|sheets?|cans?|packages?|pinch(?:es)?)\b/gi;

export function lightweightClean(text) {
  let t = String(text).toLowerCase();
  t = t.replace(/\([^)]*\)/g, ' ');
  t = t.replace(UNIT_PATTERN, ' ');
  t = t.replace(/[\d½¼¾⅓⅔⅛/.-]+/g, ' ');
  t = t.replace(/[^a-z\s%]/g, ' ');
  return t.split(/\s+/).filter(Boolean).join(' ');
}

export function normalizePlurals(text) {
  const words = [];
  for (let w of text.split(' ')) {
    if (!w) continue;
    if (w.length > 3 && w.endsWith('ies')) w = w.slice(0, -3) + 'y';
    else if (w.length > 3 && w.endsWith('oes')) w = w.slice(0, -2);
    else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
    words.push(w);
  }
  return words.join(' ');
}

export class FlavorGraph {
  constructor(nodesCsvText, edgesCsvText) {
    this.nameToId = new Map();
    this.idToName = new Map();
    this.adjacency = new Map(); // id -> [{ partner, score }]
    this.maxNameWords = 1;

    for (const row of parseCsv(nodesCsvText)) {
      if (row.node_type && row.node_type !== 'ingredient') continue;
      const norm = normalizeName(row.name);
      if (!norm) continue;
      const nid = Number(row.node_id);
      this.nameToId.set(norm, nid);
      this.idToName.set(nid, norm);
      this.maxNameWords = Math.max(this.maxNameWords, norm.split(' ').length);
    }

    for (const row of parseCsv(edgesCsvText)) {
      if (row.edge_type && row.edge_type !== 'ingr-ingr') continue;
      const a = Number(row.id_1);
      const b = Number(row.id_2);
      const score = Number(row.score);
      if (!Number.isFinite(score) || !this.idToName.has(a) || !this.idToName.has(b)) continue;
      if (!this.adjacency.has(a)) this.adjacency.set(a, []);
      if (!this.adjacency.has(b)) this.adjacency.set(b, []);
      this.adjacency.get(a).push({ partner: b, score });
      this.adjacency.get(b).push({ partner: a, score });
    }
  }

  score(a, b) {
    const partners = this.adjacency.get(a);
    if (!partners) return 0;
    for (const p of partners) if (p.partner === b) return p.score;
    return 0;
  }

  /** Ingredient node ids mentioned in a free-text ingredient list. */
  extractNodes(rawText) {
    if (typeof rawText !== 'string' || !rawText) return new Set();
    const cleaned = normalizePlurals(lightweightClean(rawText));
    const words = cleaned ? cleaned.split(' ') : [];
    const found = new Set();
    for (let i = 0; i < words.length; i++) {
      const maxN = Math.min(this.maxNameWords, words.length - i);
      for (let n = maxN; n >= 1; n--) {
        const phrase = words.slice(i, i + n).join(' ');
        if (phrase.length < 3) continue;
        if (this.nameToId.has(phrase)) {
          found.add(this.nameToId.get(phrase));
          i += n - 1;
          break;
        }
      }
    }
    return found;
  }

  idsToNames(nodeIds) {
    const names = [];
    for (const nid of nodeIds) {
      const name = this.idToName.get(nid);
      if (name !== undefined) names.push(name);
    }
    return names.sort();
  }

  /** Top FlavorGraph pairings for the user's ingredients, as [name, partnerName, score]. */
  topPairings(userIds, excludedIds, perUser = 3) {
    const suggested = [];
    for (const uid of [...userIds].sort((a, b) => a - b)) {
      const uName = this.idToName.get(uid) ?? String(uid);
      const candidates = (this.adjacency.get(uid) ?? []).filter(
        (p) => p.partner !== uid && !excludedIds.has(p.partner),
      );
      candidates.sort((a, b) => b.score - a.score);
      for (const c of candidates.slice(0, perUser)) {
        suggested.push([uName, this.idToName.get(c.partner) ?? String(c.partner), round4(c.score)]);
      }
    }
    return suggested;
  }
}

export function round4(x) {
  return Math.round(x * 10000) / 10000;
}

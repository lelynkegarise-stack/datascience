import { round4 } from './flavor.mjs';

// ---------------------------------------------------------
// Recipe recommendation (port of input.py's ranking, on top of the
// FlavorGraph pairing scores and the recipes stored in Postgres)
// ---------------------------------------------------------

/**
 * Rank the catalog (in-memory { id, rating, nodeIds } rows loaded from the
 * database) for the user's main and side ingredients.
 */
export function recommend({ graph, catalog, main, side, excluded, topN = 5 }) {
  const excludedIds = excluded ?? new Set();
  const mainIds = new Set();
  for (const text of main) for (const id of graph.extractNodes(text)) mainIds.add(id);
  const sideIds = new Set();
  for (const text of side) for (const id of graph.extractNodes(text)) sideIds.add(id);

  // Keep main ingredients distinct from side ingredients and remove excluded ones
  for (const id of excludedIds) {
    mainIds.delete(id);
    sideIds.delete(id);
  }
  for (const id of mainIds) sideIds.delete(id);
  const userIds = new Set([...mainIds, ...sideIds]);

  const scored = [];
  for (const row of catalog) {
    const nodes = Array.isArray(row.nodeIds) ? row.nodeIds : [];
    const nodeSet = new Set(nodes);

    const matchedMain = [...mainIds].filter((id) => nodeSet.has(id));
    const matchedSide = [...sideIds].filter((id) => nodeSet.has(id));
    const matchedUser = [...userIds].filter((id) => nodeSet.has(id));

    const mainCov = mainIds.size ? matchedMain.length / mainIds.size : 1;
    const sideCov = sideIds.size ? matchedSide.length / sideIds.size : 1;
    const usesExcluded = nodes.some((id) => excludedIds.has(id));

    const other = nodes.filter((id) => !userIds.has(id) && !excludedIds.has(id));
    const pairDetails = [];
    for (const u of matchedUser) {
      for (const r of other) {
        const s = graph.score(u, r);
        if (s > 0) pairDetails.push([u, r, s]);
      }
    }
    for (let i = 0; i < matchedUser.length; i++) {
      for (let j = i + 1; j < matchedUser.length; j++) {
        const s = graph.score(matchedUser[i], matchedUser[j]);
        if (s > 0) pairDetails.push([matchedUser[i], matchedUser[j], s]);
      }
    }
    pairDetails.sort((a, b) => b[2] - a[2]);
    const avgPairing = pairDetails.length
      ? pairDetails.reduce((sum, p) => sum + p[2], 0) / pairDetails.length
      : 0;

    const rating = typeof row.rating === 'number' && Number.isFinite(row.rating) ? row.rating : 0;
    let score = 0.45 * mainCov + 0.25 * sideCov + 0.2 * Math.min(avgPairing, 1) + 0.1 * Math.min(rating / 5, 1);
    if (mainIds.size && matchedMain.length === 0) score *= 0.1;
    if (usesExcluded) score *= 0.01; // push recipes with ingredients the user doesn't have to the back

    scored.push({
      id: row.id,
      mlScore: round4(score),
      flavorPairingScore: round4(avgPairing),
      matchedUserIngr: graph.idsToNames(matchedUser),
      pairedFlavors: pairDetails.slice(0, 5).map(([a, b, s]) => [
        graph.idToName.get(a) ?? String(a),
        graph.idToName.get(b) ?? String(b),
        round4(s),
      ]),
    });
  }

  scored.sort(
    (a, b) => b.mlScore - a.mlScore || b.flavorPairingScore - a.flavorPairingScore,
  );

  return {
    recipes: scored.slice(0, topN),
    suggestedPairs: graph.topPairings(userIds, excludedIds),
  };
}

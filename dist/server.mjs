import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import service from './service.mjs';
import { FlavorGraph } from './flavor.mjs';
import { recommend } from './recommend.mjs';
import { parseCsv } from './csv.mjs';
import { homePage } from './page.mjs';

// The service's dependency on the database, hydrated once at module level.
const { db } = service.load();

const dataFile = (name) => new URL(`./data/${name}`, import.meta.url);
const graph = new FlavorGraph(
  readFileSync(dataFile('nodes.csv'), 'utf8'),
  readFileSync(dataFile('edges.csv'), 'utf8'),
);

function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Load the recipe corpus from the CSV into Postgres the first time the app runs. */
async function seedIfNeeded() {
  const counted = await db.client.orm.public.Recipe.aggregate((a) => ({ n: a.count() }));
  if (counted.n > 0) return;

  const rows = parseCsv(readFileSync(dataFile('recipes.csv'), 'utf8'));
  const seen = new Set();
  const recipes = [];
  for (const row of rows) {
    const name = row.recipe_name;
    const ingredients = row.ingredients;
    const directions = row.directions;
    if (!name || !ingredients || !directions) continue;
    const key = `${name}|${ingredients}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const nodeIds = [...graph.extractNodes(ingredients)];
    const rating = row.rating === '' ? null : Number(row.rating);
    recipes.push({
      id: recipes.length,
      name,
      ingredients,
      directions,
      rating: rating !== null && Number.isFinite(rating) ? rating : null,
      nodeIds,
    });
  }

  await db.client.transaction(async (tx) => {
    for (const part of chunk(recipes, 500)) {
      await tx.execute(tx.sql.public.recipes.insert(part).build());
    }
  });
  console.log(`seeded ${recipes.length} recipes`);
}

/** In-memory catalog for ranking, loaded from the database. */
async function loadCatalog() {
  return db.client.orm.public.Recipe.select('id', 'rating', 'nodeIds').all();
}

const ready = (async () => {
  await seedIfNeeded();
  const catalog = await loadCatalog();
  console.log(`catalog ready: ${catalog.length} recipes`);
  return { catalog };
})();

function listParam(raw) {
  return String(raw ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');

    if (url.pathname === '/' || url.pathname === '/index.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(homePage());
      return;
    }

    if (url.pathname === '/api/recommend') {
      const state = await ready;
      const main = listParam(url.searchParams.get('main'));
      const side = listParam(url.searchParams.get('side'));
      const excludedIds = new Set();
      for (const text of listParam(url.searchParams.get('exclude'))) {
        for (const id of graph.extractNodes(text)) excludedIds.add(id);
      }
      const topN = Math.min(Math.max(Number(url.searchParams.get('top')) || 5, 1), 10);

      const { recipes, suggestedPairs } = recommend({
        graph,
        catalog: state.catalog,
        main,
        side,
        excluded: excludedIds,
        topN,
      });

      // Full recipe rows come from the database.
      const ids = recipes.map((r) => r.id);
      const fullRows = ids.length
        ? await db.client.orm.public.Recipe.where((r) => r.id.in(ids)).all()
        : [];
      const byId = new Map(fullRows.map((row) => [row.id, row]));

      const payload = recipes
        .filter((r) => byId.has(r.id))
        .map((r) => {
          const row = byId.get(r.id);
          return {
            id: r.id,
            name: row.name,
            ingredients: row.ingredients,
            directions: row.directions,
            rating: row.rating,
            mlScore: r.mlScore,
            flavorPairingScore: r.flavorPairingScore,
            matchedUserIngr: r.matchedUserIngr,
            pairedFlavors: r.pairedFlavors,
          };
        });

      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ recipes: payload, suggestedPairs }));
      return;
    }

    if (url.pathname === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
  } catch (err) {
    console.error('request failed:', err);
    res.writeHead(500, { 'content-type': 'text/plain' });
    res.end('internal error');
  }
});

process.on('uncaughtException', (err) => console.error('uncaughtException:', err));
process.on('unhandledRejection', (err) => console.error('unhandledRejection:', err));

const port = service.port();
server.listen(port, '0.0.0.0', () => {
  console.log(`pomadoro listening on 0.0.0.0:${port}`);
});

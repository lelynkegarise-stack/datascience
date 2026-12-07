export function homePage() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pomadoro — recipe recommender</title>
<style>
  body { font-family: system-ui, sans-serif; max-width: 44rem; margin: 2rem auto; padding: 0 1rem; color: #222; }
  h1 { color: #b3311c; }
  input { width: 100%; padding: .5rem; margin: .25rem 0 1rem; box-sizing: border-box; }
  button { background: #b3311c; color: #fff; border: 0; padding: .6rem 1.2rem; border-radius: 6px; font-size: 1rem; cursor: pointer; }
  .recipe { border: 1px solid #ddd; border-radius: 8px; padding: 1rem; margin: 1rem 0; }
  .recipe h2 { margin: 0 0 .25rem; font-size: 1.1rem; }
  .meta { color: #777; font-size: .85rem; margin-bottom: .5rem; }
  pre { white-space: pre-wrap; font-family: inherit; }
</style>
</head>
<body>
<h1>🍅 Pomadoro</h1>
<p>Tell me what you have — I'll recommend recipes from the database, ranked by
FlavorGraph flavor-pairing scores.</p>
<label>Main ingredients (comma-separated)</label>
<input id="main" value="apple, cranberry">
<label>Side / pantry ingredients (comma-separated)</label>
<input id="side" value="butter, sugar">
<button onclick="go()">Recommend</button>
<div id="out"></div>
<script>
async function go() {
  const out = document.getElementById('out');
  out.textContent = 'Searching…';
  const params = new URLSearchParams({
    main: document.getElementById('main').value,
    side: document.getElementById('side').value,
  });
  const res = await fetch('/api/recommend?' + params);
  const data = await res.json();
  out.textContent = '';
  if (!data.recipes.length) { out.textContent = 'No matching recipes found.'; return; }
  for (const r of data.recipes) {
    const div = document.createElement('div');
    div.className = 'recipe';
    div.innerHTML = '<h2></h2><div class="meta"></div><h3>Ingredients</h3><pre></pre><h3>Directions</h3><pre></pre>';
    div.querySelector('h2').textContent = r.name;
    div.querySelector('.meta').textContent =
      'score ' + r.mlScore + ' · flavor pairing ' + r.flavorPairingScore +
      ' · matched: ' + (r.matchedUserIngr.join(', ') || 'none');
    div.querySelectorAll('pre')[0].textContent = r.ingredients;
    div.querySelectorAll('pre')[1].textContent = r.directions;
    out.appendChild(div);
  }
}
</script>
</body>
</html>`;
}

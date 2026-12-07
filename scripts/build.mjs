import { cp, mkdir, rm } from 'node:fs/promises';

// Copy-build: the deploy ships exactly the build output, so every file the
// app reads at run time (including the CSV data) must live in dist/.
await rm('dist', { recursive: true, force: true });
await cp('src', 'dist', { recursive: true });
await mkdir('dist/data', { recursive: true });
await cp('recipes.csv', 'dist/data/recipes.csv');
await cp('external/inputs/nodes_191120.csv', 'dist/data/nodes.csv');
await cp('external/inputs/edges_191120.csv', 'dist/data/edges.csv');
console.log('built dist/');

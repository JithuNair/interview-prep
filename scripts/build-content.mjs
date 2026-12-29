// Placeholder; replaced in phase 2.
import { mkdirSync, writeFileSync } from 'node:fs';
mkdirSync('public/content', { recursive: true });
writeFileSync('public/content/bank.json', JSON.stringify({ items: [] }));

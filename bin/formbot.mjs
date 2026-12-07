#!/usr/bin/env node
// Node 22.18 以降は TypeScript をそのまま動かせる
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const [maj, min] = process.versions.node.split('.').map(Number);
if (maj < 22 || (maj === 22 && min < 18)) { console.error('Node.js 22.18 以降が必要です（いまは ' + process.versions.node + '）'); process.exit(1); }
await import(join(dirname(fileURLToPath(import.meta.url)), '..', 'cli.ts'));

// lib/js/fill.js（ページの中で動く入力の関数）を、ビルドに含まれる TS の文字列にする
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(new URL('../lib/js/fill.js', import.meta.url), 'utf8');
writeFileSync(new URL('../lib/js/fill.gen.ts', import.meta.url), '// 自動生成: node scripts/gen-fill.mjs（もとは lib/js/fill.js）\nexport const FILL = ' + JSON.stringify(src) + ';\n');

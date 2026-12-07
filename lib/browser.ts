// ブラウザを起動する。パソコンに入っている Google Chrome を、画面を出さずに使う
import { chromium, type Browser } from 'playwright-core';
import { existsSync } from 'node:fs';

export const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

const CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];

export async function launch(): Promise<Browser> {
  const headless = process.env.FORMBOT_HEADED !== '1';   // FORMBOT_HEADED=1 で画面を出して動きを見られる
  const path = CANDIDATES.find(p => p && existsSync(p));
  if (path) return chromium.launch({ executablePath: path, headless, args: ['--no-sandbox'] });
  try { return await chromium.launch({ channel: 'chrome', headless }); }
  catch { throw new Error('Google Chrome が見つかりません。Chrome を入れるか、CHROME_PATH に Chrome の場所を書いてください。'); }
}

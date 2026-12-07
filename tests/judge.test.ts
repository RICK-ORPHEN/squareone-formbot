import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanHook, normalizeVerdicts, parseVerdicts } from '../lib/judge.ts';
import { closedReason } from '../lib/bizday.ts';

test('一文を相手を立てる言い方に整える', () => {
  assert.equal(cleanHook('岩手県で建築・土木工事を手がけている総合建設業者。', '岩手県の総合建設業者 建築・土木工事'), '岩手県で建築・土木工事を手がけている総合建設業者でいらっしゃる');
  assert.equal(cleanHook('ステンレスとチタンの加工、シャーリング、レーザー加工を手がけている。', 'x'), 'ステンレスとチタンの加工、シャーリング、レーザー加工を手がけていらっしゃる');
  assert.equal(cleanHook('建設コンサルタント業務として設計業務、発注者支援業務、事業監理業務を提供している。', 'x'), '建設コンサルタント業務として設計業務、発注者支援業務、事業監理業務を提供されている');
  assert.equal(cleanHook('砂糖や小麦などを仕入れ、食品メーカーへの販売を行っていらっしゃる。', 'x'), '砂糖や小麦などを仕入れ、食品メーカーへの販売を行っていらっしゃる');
  assert.equal(cleanHook('110年以上の実績を持つ倉庫業者で物流サービスを提供している', '明治39年から110年以上続きます'), '110年以上の実績を持つ倉庫業者で物流サービスを提供されている');
  assert.equal(cleanHook('創業200年の老舗として事業を営まれている', '創業100年'), null);   // 説明文にない数字
  assert.equal(cleanHook('すごい会社', 'x'), null);
});

test('Claude Code の答えを取り込む', () => {
  const cands = Array.from({ length: 3 }, (_, i) => ({ name: 'A' + i, form_url: '', title: '', choice: '', desc: '金属加工' }));
  const raw = parseVerdicts('```json\n[{"i":0,"ok":true,"offer":"zzz","hook":"金属加工を手がけている"},{"i":1,"ok":false,"reason":"消費者向け"}]\n```');
  const v = normalizeVerdicts(cands, raw, { offers: [{ key: 'p0', name: 'x', fitsWhom: '' }], competitors: '' });
  assert.equal(v[0]!.ok, true); assert.equal(v[0]!.offer, 'p0'); assert.equal(v[0]!.hook, '金属加工を手がけていらっしゃると拝見し、ご連絡いたしました。');
  assert.equal(v[1]!.ok, false); assert.equal(v[2], undefined);
});

test('送らない日', () => {
  const d = (s: string) => new Date(s + 'T00:00:00Z');
  assert.equal(closedReason(d('2026-11-23')), '祝日');
  assert.equal(closedReason(d('2026-11-24')), '');
  assert.equal(closedReason(d('2026-12-05')), '土日');
  assert.equal(closedReason(d('2026-12-29')), '年末年始');
  assert.equal(closedReason(d('2026-11-23'), { send_on_dates: ['2026-11-23'] }), '');
});

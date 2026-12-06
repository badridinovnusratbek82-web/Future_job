import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function loadEngineFromIndexHtml() {
  const htmlPath = path.resolve(process.cwd(), 'index.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const match = html.match(/<script id="fp-engine">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Expected <script id="fp-engine"> block in index.html');
  const sandbox: Record<string, any> = {};
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(match[1], sandbox);
  assert.ok(sandbox.FuturePathEngine, 'Expected FuturePathEngine to be exported');
  return sandbox.FuturePathEngine;
}

const E = loadEngineFromIndexHtml();

test('dataset includes at least 24 complete professions across 5 sectors', () => {
  assert.ok(E.PROFESSIONS.length >= 24, `Expected >=24 professions, got ${E.PROFESSIONS.length}`);
  const sectors = new Set(E.PROFESSIONS.map((p: any) => p.sector));
  assert.deepEqual([...sectors].sort(), ['biz', 'edu', 'eng', 'it', 'med']);
  for (const p of E.PROFESSIONS) {
    assert.ok(p.uz.s2018 > 0 && p.uz.s2026 > 0 && p.uz.s2035 > 0);
    assert.ok(p.global.s2018 > 0 && p.global.s2026 > 0 && p.global.s2035 > 0);
    assert.equal(p.schedule.length, 4, `Expected 4 schedule slots for ${p.id}`);
    assert.equal(p.rpg.length, 4, `Expected 4 RPG levels for ${p.id}`);
    assert.ok(p.roadmapSkills.length >= 5, `Expected >=5 roadmap skills for ${p.id}`);
  }
});

test('computeGrowthPct accurately distinguishes booming vs declining professions', () => {
  const ai = E.PROFESSIONS.find((p: any) => p.id === 'ai-ml');
  const cashier = E.PROFESSIONS.find((p: any) => p.id === 'cashier');
  assert.ok(E.computeGrowthPct(ai, 'uz') > 400);
  assert.ok(E.computeGrowthPct(ai, 'global') > 150);
  assert.ok(E.computeGrowthPct(cashier, 'uz') < 0);
  assert.ok(E.computeGrowthPct(cashier, 'global') < 0);
});

test('formatSalaryPair switches properly between UZ (so‘m + USD) and Global (USD)', () => {
  const uz = E.formatSalaryPair(1000, 'uz');
  assert.match(uz.primary, /mln so‘m/);
  assert.equal(uz.secondary, '$1,000/oy');

  const gl = E.formatSalaryPair(10000, 'global');
  assert.equal(gl.primary, '$10,000/oy');
  assert.equal(gl.secondary, '$120,000/yil');

  const totUz = E.formatTotalPair(250000, 'uz');
  assert.match(totUz.primary, /mlrd so‘m/);
  assert.equal(totUz.secondary, '$250,000');
});

test('scoreCareers ranks relevant professions in Top-3 with skill gap analysis', () => {
  const top3 = E.scoreCareers(['Dasturlash & AI'], ['Python', 'Matematika', 'Ingliz tili'], 5000, 'uz');
  assert.equal(top3.length, 3);
  assert.ok(top3[0].compatibility >= top3[1].compatibility);
  assert.ok(top3[1].compatibility >= top3[2].compatibility);
  assert.equal(top3[0].profession.sector, 'it');
  assert.ok(top3[0].matchedSkills.includes('Python'));
  assert.ok(top3[0].missingSkills.length > 0);
});

test('calculateROI computes payback months and positive 5-year net return', () => {
  const ai = E.PROFESSIONS.find((p: any) => p.id === 'ai-ml');
  const roi = E.calculateROI(ai, 'uz', 3000, 12);
  assert.ok(roi.juniorMonthly > 0);
  assert.ok(roi.paybackMonths > 0 && roi.paybackMonths < 5);
  assert.ok(roi.net5Year > roi.net3Year && roi.net3Year > roi.net1Year);
});

test('computeRpgSalary scales monotonically from Level 1 to Level 4', () => {
  const neuro = E.PROFESSIONS.find((p: any) => p.id === 'neurosurgeon');
  const s1 = E.computeRpgSalary(neuro, 'global', 1);
  const s2 = E.computeRpgSalary(neuro, 'global', 2);
  const s3 = E.computeRpgSalary(neuro, 'global', 3);
  const s4 = E.computeRpgSalary(neuro, 'global', 4);
  assert.ok(s1 < s2 && s2 < s3 && s3 < s4);
  assert.equal(s4, neuro.global.s2035);
});

test('computeMindset and computeReadinessPct return deterministic results', () => {
  const mindset = E.computeMindset(['Tahlilchi', 'Tahlilchi', 'Lider', 'Tahlilchi']);
  assert.equal(mindset.title, 'Tahlilchi');

  const r0 = E.computeReadinessPct({ a: false, b: false }, 1);
  const r100 = E.computeReadinessPct({ a: true, b: true }, 4);
  assert.ok(r0 > 0 && r0 < 20);
  assert.equal(r100, 100);
});

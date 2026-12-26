import { readFile, writeFile } from 'node:fs/promises';
import { fixtureCandidate } from '../apps/api/dist/seed.js';
import { verifyCandidate } from '../apps/verifier/dist/verify.js';

const base = new URL('../examples/fixtures/', import.meta.url);
const fixtures = JSON.parse(await readFile(new URL('catalog.json', base), 'utf8'));
for (const fixture of fixtures) {
  const { spec, candidate } = await fixtureCandidate(fixture);
  const report = await verifyCandidate({ ...fixture, files: candidate.files, candidateHash: candidate.hash,
    viewport: spec.viewport, actions: spec.testActions }, true);
  console.log(JSON.stringify({ fixture: fixture.key, passed: report.passed, checks: report.checks, errors: report.errors, candidateHash: report.candidateHash }));
  if (!report.passed) process.exitCode = 1;
  else if (!fixture.customCover) await writeFile(new URL(fixture.cover, base), Buffer.from(report.afterActionPngBase64, 'base64'));
}

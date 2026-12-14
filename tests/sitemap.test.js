import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

test('sitemap contains all 21 original indexable site pages with valid URLs, lastmod tags, and no FMHY mirrors', () => {
  const sitemapPath = 'sitemap.xml';
  assert.ok(fs.existsSync(sitemapPath), 'sitemap.xml must exist');

  const content = fs.readFileSync(sitemapPath, 'utf8');

  const locMatches = [...content.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.strictEqual(locMatches.length, 21, `Expected 21 original URLs in sitemap.xml, found ${locMatches.length}`);

  const lastmodMatches = [...content.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map(m => m[1]);
  assert.strictEqual(lastmodMatches.length, 21, `Expected 21 <lastmod> entries in sitemap.xml, found ${lastmodMatches.length}`);

  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  for (const date of lastmodMatches) {
    assert.match(date, dateRegex, `Invalid date format in sitemap: ${date}`);
  }

  const mirroredUrls = locMatches.filter(u => /\/resources\/[^/]+\.html$/.test(u));
  assert.deepStrictEqual(mirroredUrls, [], `FMHY mirror pages should not be in sitemap.xml: ${mirroredUrls.join(', ')}`);

  const required = [
    'https://dictuzz.me/',
    'https://dictuzz.me/resume/',
    'https://dictuzz.me/resume/id/',
    'https://dictuzz.me/resume/de/',
    'https://dictuzz.me/portfolio/',
    'https://dictuzz.me/portfolio/id/',
    'https://dictuzz.me/portfolio/de/',
    'https://dictuzz.me/portfolio/cases/automation-mandate/',
    'https://dictuzz.me/portfolio/cases/kpi-governance-record/',
    'https://dictuzz.me/portfolio/cases/large-scale-event-ops/',
    'https://dictuzz.me/portfolio/cases/vertical-rescue-ops/',
    'https://dictuzz.me/portfolio/id/cases/automation-mandate/',
    'https://dictuzz.me/portfolio/id/cases/kpi-governance-record/',
    'https://dictuzz.me/portfolio/id/cases/large-scale-event-ops/',
    'https://dictuzz.me/portfolio/id/cases/vertical-rescue-ops/',
    'https://dictuzz.me/portfolio/de/cases/automation-mandate/',
    'https://dictuzz.me/portfolio/de/cases/kpi-governance-record/',
    'https://dictuzz.me/portfolio/de/cases/large-scale-event-ops/',
    'https://dictuzz.me/portfolio/de/cases/vertical-rescue-ops/',
    'https://dictuzz.me/resources/',
    'https://dictuzz.me/terms/'
  ];

  for (const req of required) {
    assert.ok(locMatches.includes(req), `Missing required URL in sitemap: ${req}`);
  }
});

test('all 24 mirrored FMHY resource pages carry noindex,follow meta robots', () => {
  const resourcesDir = 'resources';
  const exclude = new Set(['index.html', 'search.html']);
  const mirrorFiles = fs.readdirSync(resourcesDir)
    .filter(f => f.endsWith('.html') && !exclude.has(f))
    .sort();

  assert.strictEqual(mirrorFiles.length, 24, `Expected 24 mirrored FMHY files, found ${mirrorFiles.length}`);

  const missingNoindex = [];
  for (const file of mirrorFiles) {
    const html = fs.readFileSync(path.join(resourcesDir, file), 'utf8');
    if (!/<meta\s+name="robots"\s+content="noindex,\s*follow"\s*\/?>/i.test(html)) {
      missingNoindex.push(file);
    }
  }

  assert.deepStrictEqual(missingNoindex, [], `Mirrored FMHY pages missing noindex,follow: ${missingNoindex.join(', ')}`);
});

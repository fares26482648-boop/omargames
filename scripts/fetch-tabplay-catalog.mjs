import fs from 'node:fs';
import path from 'node:path';

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

const CATEGORY_TARGETS = [
  { key: 'racing', pages: [1, 2, 3, 4], target: 22 },
  { key: 'action', pages: [1, 2, 3, 4], target: 20 },
  { key: 'adventure', pages: [1, 2, 3, 4], target: 18 },
  { key: 'arcade', pages: [1, 2, 3, 4], target: 20 },
  { key: 'puzzle', pages: [1, 2], target: 6 },
  { key: 'sports', pages: [1, 2], target: 5 },
  { key: 'shooting', pages: [1, 2], target: 5 },
  { key: 'casual', pages: [1, 2], target: 4 },
];

const TOTAL_TARGET = 100;

function decodeEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\\u0026/g, '&')
    .replace(/\\"/g, '"')
    .replace(/\\n/g, ' ')
    .replace(/^#+\s*/gm, '')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeCategory(rawGenre, fallbackKey) {
  const g = String(rawGenre || fallbackKey || '').toLowerCase();
  if (g.includes('rac') || g.includes('driv') || g.includes('car')) return 'racing';
  if (g.includes('shoot') || g.includes('fps') || g.includes('sniper')) return 'shooting';
  if (g.includes('sport') || g.includes('soccer') || g.includes('football') || g.includes('basketball') || g.includes('golf') || g.includes('pool')) return 'sports';
  if (g.includes('advent')) return 'adventure';
  if (g.includes('arcade') || g.includes('classic') || g.includes('retro')) return 'arcade';
  if (g.includes('puzzl') || g.includes('match') || g.includes('logic')) return 'puzzle';
  if (g.includes('casual') || g.includes('simul')) return 'casual';
  if (g.includes('action') || g.includes('fight')) return 'action';
  return fallbackKey || 'arcade';
}

function hasFrameBlock(csp, xfo) {
  if (xfo) {
    const lower = xfo.toLowerCase();
    if (lower.includes('deny') || lower.includes('sameorigin')) return true;
  }
  if (csp) {
    const match = csp.match(/frame-ancestors\s+([^;]+)/i);
    if (match) {
      const value = match[1].trim().toLowerCase();
      if (value === "'none'" || (value.includes("'self'") && !value.includes('*'))) {
        return true;
      }
    }
  }
  return false;
}

function extractDescriptionFromHtml(_html, ldDesc) {
  return decodeEntities(ldDesc || '').replace(/^[\s\-–—:#*]+/, '').trim();
}

async function fetchSlugsFromPage(url) {
  try {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(12000) });
    if (!res.ok) return [];
    const html = await res.text();
    const matches = html.match(/\/games\/([a-z0-9-]+)/g) || [];
    return [...new Set(matches.map((m) => m.replace('/games/', '')).filter((s) => s.length > 1))];
  } catch {
    return [];
  }
}

async function inspectAndVerifyGame(slug, fallbackCategory, popularSet) {
  const sourceUrl = `https://tabplay.io/games/${slug}`;
  let html;
  try {
    const res = await fetch(sourceUrl, { headers: HEADERS, signal: AbortSignal.timeout(12000) });
    if (!res.ok) return null;
    html = await res.text();
  } catch {
    return null;
  }

  // Only allow directly embeddable HTML5 games from GameMonetize referenced by TabPlay
  const frameMatches = html.match(/https:\/\/html5\.gamemonetize\.co[m]?\/[a-z0-9]+\/?/gi);
  if (!frameMatches || frameMatches.length === 0) return null;
  const rawEmbed = frameMatches[0].endsWith('/') ? frameMatches[0] : `${frameMatches[0]}/`;
  const idMatch = rawEmbed.match(/gamemonetize\.co[m]?\/([a-z0-9]+)\//i);
  if (!idMatch) return null;
  const gameId = idMatch[1];

  // Parse VideoGame JSON-LD
  let ld = null;
  const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)];
  for (const b of ldBlocks) {
    try {
      const parsed = JSON.parse(b[1]);
      if (parsed && parsed['@type'] === 'VideoGame') {
        ld = parsed;
        break;
      }
    } catch {
      // ignore invalid JSON-LD
    }
  }

  const ogTitle = html.match(/<meta[^>]*property="og:title"[^>]*content="([^"]*)"/i)?.[1];
  const ogDesc = html.match(/<meta[^>]*property="og:description"[^>]*content="([^"]*)"/i)?.[1];
  const ogImg = html.match(/<meta[^>]*property="og:image"[^>]*content="([^"]*)"/i)?.[1];

  const name = decodeEntities(ld?.name || ogTitle || '').replace(/\s*\|\s*TabPlay.*$/i, '').trim();
  if (!name) return null;

  // Ensure original cover image matches this exact game's GameMonetize asset
  const coverImage =
    ogImg && ogImg.startsWith(`https://img.gamemonetize.com/${gameId}/`)
      ? ogImg
      : `https://img.gamemonetize.com/${gameId}/512x384.jpg`;
  const thumbnailImage = `https://img.gamemonetize.com/${gameId}/512x512.jpg`;

  const description = extractDescriptionFromHtml(html, ld?.description || ogDesc || '');
  const rawGenre = decodeEntities(ld?.genre || fallbackCategory);
  const category = normalizeCategory(fallbackCategory, fallbackCategory);
  const genreLabel = rawGenre || fallbackCategory;

  // Verify embed URL actually responds 200 and permits framing
  try {
    const embedRes = await fetch(rawEmbed, {
      method: 'GET',
      headers: { ...HEADERS, Referer: 'https://tabplay.io/' },
      signal: AbortSignal.timeout(10000),
    });
    if (!embedRes.ok) return null;
    if (hasFrameBlock(embedRes.headers.get('content-security-policy'), embedRes.headers.get('x-frame-options'))) {
      return null;
    }
  } catch {
    return null;
  }

  // Verify original cover image responds 200 with image MIME type
  let verifiedThumb = coverImage;
  try {
    const imgRes = await fetch(coverImage, { method: 'HEAD', headers: HEADERS, signal: AbortSignal.timeout(8000) });
    if (!imgRes.ok || !(imgRes.headers.get('content-type') || '').startsWith('image/')) {
      return null;
    }
    const thumbRes = await fetch(thumbnailImage, { method: 'HEAD', headers: HEADERS, signal: AbortSignal.timeout(5000) });
    if (thumbRes.ok && (thumbRes.headers.get('content-type') || '').startsWith('image/')) {
      verifiedThumb = thumbnailImage;
    }
  } catch {
    return null;
  }

  // Extract tags/keywords if present in HTML breadcrumb/meta
  const tags = [...new Set([category, genreLabel.toLowerCase()].filter(Boolean))];

  return {
    id: slug,
    slug,
    name,
    description: description || `Play ${name} instantly in your browser on TabPlay.`,
    category,
    genre: genreLabel,
    tags,
    coverImage,
    thumbnailImage: verifiedThumb,
    embedUrl: rawEmbed,
    sourceUrl,
    embedAllowed: true,
    dataSource: 'tabplay.io',
    isPopular: popularSet.has(slug),
    lastVerifiedAt: new Date().toISOString(),
  };
}

async function runPool(items, worker, concurrency = 8) {
  const results = [];
  let index = 0;
  async function next() {
    while (index < items.length) {
      const i = index++;
      const res = await worker(items[i], i);
      if (res) results.push(res);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => next()));
  return results;
}

async function main() {
  console.log('Fetching TabPlay homepage popular slugs...');
  const homeSlugs = await fetchSlugsFromPage('https://tabplay.io/');
  const popularSet = new Set(homeSlugs);
  console.log(`Found ${homeSlugs.length} homepage slugs.`);

  const usedSlugs = new Set();
  const collected = [];

  for (const cfg of CATEGORY_TARGETS) {
    console.log(`\nCollecting category: ${cfg.key} (target: ${cfg.target})`);
    const candidateSlugs = [];
    for (const p of cfg.pages) {
      const url = p === 1 ? `https://tabplay.io/categories/${cfg.key}` : `https://tabplay.io/categories/${cfg.key}?page=${p}`;
      const slugs = await fetchSlugsFromPage(url);
      for (const s of slugs) {
        if (!usedSlugs.has(s) && !candidateSlugs.includes(s)) {
          candidateSlugs.push(s);
        }
      }
    }
    // Prioritize homepage popular slugs first
    candidateSlugs.sort((a, b) => Number(popularSet.has(b)) - Number(popularSet.has(a)));
    console.log(`  Found ${candidateSlugs.length} candidate slugs.`);

    const catGames = [];
    const batchSize = 10;
    for (let i = 0; i < candidateSlugs.length && catGames.length < cfg.target; i += batchSize) {
      const slice = candidateSlugs.slice(i, i + batchSize);
      const verified = await runPool(
        slice,
        async (slug) => inspectAndVerifyGame(slug, cfg.key, popularSet),
        6
      );
      for (const game of verified) {
        if (catGames.length >= cfg.target) break;
        if (usedSlugs.has(game.slug)) continue;
        usedSlugs.add(game.slug);
        catGames.push(game);
      }
      process.stdout.write(`  Verified ${catGames.length}/${cfg.target}\r`);
    }
    console.log(`  Done ${cfg.key}: ${catGames.length}/${cfg.target}`);
    collected.push(...catGames);
  }

  // Ensure exact count of 100 by topping up from extra racing/action/arcade pages if needed
  if (collected.length < TOTAL_TARGET) {
    console.log(`\nNeed ${TOTAL_TARGET - collected.length} more games to reach ${TOTAL_TARGET}...`);
    const extraCats = [
      { key: 'arcade', pages: [5, 6] },
      { key: 'racing', pages: [5, 6] },
      { key: 'action', pages: [5, 6] },
      { key: 'adventure', pages: [5, 6] },
    ];
    for (const extra of extraCats) {
      if (collected.length >= TOTAL_TARGET) break;
      const slugs = [];
      for (const p of extra.pages) {
        const s = await fetchSlugsFromPage(`https://tabplay.io/categories/${extra.key}?page=${p}`);
        for (const item of s) {
          if (!usedSlugs.has(item) && !slugs.includes(item)) slugs.push(item);
        }
      }
      const verified = await runPool(
        slugs.slice(0, 30),
        async (slug) => inspectAndVerifyGame(slug, extra.key, popularSet),
        6
      );
      for (const game of verified) {
        if (collected.length >= TOTAL_TARGET) break;
        if (!usedSlugs.has(game.slug)) {
          usedSlugs.add(game.slug);
          collected.push(game);
        }
      }
    }
  }

  const finalGames = collected.slice(0, TOTAL_TARGET);

  // Guarantee at least 14 popular games (homepage ones + top picks from main categories)
  const popularCount = finalGames.filter((g) => g.isPopular).length;
  if (popularCount < 14) {
    const needed = 14 - popularCount;
    let added = 0;
    for (const cat of ['racing', 'action', 'adventure', 'arcade', 'sports', 'shooting']) {
      for (const g of finalGames) {
        if (added >= needed) break;
        if (g.category === cat && !g.isPopular) {
          g.isPopular = true;
          added++;
        }
      }
    }
  }

  // Deduplicate by embedUrl just in case
  const seenEmbed = new Set();
  const deduped = [];
  for (const g of finalGames) {
    if (seenEmbed.has(g.embedUrl)) continue;
    seenEmbed.add(g.embedUrl);
    deduped.push(g);
  }

  const payload = {
    source: 'https://tabplay.io',
    updatedAt: new Date().toISOString(),
    totalGames: deduped.length,
    games: deduped,
  };

  const outPath = path.resolve(process.cwd(), 'data', 'games.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');

  const counts = {};
  for (const g of deduped) {
    counts[g.category] = (counts[g.category] || 0) + 1;
  }
  console.log(`\nSaved ${deduped.length} verified embeddable TabPlay games to ${outPath}`);
  console.log('Category breakdown:', counts);
  console.log('Popular games:', deduped.filter((g) => g.isPopular).length);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

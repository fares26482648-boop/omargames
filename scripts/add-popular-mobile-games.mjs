import fs from 'node:fs';
import path from 'node:path';

const GAMES_FILE = path.resolve(process.cwd(), 'data/games.json');
const TARGET_ADD = 100;

const FEED_URLS = [
  'https://gamemonetize.com/rssfeed.php?format=json&category=All&type=html5&popularity=mostplayed&company=All&amount=100',
  'https://gamemonetize.com/rssfeed.php?format=json&category=Action&type=html5&popularity=mostplayed&company=All&amount=40',
  'https://gamemonetize.com/rssfeed.php?format=json&category=Racing&type=html5&popularity=mostplayed&company=All&amount=40',
  'https://gamemonetize.com/rssfeed.php?format=json&category=Sports&type=html5&popularity=mostplayed&company=All&amount=40',
  'https://gamemonetize.com/rssfeed.php?format=json&category=Shooting&type=html5&popularity=mostplayed&company=All&amount=40',
  'https://gamemonetize.com/rssfeed.php?format=json&category=Adventure&type=html5&popularity=mostplayed&company=All&amount=40',
  'https://gamemonetize.com/rssfeed.php?format=json&category=Arcade&type=html5&popularity=mostplayed&company=All&amount=40',
  'https://gamemonetize.com/rssfeed.php?format=json&category=Puzzles&type=html5&popularity=mostplayed&company=All&amount=40',
  'https://gamemonetize.com/rssfeed.php?format=json&category=Soccer&type=html5&popularity=mostplayed&company=All&amount=30',
  'https://gamemonetize.com/rssfeed.php?format=json&category=3D&type=html5&popularity=mostplayed&company=All&amount=40',
  'https://gamemonetize.com/rssfeed.php?format=json&category=Hypercasual&type=html5&popularity=mostplayed&company=All&amount=40',
  'https://gamemonetize.com/rssfeed.php?format=json&category=Multiplayer&type=html5&popularity=mostplayed&company=All&amount=30',
];

const FAMOUS_KEYWORDS = [
  'subway', 'surfer', 'temple', 'pou', 'talking tom', 'hill climb', 'fruit', 'candy',
  'angry bird', 'clash', 'stickman', 'parkour', '8 ball', 'pool', 'billiard', 'chess',
  'ludo', 'uno', 'basketball', 'football', 'soccer', 'penalty', 'sniper', 'zombie',
  'geometry', 'flappy', 'among', 'impostor', 'minecraft', 'craft', 'block', 'helix',
  'stack', 'knife hit', 'cut the rope', '2048', 'tetris', 'pacman', 'pac-man', 'solitaire',
  'bowling', 'drift', 'moto', 'stunt', 'bus', 'truck', 'traffic', 'rider', 'runner',
  'escape', 'happy glass', 'love balls', 'hero rescue', 'draw', 'merge', 'bubble',
  'match 3', 'tile', 'mahjong', 'sudoku', 'word', 'cooking', 'burger', 'pizza',
  'zombie', 'battle royale', 'pubg', 'squid', 'huggy', 'poppy', 'roblox', 'obby',
  'sonic', 'mario', 'car', 'race', 'racing', 'golf', 'tennis', 'boxing', 'fight',
  'ninja', 'shadow', 'archer', 'bow', 'tank', 'war', 'army', 'police', 'drift',
  'parking', 'simulator', 'tycoon', 'farm', 'idle', 'tower defense', 'snake', 'worm',
  'slither', 'io', 'ball', 'jump', 'dash', 'smash', 'crush', 'blast', 'pop',
];

function decodeText(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugify(title) {
  return decodeText(title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function mapCategory(raw) {
  const c = String(raw || '').toLowerCase();
  if (c.includes('racing') || c.includes('driving') || c.includes('car')) return 'racing';
  if (c.includes('shoot') || c.includes('gun') || c.includes('sniper')) return 'shooting';
  if (c.includes('sport') || c.includes('soccer') || c.includes('football') || c.includes('basket')) return 'sports';
  if (c.includes('puzzle') || c.includes('board') || c.includes('card')) return 'puzzle';
  if (c.includes('adventure')) return 'adventure';
  if (c.includes('action') || c.includes('fight') || c.includes('3d')) return 'action';
  if (c.includes('hypercasual') || c.includes('casual') || c.includes('clicker') || c.includes('girl') || c.includes('cooking')) return 'casual';
  return 'arcade';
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

function famousScore(item) {
  const text = `${item.title || ''} ${item.tags || ''} ${item.description || ''}`.toLowerCase();
  let score = 0;
  for (const kw of FAMOUS_KEYWORDS) {
    if (String(item.title || '').toLowerCase().includes(kw)) score += 6;
    else if (text.includes(kw)) score += 2;
  }
  // Prefer mobile-friendly keywords
  if (/touch|tap|swipe|mobile|phone|android/i.test(`${item.instructions || ''} ${item.description || ''}`)) {
    score += 4;
  }
  // Slight boost to known top-level mobile categories
  const c = String(item.category || '').toLowerCase();
  if (['action', 'racing', 'sports', 'shooting', 'puzzles', 'hypercasual', 'arcade', 'soccer'].includes(c)) {
    score += 1;
  }
  return score;
}

async function verifyCandidate(item) {
  const title = decodeText(item.title);
  if (!title || title.length < 2) return null;
  // Skip adult / gambling / low-quality spam keywords
  if (/\b(sex|porn|nude|bikini|kiss|pregnant|baby birth|surgery|doctor|makeup|nail salon|wedding dress|dress up|barbie)\b/i.test(title)) {
    return null;
  }

  const rawUrl = String(item.url || '').trim();
  const idMatch = rawUrl.match(/^https:\/\/html5\.gamemonetize\.co\/([a-z0-9]+)\/?$/i);
  if (!idMatch) return null;
  const gameHash = idMatch[1];
  const embedUrl = `https://html5.gamemonetize.co/${gameHash}/`;
  const coverImage = `https://img.gamemonetize.com/${gameHash}/512x384.jpg`;
  const thumb512 = `https://img.gamemonetize.com/${gameHash}/512x512.jpg`;

  try {
    const [embedRes, imgRes, thumbRes] = await Promise.all([
      fetch(embedUrl, {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
          Referer: 'https://gamemonetize.com/',
        },
        signal: AbortSignal.timeout(7000),
      }),
      fetch(coverImage, { method: 'HEAD', signal: AbortSignal.timeout(5000) }),
      fetch(thumb512, { method: 'HEAD', signal: AbortSignal.timeout(5000) }),
    ]);

    if (!embedRes.ok) return null;
    if (hasFrameBlock(embedRes.headers.get('content-security-policy'), embedRes.headers.get('x-frame-options'))) {
      return null;
    }
    if (!imgRes.ok || !(imgRes.headers.get('content-type') || '').startsWith('image/')) {
      return null;
    }
    const verifiedThumb =
      thumbRes.ok && (thumbRes.headers.get('content-type') || '').startsWith('image/')
        ? thumb512
        : coverImage;

    const slugBase = slugify(title);
    if (!slugBase) return null;
    const category = mapCategory(item.category);
    const genre = decodeText(item.category || category) || category;
    const rawTags = String(item.tags || '')
      .split(',')
      .map((t) => decodeText(t).toLowerCase())
      .filter((t) => t && t.length <= 24)
      .slice(0, 6);
    const tags = [...new Set([category, genre.toLowerCase(), 'popular', 'mobile', ...rawTags])];
    const desc = decodeText(item.description).slice(0, 320);
    const isRealistic =
      category === 'racing' ||
      category === 'shooting' ||
      category === 'sports' ||
      /3d|simulator|realistic|sniper|soccer|football|drift|truck|bus/i.test(`${title} ${desc} ${genre}`);

    const gmSlug = slugify(title);
    return {
      id: `${slugBase}-${gameHash.slice(0, 5)}`,
      slug: `${slugBase}-${gameHash.slice(0, 5)}`,
      name: title,
      description: desc || `Play ${title} directly inside Omar Game Emulator.`,
      category,
      genre,
      tags,
      coverImage,
      thumbnailImage: verifiedThumb,
      embedUrl,
      sourceUrl: `https://gamemonetize.com/${gmSlug}-game`,
      embedAllowed: true,
      dataSource: 'Omar Game Emulator',
      isPopular: true,
      ...(isRealistic ? { isRealistic: true } : {}),
      edition: 'Mobile Ready',
      lastVerifiedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

async function main() {
  const catalog = JSON.parse(fs.readFileSync(GAMES_FILE, 'utf8'));
  const existingEmbeds = new Set(catalog.games.map((g) => g.embedUrl.toLowerCase()));
  const existingNames = new Set(catalog.games.map((g) => g.name.toLowerCase().trim()));
  const existingSlugs = new Set(catalog.games.map((g) => g.slug.toLowerCase()));

  console.log(`Loaded existing catalog: ${catalog.games.length} games`);

  const poolMap = new Map();
  const responses = await Promise.allSettled(
    FEED_URLS.map(async (url) => {
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) });
      if (!res.ok) return [];
      const json = await res.json();
      return Array.isArray(json) ? json : [];
    })
  );

  for (const r of responses) {
    if (r.status !== 'fulfilled') continue;
    for (const item of r.value) {
      const key = String(item.url || '').toLowerCase().trim();
      const titleKey = decodeText(item.title).toLowerCase();
      if (!key || !titleKey) continue;
      if (existingEmbeds.has(key) || existingNames.has(titleKey)) continue;
      if (!poolMap.has(key)) {
        poolMap.set(key, item);
      }
    }
  }

  // Sort by Google Play fame & mobile-friendliness score, while keeping feed order diversity
  const candidates = [...poolMap.values()].sort((a, b) => famousScore(b) - famousScore(a));
  console.log(`Unique new candidates collected: ${candidates.length}`);

  const added = [];
  const usedNames = new Set(existingNames);
  const usedSlugs = new Set(existingSlugs);
  const BATCH_SIZE = 16;

  for (let i = 0; i < candidates.length && added.length < TARGET_ADD; i += BATCH_SIZE) {
    const batch = candidates.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(batch.map((c) => verifyCandidate(c)));
    for (const game of results) {
      if (!game || added.length >= TARGET_ADD) continue;
      const lowerName = game.name.toLowerCase().trim();
      if (usedNames.has(lowerName) || usedSlugs.has(game.slug)) continue;
      if (existingEmbeds.has(game.embedUrl.toLowerCase())) continue;
      usedNames.add(lowerName);
      usedSlugs.add(game.slug);
      existingEmbeds.add(game.embedUrl.toLowerCase());
      added.push(game);
    }
    console.log(`Verified so far: ${added.length}/${TARGET_ADD}`);
  }

  if (added.length === 0) {
    console.error('No games could be verified!');
    process.exit(1);
  }

  catalog.games = [...catalog.games, ...added];
  catalog.totalGames = catalog.games.length;
  catalog.updatedAt = new Date().toISOString();

  const tempPath = `${GAMES_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(catalog, null, 2), 'utf8');
  fs.renameSync(tempPath, GAMES_FILE);

  const byCat = added.reduce((acc, g) => {
    acc[g.category] = (acc[g.category] || 0) + 1;
    return acc;
  }, {});
  console.log(`DONE! Added ${added.length} games. New total: ${catalog.totalGames}`);
  console.log('Added by category:', byCat);
  console.log('Sample added:', added.slice(0, 20).map((g) => g.name));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

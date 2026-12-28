import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const DATA_DIR = path.resolve(__dirname, 'data');
const GAMES_FILE = path.resolve(DATA_DIR, 'games.json');

const ALLOWED_FETCH_HOSTS = new Set([
  'tabplay.io',
  'html5.gamemonetize.co',
  'html5.gamemonetize.com',
  'img.gamemonetize.com',
]);

const SYNC_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

const SYNC_CATEGORIES = ['racing', 'action', 'adventure', 'arcade', 'puzzle', 'sports', 'shooting', 'casual'];
const SYNC_COOLDOWN_MS = 60_000;
let lastSyncAttempt = 0;

interface GameRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  genre: string;
  tags: string[];
  coverImage: string;
  thumbnailImage: string;
  embedUrl: string;
  sourceUrl: string;
  embedAllowed: boolean;
  dataSource: string;
  isPopular: boolean;
  lastVerifiedAt: string;
}

interface CatalogPayload {
  source: string;
  updatedAt: string;
  totalGames: number;
  games: GameRecord[];
}

function assertAllowedUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' || !ALLOWED_FETCH_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error('Blocked non-allowlisted URL host');
  }
  return parsed;
}

function decodeEntities(str: string): string {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/^#+\s*/gm, '')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasFrameBlock(csp: string | null, xfo: string | null): boolean {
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

function normalizeCategory(fallbackKey: string): string {
  const g = fallbackKey.toLowerCase();
  if (SYNC_CATEGORIES.includes(g)) return g;
  return 'arcade';
}

function ensureSafeGamesPath(): string {
  const resolved = path.resolve(GAMES_FILE);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid data file path');
  }
  return resolved;
}

const ALLOWED_EMBED_HOSTS = new Set([
  'html5.gamemonetize.co',
  'html5.gamemonetize.com',
  'fiveplay.lol',
  'vc.fiveplay.lol',
  'gta3.fiveplay.lol',
  'raw.githack.com',
  'm1stermo.github.io',
  'joncodeofficial.github.io',
  'pes11.optijuegos.net',
  'pes6.optijuegos.net',
  'pes13.optijuegos.net',
  'tkdr-recomp.pages.dev',
  'openhaloce.com',
  'mcraft.fun',
  'phoboslab.org',
  'nzp.gay',
  'd07riv.github.io',
  'heyitsheart.github.io',
  'xproger.github.io',
  'jcw87.github.io',
  'crashbash.app',
  'battlestadium.gamingretro.online',
  'def-jam.gamingretro.online',
  'downhilldomination.gamingretro.online',
  'fifa13.gamingretro.online',
  'f12006.gamingretro.online',
  'granturismo4.gamingretro.online',
  'residentevil4.gamingretro.online',
  'tekken4.gamingretro.online',
  'wwepain.gamingretro.online',
  'smackdownvsraw.gamingretro.online',
  'mortalkombatsm.gamingretro.online',
  'fifa10.gamingretro.online',
  'fifa14.gamingretro.online',
  'midnighhtclub3.gamingretro.online',
  'wwe2011.gamingretro.online',
  'budokai2onlline.cc',
  'bt4.lauta.site',
  'soulcalibur2online.cc',
  'outbreakweb.com',
  'bigpicture.playtab.fun',
  'godhand.gamingretro.online',
  'playtab.st',
  'sto1.playtab.st',
]);

const ALLOWED_COVER_HOSTS = new Set([
  'img.gamemonetize.com',
  'ported2browser.com',
  'raw.githubusercontent.com',
  'tabplaygames.com',
]);

const ALLOWED_SOURCE_HOSTS = new Set([
  'tabplay.io',
  'tabplaygames.com',
  'gamemonetize.com',
  'github.com',
  'pes13.optijuegos.net',
  'phoboslab.org',
  'nzp.gay',
  'd07riv.github.io',
  'heyitsheart.github.io',
  'xproger.github.io',
  'jcw87.github.io',
  'playtab.st',
]);

function readCatalog(): CatalogPayload {
  const filePath = ensureSafeGamesPath();
  if (!fs.existsSync(filePath)) {
    return { source: 'https://tabplay.io', updatedAt: new Date().toISOString(), totalGames: 0, games: [] };
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw) as CatalogPayload;
  const safeGames = Array.isArray(parsed.games)
    ? parsed.games.filter((g) => {
        if (!g || g.embedAllowed !== true) return false;
        try {
          const e = new URL(g.embedUrl);
          const s = new URL(g.sourceUrl);
          const isLocalCover =
            typeof g.coverImage === 'string' &&
            (g.coverImage.startsWith('/src/assets/images/') || g.coverImage.startsWith('/covers/')) &&
            !g.coverImage.includes('..');
          const hasValidCover = isLocalCover
            ? true
            : (() => {
                const c = new URL(g.coverImage);
                return c.protocol === 'https:' && ALLOWED_COVER_HOSTS.has(c.hostname.toLowerCase());
              })();
          return (
            e.protocol === 'https:' &&
            ALLOWED_EMBED_HOSTS.has(e.hostname.toLowerCase()) &&
            s.protocol === 'https:' &&
            ALLOWED_SOURCE_HOSTS.has(s.hostname.toLowerCase()) &&
            hasValidCover
          );
        } catch {
          return false;
        }
      })
    : [];
  return {
    source: 'https://tabplay.io',
    updatedAt: parsed.updatedAt || new Date().toISOString(),
    totalGames: safeGames.length,
    games: safeGames,
  };
}

function writeCatalog(payload: CatalogPayload): void {
  const filePath = ensureSafeGamesPath();
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = `${filePath}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tempPath, filePath);
}

async function safeFetch(url: string, init?: RequestInit): Promise<Response> {
  assertAllowedUrl(url);
  return fetch(url, {
    ...init,
    signal: AbortSignal.timeout(10_000),
  });
}

async function inspectGameSlug(slug: string, category: string, popularSet: Set<string>): Promise<GameRecord | null> {
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  const sourceUrl = `https://tabplay.io/games/${slug}`;
  let html = '';
  try {
    const res = await safeFetch(sourceUrl, { headers: SYNC_HEADERS });
    if (!res.ok) return null;
    html = await res.text();
  } catch {
    return null;
  }

  const frameMatches = html.match(/https:\/\/html5\.gamemonetize\.co[m]?\/[a-z0-9]+\/?/gi);
  if (!frameMatches || frameMatches.length === 0) return null;
  const embedUrl = frameMatches[0].endsWith('/') ? frameMatches[0] : `${frameMatches[0]}/`;
  const idMatch = embedUrl.match(/gamemonetize\.co[m]?\/([a-z0-9]+)\//i);
  if (!idMatch) return null;
  const gameId = idMatch[1];

  let ld: { '@type'?: string; name?: string; description?: string; genre?: string } | null = null;
  const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)];
  for (const b of ldBlocks) {
    try {
      const parsed = JSON.parse(b[1]);
      if (parsed && parsed['@type'] === 'VideoGame') {
        ld = parsed;
        break;
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }

  const ogTitle = html.match(/<meta[^>]*property="og:title"[^>]*content="([^"]*)"/i)?.[1];
  const ogDesc = html.match(/<meta[^>]*property="og:description"[^>]*content="([^"]*)"/i)?.[1];
  const ogImg = html.match(/<meta[^>]*property="og:image"[^>]*content="([^"]*)"/i)?.[1];

  const name = decodeEntities(ld?.name || ogTitle || '').replace(/\s*\|\s*TabPlay.*$/i, '').trim();
  if (!name) return null;

  const coverImage =
    ogImg && ogImg.startsWith(`https://img.gamemonetize.com/${gameId}/`)
      ? ogImg
      : `https://img.gamemonetize.com/${gameId}/512x384.jpg`;
  const thumbnailImage = `https://img.gamemonetize.com/${gameId}/512x512.jpg`;
  const description = decodeEntities(ld?.description || ogDesc || '').replace(/^[\s\-–—:#*]+/, '').trim();
  const genre = decodeEntities(ld?.genre || category) || category;

  // Verify embed permission respects frame-ancestors / X-Frame-Options
  try {
    const embedRes = await safeFetch(embedUrl, {
      method: 'GET',
      headers: { ...SYNC_HEADERS, Referer: 'https://tabplay.io/' },
    });
    if (!embedRes.ok) return null;
    if (hasFrameBlock(embedRes.headers.get('content-security-policy'), embedRes.headers.get('x-frame-options'))) {
      return null;
    }
  } catch {
    return null;
  }

  // Verify original cover image exists
  let verifiedThumb = coverImage;
  try {
    const imgRes = await safeFetch(coverImage, { method: 'HEAD', headers: SYNC_HEADERS });
    if (!imgRes.ok || !(imgRes.headers.get('content-type') || '').startsWith('image/')) {
      return null;
    }
    const thumbRes = await safeFetch(thumbnailImage, { method: 'HEAD', headers: SYNC_HEADERS });
    if (thumbRes.ok && (thumbRes.headers.get('content-type') || '').startsWith('image/')) {
      verifiedThumb = thumbnailImage;
    }
  } catch {
    return null;
  }

  const normalizedCat = normalizeCategory(category);
  return {
    id: slug,
    slug,
    name,
    description: description || `Play ${name} directly inside Omar Game Emulator.`,
    category: normalizedCat,
    genre,
    tags: [...new Set([normalizedCat, genre.toLowerCase()].filter(Boolean))],
    coverImage,
    thumbnailImage: verifiedThumb,
    embedUrl,
    sourceUrl,
    embedAllowed: true,
    dataSource: 'Omar Game Emulator',
    isPopular: popularSet.has(slug),
    lastVerifiedAt: new Date().toISOString(),
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Basic security headers for API & SPA
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/games', (req, res) => {
    try {
      const catalog = readCatalog();
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const category = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';

      let games = catalog.games;
      if (category && category !== 'all') {
        if (category === 'popular') {
          games = games.filter((g) => g.isPopular);
        } else if (category === 'gta') {
          games = games.filter(
            (g) =>
              (g as GameRecord & { isGta?: boolean }).isGta ||
              /gta|gto|grand theft auto|crime theft/i.test(g.name)
          );
        } else if (category === 'realistic') {
          games = games.filter((g) => (g as GameRecord & { isRealistic?: boolean }).isRealistic);
        } else if (category === 'playstation') {
          games = games.filter((g) => (g as GameRecord & { isPlayStation?: boolean }).isPlayStation);
        } else if (category === 'direct') {
          games = games.filter((g) => !(g as GameRecord & { externalOnly?: boolean }).externalOnly);
        } else {
          games = games.filter((g) => g.category === category);
        }
      }
      if (q) {
        games = games.filter(
          (g) =>
            g.name.toLowerCase().includes(q) ||
            g.description.toLowerCase().includes(q) ||
            g.genre.toLowerCase().includes(q) ||
            g.category.toLowerCase().includes(q) ||
            g.tags.some((t) => t.toLowerCase().includes(q))
        );
      }

      res.json({
        source: 'Omar Game Emulator',
        updatedAt: catalog.updatedAt,
        totalGames: games.length,
        games,
      });
    } catch {
      res.status(500).json({ error: 'Failed to load games library' });
    }
  });

  app.get('/api/games/:slug', (req, res) => {
    try {
      const slug = String(req.params.slug || '').trim().toLowerCase();
      if (!/^[a-z0-9-]+$/.test(slug)) {
        return res.status(400).json({ error: 'Invalid game slug' });
      }
      const catalog = readCatalog();
      const game = catalog.games.find((g) => g.slug === slug);
      if (!game) {
        return res.status(404).json({ error: 'Game not found' });
      }
      return res.json(game);
    } catch {
      return res.status(500).json({ error: 'Failed to load game details' });
    }
  });

  // Respectful library sync checking TabPlay.io for new embeddable games
  app.post('/api/sync-library', async (_req, res) => {
    const now = Date.now();
    if (now - lastSyncAttempt < SYNC_COOLDOWN_MS) {
      const catalog = readCatalog();
      const waitSec = Math.ceil((SYNC_COOLDOWN_MS - (now - lastSyncAttempt)) / 1000);
      return res.status(429).json({
        ok: false,
        message: `تم التحقق مؤخرًا. يرجى الانتظار ${waitSec} ثانية قبل التحديث التالي.`,
        addedCount: 0,
        checkedCount: 0,
        updatedAt: catalog.updatedAt,
        totalGames: catalog.totalGames,
      });
    }
    lastSyncAttempt = now;

    try {
      const catalog = readCatalog();
      const existingSlugs = new Set(catalog.games.map((g) => g.slug));
      const existingEmbeds = new Set(catalog.games.map((g) => g.embedUrl));

      const homeRes = await safeFetch('https://tabplay.io/', { headers: SYNC_HEADERS });
      const homeHtml = homeRes.ok ? await homeRes.text() : '';
      const popularSet = new Set(
        (homeHtml.match(/\/games\/([a-z0-9-]+)/g) || []).map((m) => m.replace('/games/', ''))
      );

      // Check newest games listed on the first page of core categories (max 12 new checks per sync)
      const candidates: Array<{ slug: string; category: string }> = [];
      for (const cat of ['racing', 'action', 'adventure', 'arcade']) {
        try {
          const catRes = await safeFetch(`https://tabplay.io/categories/${cat}`, { headers: SYNC_HEADERS });
          if (!catRes.ok) continue;
          const html = await catRes.text();
          const slugs = [...new Set((html.match(/\/games\/([a-z0-9-]+)/g) || []).map((m) => m.replace('/games/', '')))];
          for (const slug of slugs) {
            if (!existingSlugs.has(slug) && candidates.length < 12) {
              if (!candidates.some((c) => c.slug === slug)) {
                candidates.push({ slug, category: cat });
              }
            }
          }
        } catch {
          // continue checking other categories
        }
      }

      const added: GameRecord[] = [];
      for (const cand of candidates) {
        const game = await inspectGameSlug(cand.slug, cand.category, popularSet);
        if (game && !existingEmbeds.has(game.embedUrl)) {
          existingSlugs.add(game.slug);
          existingEmbeds.add(game.embedUrl);
          added.push(game);
        }
      }

      const updatedCatalog: CatalogPayload = {
        source: 'https://tabplay.io',
        updatedAt: new Date().toISOString(),
        totalGames: catalog.games.length + added.length,
        games: [...added, ...catalog.games],
      };

      writeCatalog(updatedCatalog);

      return res.json({
        ok: true,
        message:
          added.length > 0
            ? `تمت إضافة ${added.length} ألعاب جديدة متوافقة مع التشغيل الداخلي.`
            : 'المكتبة محدثة بالفعل بجميع الألعاب المتاحة المتوافقة حاليًا.',
        addedCount: added.length,
        checkedCount: candidates.length,
        updatedAt: updatedCatalog.updatedAt,
        totalGames: updatedCatalog.totalGames,
        games: updatedCatalog.games,
      });
    } catch {
      const catalog = readCatalog();
      return res.status(502).json({
        ok: false,
        message: 'تعذر تحديث المكتبة حاليًا. تم الاحتفاظ بالمكتبة المحلية الحالية.',
        addedCount: 0,
        checkedCount: 0,
        updatedAt: catalog.updatedAt,
        totalGames: catalog.totalGames,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Omar Game Emulator running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});

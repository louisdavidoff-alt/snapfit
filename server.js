/* server.js — SnapFit : sert l'app + API (comptes, synchro, IA) */
const path = require('path');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool, init } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
const AI_KEY = process.env.ANTHROPIC_API_KEY || '';
const AI_MODEL = process.env.AI_MODEL || 'claude-haiku-4-5-20251001';

app.use(express.json({ limit: '2mb' }));

/* ---------- Fichiers statiques (le frontend PWA) ---------- */
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(__dirname)); // supporte aussi une structure à plat

/* ---------- Helpers ---------- */
function signToken(user) {
  return jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '90d' });
}
function auth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'no_token' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'bad_token' });
  }
}
const validEmail = (e) => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

/* ---------- Auth ---------- */
app.post('/api/register', async (req, res) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';
    if (!validEmail(email)) return res.status(400).json({ error: 'invalid_email' });
    if (password.length < 6) return res.status(400).json({ error: 'weak_password' });
    const hash = await bcrypt.hash(password, 10);
    let user;
    try {
      const r = await pool.query(
        'INSERT INTO users(email, password) VALUES($1,$2) RETURNING id, email',
        [email, hash]
      );
      user = r.rows[0];
    } catch (e) {
      if (e.code === '23505') return res.status(409).json({ error: 'email_taken' });
      throw e;
    }
    await pool.query('INSERT INTO wardrobes(user_id, items) VALUES($1, $2)', [user.id, '[]']);
    res.json({ token: signToken(user), email: user.email });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server_error' });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';
    const r = await pool.query('SELECT * FROM users WHERE email=$1', [email]);
    const user = r.rows[0];
    if (!user) return res.status(401).json({ error: 'bad_credentials' });
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(401).json({ error: 'bad_credentials' });
    res.json({ token: signToken(user), email: user.email });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server_error' });
  }
});

/* ---------- Synchro garde-robe ---------- */
app.get('/api/wardrobe', auth, async (req, res) => {
  try {
    const r = await pool.query('SELECT items, updated_at FROM wardrobes WHERE user_id=$1', [req.user.id]);
    const row = r.rows[0] || { items: [], updated_at: null };
    res.json({ items: row.items || [], updatedAt: row.updated_at });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server_error' });
  }
});

app.put('/api/wardrobe', auth, async (req, res) => {
  try {
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    await pool.query(
      `INSERT INTO wardrobes(user_id, items, updated_at) VALUES($1, $2, now())
       ON CONFLICT (user_id) DO UPDATE SET items = EXCLUDED.items, updated_at = now()`,
      [req.user.id, JSON.stringify(items)]
    );
    res.json({ ok: true, count: items.length });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server_error' });
  }
});

/* ---------- Suggestions IA ---------- */
app.post('/api/suggest', async (req, res) => {
  const items = Array.isArray(req.body.items) ? req.body.items : [];
  const occasion = req.body.occasion || '';
  const season = req.body.season || 'all';
  const lang = req.body.lang || 'fr';

  if (!AI_KEY) return res.json({ source: 'unavailable' });
  if (items.length < 2) return res.json({ source: 'error', message: 'not_enough_items' });

  const wardrobeText = items
    .map((it) => `- id:${it.id} | type:${it.type} | couleur:${it.color} | saison:${it.season} | occasion:${it.occasion}${it.brand ? ' | marque:' + it.brand : ''}${it.note ? ' | note:' + it.note : ''}`)
    .join('\n');

  const langName = { fr: 'français', en: 'English', es: 'español' }[lang] || 'français';

  const prompt = `Tu es un styliste professionnel. Voici la garde-robe d'un utilisateur (chaque pièce a un id) :
${wardrobeText}

Occasion visée : ${occasion || 'indifférente'}
Saison : ${season}

Compose 3 à 5 tenues cohérentes en utilisant UNIQUEMENT les pièces ci-dessus (référence-les par leur id).
Chaque tenue doit être portable (au minimum un haut + un bas, ou une robe) et harmonieuse.
Réponds STRICTEMENT en JSON valide, sans texte autour, au format :
{"outfits":[{"name":"nom court de la tenue","pieceIds":["id1","id2"],"why":"1 phrase expliquant le choix"}]}
Rédige "name" et "why" en ${langName}.`;

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': AI_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: AI_MODEL,
        max_tokens: 1024,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!r.ok) {
      const t = await r.text();
      console.error('[ai] http', r.status, t.slice(0, 300));
      return res.json({ source: 'error', message: 'ai_http_' + r.status });
    }
    const data = await r.json();
    let text = (data.content && data.content[0] && data.content[0].text) || '';
    // Extraire le bloc JSON
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) return res.json({ source: 'error', message: 'ai_parse' });
    const parsed = JSON.parse(m[0]);
    const outfits = Array.isArray(parsed.outfits) ? parsed.outfits : [];
    res.json({ source: 'ai', outfits });
  } catch (e) {
    console.error('[ai]', e);
    res.json({ source: 'error', message: 'ai_exception' });
  }
});

/* ---------- Santé ---------- */
app.get('/api/health', (req, res) => res.json({ ok: true, ai: !!AI_KEY }));

/* ---------- Fallback SPA : sert index.html (public/ ou racine) ---------- */
const fs = require('fs');
const INDEX = fs.existsSync(path.join(__dirname, 'public', 'index.html'))
  ? path.join(__dirname, 'public', 'index.html')
  : path.join(__dirname, 'index.html');
app.get('*', (req, res) => res.sendFile(INDEX));

/* ---------- Démarrage ---------- */
init()
  .then(() => app.listen(PORT, () => console.log('[snapfit] en ligne sur le port ' + PORT)))
  .catch((e) => {
    console.error('[db] échec init', e);
    // On démarre quand même pour servir le frontend (mode sans synchro)
    app.listen(PORT, () => console.log('[snapfit] en ligne (SANS base de données) sur le port ' + PORT));
  });

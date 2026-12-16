import express from 'express';
import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MASTER_PINS = new Set(['123456', '303010']);
const PIN_TOKEN_SECRET = process.env.SESSION_SECRET || 'efootball-hub-qidamz-303010';
const PORT = Number(process.env.PORT) || 3000;
const IS_VERCEL = Boolean(process.env.VERCEL);

function isMasterPin(pin) {
  return MASTER_PINS.has(String(pin || '').trim());
}

function signEventPinToken(eventId, eventPin) {
  return crypto.createHmac('sha256', PIN_TOKEN_SECRET).update(`${eventId}:${eventPin}`).digest('hex');
}

function resolveDataDir() {
  if (IS_VERCEL) {
    return path.join(os.tmpdir(), 'efootball-hub-data');
  }
  return path.join(__dirname, '.data');
}

const DATA_DIR = resolveDataDir();
const SPONSOR_UPLOADS_DIR = path.join(DATA_DIR, 'sponsors');
const STORE_PATH = path.join(DATA_DIR, 'hub-store.json');

try {
  fs.mkdirSync(SPONSOR_UPLOADS_DIR, { recursive: true });
} catch (err) {
  console.warn('[Hub Store] Could not create data dir:', err.message);
}

function loadStore() {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8'));
      return {
        sponsors: Array.isArray(parsed.sponsors) ? parsed.sponsors : [],
        clientEvents: Array.isArray(parsed.clientEvents) ? parsed.clientEvents : [],
        vouchers: Array.isArray(parsed.vouchers) ? parsed.vouchers : [],
        deletedEventIds: Array.isArray(parsed.deletedEventIds) ? parsed.deletedEventIds : [],
        liveOverrides: parsed.liveOverrides && typeof parsed.liveOverrides === 'object' ? parsed.liveOverrides : {}
      };
    }
  } catch (err) {
    console.warn('[Hub Store] Failed reading store, initializing fresh:', err.message);
  }
  return {
    sponsors: [],
    clientEvents: [],
    vouchers: [],
    deletedEventIds: [],
    liveOverrides: {}
  };
}

let store = loadStore();

function saveStore() {
  try {
    fs.mkdirSync(SPONSOR_UPLOADS_DIR, { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[Hub Store] Failed writing store:', err.message);
  }
}

const ASIA_CLUB_KEYWORDS = [
  'persija', 'persib', 'persebaya', 'arema', 'bali', 'psm', 'borneo',
  'al_hilal', 'al_nassr', 'al_ittihad', 'al_ahli', 'vissel', 'urawa',
  'yokohama', 'ulsan', 'jeonbuk', 'johor', 'buriram', 'kawasaki'
];

const EUROPE_CLUB_KEYWORDS = [
  'acmilan', 'arsenal', 'atletico', 'barcelona', 'bayer', 'city', 'como',
  'emyu', 'inter', 'juventus', 'liverpool', 'napoli', 'psg', 'real_madrid',
  'roma', 'chelsea', 'tottenham', 'newcastle', 'aston_villa', 'borussia',
  'rb_leipzig', 'benfica', 'porto', 'sporting', 'ajax', 'psv', 'monaco',
  'marseille', 'sevilla'
];

const CLUB_DISPLAY_NAMES = {
  'Persija.png': 'Persija Jakarta (Liga 1)',
  'persib.jpg': 'Persib Bandung (Liga 1)',
  'persebaya.svg': 'Persebaya Surabaya (Liga 1)',
  'arema_fc.svg': 'Arema FC (Liga 1)',
  'bali_united.svg': 'Bali United (Liga 1)',
  'psm_makassar.svg': 'PSM Makassar (Liga 1)',
  'al_hilal.svg': 'Al-Hilal SFC (Saudi / AFC)',
  'al_nassr.svg': 'Al-Nassr FC (Saudi / AFC)',
  'al_ittihad.svg': 'Al-Ittihad (Saudi / AFC)',
  'al_ahli.svg': 'Al-Ahli Saudi (Saudi / AFC)',
  'vissel_kobe.svg': 'Vissel Kobe (J1 League)',
  'urawa_reds.svg': 'Urawa Red Diamonds (J1 League)',
  'yokohama_fm.svg': 'Yokohama F. Marinos (J1 League)',
  'ulsan_hd.svg': 'Ulsan HD FC (K League)',
  'jeonbuk_hyundai.svg': 'Jeonbuk Hyundai (K League)',
  'johor_dt.svg': 'Johor Darul Ta\'zim (Malaysia / AFC)',
  'buriram_united.svg': 'Buriram United (Thai / AFC)',
  'acmilan.png': 'AC Milan (Serie A)',
  'arsenal.png': 'Arsenal (Premier League)',
  'atletico_madrid.png': 'Atletico Madrid (La Liga)',
  'barcelona.png': 'FC Barcelona (La Liga)',
  'bayer_munchen.png': 'Bayern Munich (Bundesliga)',
  'bayer_leverkusen.svg': 'Bayer Leverkusen (Bundesliga)',
  'borussia_dortmund.svg': 'Borussia Dortmund (Bundesliga)',
  'rb_leipzig.svg': 'RB Leipzig (Bundesliga)',
  'city.png': 'Manchester City (Premier League)',
  'chelsea.svg': 'Chelsea FC (Premier League)',
  'tottenham.svg': 'Tottenham Hotspur (Premier League)',
  'newcastle.svg': 'Newcastle United (Premier League)',
  'aston_villa.svg': 'Aston Villa (Premier League)',
  'emyu.png': 'Manchester United (Premier League)',
  'liverpool.png': 'Liverpool FC (Premier League)',
  'inter.png': 'Inter Milan (Serie A)',
  'juventus.svg': 'Juventus (Serie A)',
  'napoli.png': 'SSC Napoli (Serie A)',
  'roma.png': 'AS Roma (Serie A)',
  'como.png': 'Como 1907 (Serie A)',
  'psg.png': 'Paris Saint-Germain (Ligue 1)',
  'monaco.svg': 'AS Monaco (Ligue 1)',
  'marseille.svg': 'Olympique Marseille (Ligue 1)',
  'real_madrid.png': 'Real Madrid (La Liga)',
  'sevilla.svg': 'Sevilla FC (La Liga)',
  'benfica.svg': 'SL Benfica (Liga Portugal)',
  'porto.svg': 'FC Porto (Liga Portugal)',
  'sporting_cp.svg': 'Sporting CP (Liga Portugal)',
  'ajax.svg': 'AFC Ajax (Eredivisie)',
  'psv.svg': 'PSV Eindhoven (Eredivisie)'
};

function classifyClubRegion(filename) {
  const lower = filename.toLowerCase();
  if (ASIA_CLUB_KEYWORDS.some(k => lower.includes(k))) return 'asia';
  if (EUROPE_CLUB_KEYWORDS.some(k => lower.includes(k))) return 'europe';
  return 'other';
}

function isValidAdminPin(pin, eventId) {
  const cleanPin = String(pin || '').trim();
  if (!cleanPin) return false;
  if (isMasterPin(cleanPin)) return true;
  if (eventId) {
    const clientEvt = store.clientEvents.find(e => e.eventId === eventId);
    if (clientEvt) {
      if (clientEvt.eventPin && clientEvt.eventPin === cleanPin) return true;
      if (clientEvt.pinToken && signEventPinToken(eventId, cleanPin) === clientEvt.pinToken) return true;
    }
  }
  return false;
}

function computeClientEventStandings(evt) {
  const map = new Map();
  (evt.players || []).forEach(p => {
    const grp = p.grup || '';
    if (!grp) return;
    map.set(p.playerId, {
      grup: grp,
      playerId: p.playerId,
      namaPlayer: p.namaPlayer,
      namaKlub: p.namaKlub,
      mp: 0,
      w: 0,
      d: 0,
      l: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      pts: 0
    });
  });

  (evt.groupMatches || []).forEach(m => {
    if (m.status !== 'FINISHED') return;
    const s1 = Number(m.skor1);
    const s2 = Number(m.skor2);
    if (Number.isNaN(s1) || Number.isNaN(s2)) return;

    const r1 = map.get(m.player1Id);
    const r2 = map.get(m.player2Id);
    if (r1) {
      r1.mp++;
      r1.gf += s1;
      r1.ga += s2;
      r1.gd = r1.gf - r1.ga;
      if (s1 > s2) { r1.w++; r1.pts += Number(evt.ptsWin ?? 3); }
      else if (s1 === s2) { r1.d++; r1.pts += Number(evt.ptsDraw ?? 1); }
      else { r1.l++; r1.pts += Number(evt.ptsLoss ?? 0); }
    }
    if (r2) {
      r2.mp++;
      r2.gf += s2;
      r2.ga += s1;
      r2.gd = r2.gf - r2.ga;
      if (s2 > s1) { r2.w++; r2.pts += Number(evt.ptsWin ?? 3); }
      else if (s2 === s1) { r2.d++; r2.pts += Number(evt.ptsDraw ?? 1); }
      else { r2.l++; r2.pts += Number(evt.ptsLoss ?? 0); }
    }
  });

  return Array.from(map.values()).sort((a, b) => b.pts - a.pts || b.gd - a.gd);
}

function buildClientEventSnapshot(evt) {
  const standings = computeClientEventStandings(evt);
  return {
    config: {
      eventId: evt.eventId,
      tournamentName: evt.tournamentName,
      organizer: evt.organizer,
      maxPlayer: evt.maxPlayer,
      groupCount: evt.groupCount,
      advancePerGroup: 2,
      legs: evt.legs || 1,
      ptsWin: evt.ptsWin ?? 3,
      ptsDraw: evt.ptsDraw ?? 1,
      ptsLoss: evt.ptsLoss ?? 0,
      statusPendaftaran: evt.statusPendaftaran || 'OPEN',
      faseTurnamen: evt.faseTurnamen || 'REGISTRATION',
      registeredCount: (evt.players || []).length,
      remainingSlots: Math.max(0, evt.maxPlayer - (evt.players || []).length),
      liveTitle: evt.liveTitle || 'Live Match Arena',
      liveLocked: evt.liveLocked !== false,
      livePlatform: evt.livePlatform || 'tiktok',
      liveUrl: evt.liveUrl || '',
      liveYoutubeId: evt.liveUrl || '',
      hasLiveStream: Boolean(evt.liveUrl),
      saweriaUrl: 'https://saweria.co/qidamz',
      isLocalClientEvent: true,
      pinToken: evt.pinToken || (evt.eventPin ? signEventPinToken(evt.eventId, evt.eventPin) : '')
    },
    players: evt.players || [],
    takenClubs: (evt.players || []).map(p => String(p.namaKlub || '').trim().toLowerCase()),
    standings,
    groupMatches: evt.groupMatches || [],
    knockoutMatches: evt.knockoutMatches || []
  };
}

function removeFinishedEvent(eventId) {
  if (!eventId) return;
  if (!store.deletedEventIds.includes(eventId)) {
    store.deletedEventIds.push(eventId);
  }
  store.clientEvents = store.clientEvents.filter(e => e.eventId !== eventId);
  const removedSponsors = store.sponsors.filter(s => s.eventId === eventId);
  removedSponsors.forEach(s => {
    if (s.imagePath && s.imagePath.startsWith('/uploads/sponsors/')) {
      const file = path.join(SPONSOR_UPLOADS_DIR, path.basename(s.imagePath));
      if (fs.existsSync(file)) {
        try { fs.unlinkSync(file); } catch {}
      }
    }
  });
  store.sponsors = store.sponsors.filter(s => s.eventId !== eventId);
  delete store.liveOverrides[eventId];
  saveStore();
}

export const app = express();
app.use(express.json({ limit: '8mb' }));

if (!IS_VERCEL) {
  app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules/three')));
  app.use('/uploads/sponsors', express.static(SPONSOR_UPLOADS_DIR));
  app.use('/public', express.static(path.join(__dirname, 'public')));
  app.use(express.static(__dirname));
} else {
  app.use('/uploads/sponsors', express.static(SPONSOR_UPLOADS_DIR));
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, runtime: IS_VERCEL ? 'vercel' : 'node', wsSupported: !IS_VERCEL });
});

app.get('/api/logos', (req, res) => {
  try {
    const logosDir = path.join(__dirname, 'logos');
    const files = fs.existsSync(logosDir) ? fs.readdirSync(logosDir) : [];
    const items = files
      .filter(f => /\.(png|svg|jpg|jpeg|webp)$/i.test(f) && f !== 'i.png')
      .map(name => {
        const cleanLabel = CLUB_DISPLAY_NAMES[name] || name.replace(/\.(png|svg|jpg|jpeg|webp)$/i, '').replace(/[-_]+/g, ' ');
        return {
          name,
          path: `logos/${name}`,
          label: cleanLabel,
          region: classifyClubRegion(name)
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label));
    res.json({ success: true, logos: items });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/sponsors', (req, res) => {
  const eventId = String(req.query.eventId || '').trim();
  const active = store.sponsors.filter(s => !s.eventId || s.eventId === 'GLOBAL' || s.eventId === eventId);
  res.json({ success: true, sponsors: active });
});

app.post('/api/sponsors', (req, res) => {
  const { pin, eventId, sponsorName, tagline, targetUrl, confirmNote, imageDataUrl } = req.body || {};
  if (!isMasterPin(pin)) {
    return res.status(403).json({ success: false, error: 'Hanya Admin Utama (Master PIN) yang dapat menginput & upload foto sponsor.' });
  }
  if (!sponsorName || !imageDataUrl) {
    return res.status(400).json({ success: false, error: 'Nama sponsor dan foto iklan wajib diisi.' });
  }

  const match = String(imageDataUrl).match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!match) {
    return res.status(400).json({ success: false, error: 'Format gambar tidak valid (gunakan PNG, JPG, atau WEBP).' });
  }

  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 5 * 1024 * 1024) {
    return res.status(400).json({ success: false, error: 'Ukuran gambar maksimal 5MB.' });
  }

  const id = 'SPN-' + crypto.randomBytes(4).toString('hex').toUpperCase();
  const filename = `${id}.${ext}`;
  try {
    fs.mkdirSync(SPONSOR_UPLOADS_DIR, { recursive: true });
    fs.writeFileSync(path.join(SPONSOR_UPLOADS_DIR, filename), buffer);
  } catch {}

  const entry = {
    id,
    eventId: eventId && eventId !== 'GLOBAL' ? eventId : 'GLOBAL',
    sponsorName: String(sponsorName).trim().slice(0, 80),
    tagline: String(tagline || '').trim().slice(0, 140),
    targetUrl: String(targetUrl || '').trim().slice(0, 240),
    confirmNote: String(confirmNote || 'Confirmed via Saweria / Admin 089610949350').trim().slice(0, 120),
    imagePath: IS_VERCEL ? imageDataUrl : `/uploads/sponsors/${filename}`,
    createdAt: new Date().toISOString()
  };

  store.sponsors.unshift(entry);
  saveStore();
  res.json({ success: true, sponsor: entry, sponsors: store.sponsors });
});

app.delete('/api/sponsors/:id', (req, res) => {
  const pin = req.headers['x-admin-pin'] || (req.body && req.body.pin);
  if (!isMasterPin(pin)) {
    return res.status(403).json({ success: false, error: 'Hanya Admin Utama yang dapat menghapus highlight sponsor.' });
  }
  const { id } = req.params;
  const target = store.sponsors.find(s => s.id === id);
  if (target && target.imagePath && target.imagePath.startsWith('/uploads/sponsors/')) {
    const file = path.join(SPONSOR_UPLOADS_DIR, path.basename(target.imagePath));
    if (fs.existsSync(file)) {
      try { fs.unlinkSync(file); } catch {}
    }
  }
  store.sponsors = store.sponsors.filter(s => s.id !== id);
  saveStore();
  res.json({ success: true, sponsors: store.sponsors });
});

app.get('/api/live-config', (req, res) => {
  const eventId = String(req.query.eventId || '').trim();
  res.json({
    success: true,
    override: eventId ? (store.liveOverrides[eventId] || null) : null,
    all: store.liveOverrides
  });
});

app.post('/api/live-config', (req, res) => {
  const { pin, eventId, livePlatform, liveUrl, liveTitle, liveLocked, vipAccessCode } = req.body || {};
  if (!eventId) return res.status(400).json({ success: false, error: 'eventId wajib diisi.' });
  if (!isValidAdminPin(pin, eventId)) {
    return res.status(403).json({ success: false, error: 'PIN Admin / Panitia tidak valid.' });
  }
  const existing = store.liveOverrides[eventId] || {};
  store.liveOverrides[eventId] = {
    livePlatform: livePlatform || existing.livePlatform || 'tiktok',
    liveUrl: liveUrl !== undefined ? String(liveUrl).trim() : (existing.liveUrl || ''),
    liveTitle: liveTitle !== undefined ? String(liveTitle).trim() : (existing.liveTitle || 'Live Match Arena'),
    liveLocked: liveLocked !== undefined ? Boolean(liveLocked) : (existing.liveLocked !== false),
    vipAccessCode: vipAccessCode ? String(vipAccessCode).trim().toUpperCase() : (existing.vipAccessCode || '')
  };

  const clientEvt = store.clientEvents.find(e => e.eventId === eventId);
  if (clientEvt) {
    Object.assign(clientEvt, store.liveOverrides[eventId]);
  }
  saveStore();
  res.json({ success: true, override: store.liveOverrides[eventId] });
});

app.get('/api/vouchers', (req, res) => {
  const pin = String(req.headers['x-admin-pin'] || '').trim();
  if (!isMasterPin(pin)) {
    return res.status(403).json({ success: false, error: 'Hanya Admin Utama.' });
  }
  res.json({ success: true, vouchers: store.vouchers });
});

app.post('/api/vouchers', (req, res) => {
  const { pin, customCode, clientName, note } = req.body || {};
  if (!isMasterPin(pin)) {
    return res.status(403).json({ success: false, error: 'Hanya Admin Utama yang dapat membuat kode aktivasi client.' });
  }

  let code = '';
  const rawCustom = String(customCode || '').trim().toUpperCase().replace(/\s+/g, '-');
  if (rawCustom) {
    if (!/^[A-Z0-9_-]{3,32}$/.test(rawCustom)) {
      return res.status(400).json({ success: false, error: 'Kode aktivasi kustom minimal 3 karakter (hanya huruf, angka, - atau _).' });
    }
    if (store.vouchers.some(v => v.code === rawCustom && !v.usedEventId)) {
      return res.status(400).json({ success: false, error: `Kode aktivasi "${rawCustom}" masih aktif. Gunakan kode lain.` });
    }
    code = rawCustom;
  } else {
    code = 'EF-' + crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  const voucher = {
    code,
    clientName: String(clientName || 'Client Turnamen').trim(),
    note: String(note || 'Saweria / WA 089610949350 Confirmed').trim(),
    usedEventId: null,
    createdAt: new Date().toISOString()
  };
  store.vouchers.unshift(voucher);
  saveStore();
  res.json({ success: true, voucher, vouchers: store.vouchers });
});

app.delete('/api/vouchers/:code', (req, res) => {
  const pin = String(req.headers['x-admin-pin'] || (req.body && req.body.pin) || '').trim();
  if (!isMasterPin(pin)) {
    return res.status(403).json({ success: false, error: 'Hanya Admin Utama yang dapat menghapus kode aktivasi.' });
  }
  const targetCode = String(req.params.code || '').trim().toUpperCase();
  store.vouchers = store.vouchers.filter(v => v.code !== targetCode);
  saveStore();
  res.json({ success: true, vouchers: store.vouchers });
});

app.get('/api/client-events', (req, res) => {
  const list = store.clientEvents.map(e => ({
    eventId: e.eventId,
    tournamentName: e.tournamentName,
    organizer: e.organizer,
    maxPlayer: e.maxPlayer,
    groupCount: e.groupCount,
    isLocalClientEvent: true
  }));
  res.json({
    success: true,
    events: list,
    deletedEventIds: store.deletedEventIds
  });
});

app.get('/api/client-events/:eventId', (req, res) => {
  const evt = store.clientEvents.find(e => e.eventId === req.params.eventId);
  if (!evt) return res.status(404).json({ success: false, error: 'Event client tidak ditemukan atau sudah selesai/dihapus.' });
  res.json({ success: true, data: buildClientEventSnapshot(evt) });
});

app.post('/api/client-events', (req, res) => {
  const { voucherCode, masterPin, tournamentName, organizer, maxPlayer, groupCount, legs, eventPin } = req.body || {};
  const cleanVoucher = String(voucherCode || '').trim().toUpperCase();
  const isMaster = isMasterPin(masterPin) || isMasterPin(cleanVoucher);

  let matchedVoucher = null;
  if (!isMaster) {
    matchedVoucher = store.vouchers.find(v => v.code === cleanVoucher && !v.usedEventId);
    if (!matchedVoucher) {
      return res.status(403).json({
        success: false,
        error: 'Kode Aktivasi Donasi tidak valid atau sudah dipakai. Silakan minta kode ke Admin (089610949350) / donate Saweria terlebih dahulu.'
      });
    }
  }

  if (!tournamentName || !organizer || !eventPin) {
    return res.status(400).json({ success: false, error: 'Nama turnamen, penyelenggara, dan PIN panitia wajib diisi.' });
  }

  const parsedGroupCount = groupCount === undefined || groupCount === null || groupCount === ''
    ? 4
    : Number(groupCount);
  const safeGroupCount = Number.isFinite(parsedGroupCount) ? Math.max(0, Math.min(16, parsedGroupCount)) : 4;
  const parsedLegs = Number(legs);
  const safeLegs = Number.isFinite(parsedLegs) && parsedLegs >= 1 ? Math.min(2, parsedLegs) : 1;

  const eventId = 'EVT-CLIENT-' + crypto.randomBytes(3).toString('hex').toUpperCase();
  const cleanEventPin = String(eventPin).trim();
  const newEvt = {
    eventId,
    tournamentName: String(tournamentName).trim(),
    organizer: String(organizer).trim(),
    maxPlayer: Math.max(2, Math.min(128, Number(maxPlayer) || 16)),
    groupCount: safeGroupCount,
    advancePerGroup: 2,
    legs: safeLegs,
    ptsWin: 3,
    ptsDraw: 1,
    ptsLoss: 0,
    eventPin: cleanEventPin,
    pinToken: signEventPinToken(eventId, cleanEventPin),
    livePlatform: 'tiktok',
    liveUrl: '',
    liveTitle: `${String(tournamentName).trim()} Live`,
    liveLocked: true,
    vipAccessCode: 'VIP' + crypto.randomBytes(2).toString('hex').toUpperCase(),
    statusPendaftaran: 'OPEN',
    faseTurnamen: 'REGISTRATION',
    players: [],
    groupMatches: [],
    knockoutMatches: [],
    createdAt: new Date().toISOString()
  };

  if (matchedVoucher) {
    matchedVoucher.usedEventId = eventId;
  }
  store.clientEvents.push(newEvt);
  saveStore();
  res.json({ success: true, eventId, data: buildClientEventSnapshot(newEvt) });
});

app.post('/api/client-events/:eventId/action', (req, res) => {
  const { eventId } = req.params;
  const body = req.body || {};
  let evt = store.clientEvents.find(e => e.eventId === eventId);

  if (!evt && IS_VERCEL && body.rehydrateSnapshot && !store.deletedEventIds.includes(eventId)) {
    const snap = body.rehydrateSnapshot;
    const sc = snap.config || {};
    if (sc.eventId === eventId) {
      evt = {
        eventId,
        tournamentName: sc.tournamentName || 'Turnamen Client',
        organizer: sc.organizer || 'Panitia',
        maxPlayer: Number(sc.maxPlayer) || 16,
        groupCount: Number(sc.groupCount ?? 4),
        advancePerGroup: 2,
        legs: Number(sc.legs) || 1,
        ptsWin: Number(sc.ptsWin ?? 3),
        ptsDraw: Number(sc.ptsDraw ?? 1),
        ptsLoss: Number(sc.ptsLoss ?? 0),
        eventPin: '',
        pinToken: String(sc.pinToken || ''),
        livePlatform: sc.livePlatform || 'tiktok',
        liveUrl: sc.liveUrl || '',
        liveTitle: sc.liveTitle || 'Live Match Arena',
        liveLocked: sc.liveLocked !== false,
        vipAccessCode: sc.vipAccessCode || '',
        statusPendaftaran: sc.statusPendaftaran || 'OPEN',
        faseTurnamen: sc.faseTurnamen || 'REGISTRATION',
        players: Array.isArray(snap.players) ? snap.players : [],
        groupMatches: Array.isArray(snap.groupMatches) ? snap.groupMatches : [],
        knockoutMatches: Array.isArray(snap.knockoutMatches) ? snap.knockoutMatches : [],
        createdAt: new Date().toISOString()
      };
      store.clientEvents.push(evt);
    }
  }

  if (!evt) return res.status(404).json({ success: false, error: 'Event tidak ditemukan.' });

  const action = body.action;

  if (action === 'register') {
    if (evt.statusPendaftaran !== 'OPEN') {
      return res.status(400).json({ success: false, error: 'Pendaftaran sudah ditutup.' });
    }
    if (evt.players.length >= evt.maxPlayer) {
      return res.status(400).json({ success: false, error: 'Kuota slot sudah penuh.' });
    }
    const cleanClub = String(body.namaKlub || '').trim();
    const cleanWa = String(body.noWa || '').replace(/\D/g, '');
    if (!body.namaPlayer || !cleanClub || !cleanWa) {
      return res.status(400).json({ success: false, error: 'Lengkapi nama player, nomor WA, dan nama klub.' });
    }
    if (evt.players.some(p => p.namaKlub.toLowerCase() === cleanClub.toLowerCase())) {
      return res.status(400).json({ success: false, error: 'Nama klub sudah dipakai peserta lain.' });
    }
    if (evt.players.some(p => String(p.noWa).replace(/\D/g, '') === cleanWa)) {
      return res.status(400).json({ success: false, error: 'Nomor WA ini sudah terdaftar di event ini.' });
    }
    evt.players.push({
      playerId: 'PLR-' + String(evt.players.length + 1).padStart(3, '0'),
      namaPlayer: String(body.namaPlayer).trim(),
      noWa: String(body.noWa).trim(),
      namaKlub: cleanClub,
      playstyle: body.playstyle || 'Quick Counter',
      avatar3d: body.avatar3d || 'efootball_player_3d.glb',
      logoKlub: body.logoKlub || '',
      grup: ''
    });
    saveStore();
    return res.json({ success: true, result: { message: 'Berhasil mendaftar di event!' }, data: buildClientEventSnapshot(evt) });
  }

  if (action === 'verify_vip_code') {
    const code = String(body.code || '').trim().toUpperCase();
    if (!evt.liveLocked || (evt.vipAccessCode && evt.vipAccessCode.toUpperCase() === code)) {
      return res.json({
        success: true,
        result: { unlocked: true, youtubeId: evt.liveUrl || '', liveUrl: evt.liveUrl || '', livePlatform: evt.livePlatform || 'tiktok', message: 'Akses VIP terbuka!' },
        data: buildClientEventSnapshot(evt)
      });
    }
    return res.status(403).json({ success: false, error: 'Kode VIP salah.' });
  }

  if (!isValidAdminPin(body.pin, eventId)) {
    return res.status(403).json({ success: false, error: 'PIN Admin / Panitia salah.' });
  }

  if (action === 'toggle_registration') {
    evt.statusPendaftaran = body.status === 'CLOSED' ? 'CLOSED' : 'OPEN';
    saveStore();
    return res.json({ success: true, result: { message: `Pendaftaran ${evt.statusPendaftaran}` }, data: buildClientEventSnapshot(evt) });
  }

  if (action === 'update_event_settings') {
    if (body.maxPlayer) evt.maxPlayer = Number(body.maxPlayer);
    if (body.groupCount !== undefined) evt.groupCount = Number(body.groupCount);
    evt.advancePerGroup = 2;
    if (body.legs) evt.legs = Number(body.legs);
    if (body.ptsWin !== undefined) evt.ptsWin = Number(body.ptsWin);
    if (body.ptsDraw !== undefined) evt.ptsDraw = Number(body.ptsDraw);
    if (body.ptsLoss !== undefined) evt.ptsLoss = Number(body.ptsLoss);
    if (body.liveLocked !== undefined) evt.liveLocked = Boolean(body.liveLocked);
    if (body.vipAccessCode) evt.vipAccessCode = String(body.vipAccessCode).trim().toUpperCase();
    if (body.livePlatform) evt.livePlatform = String(body.livePlatform).trim();
    if (body.liveYoutubeId !== undefined) evt.liveUrl = String(body.liveYoutubeId).trim();
    if (body.liveUrl !== undefined) evt.liveUrl = String(body.liveUrl).trim();
    saveStore();
    return res.json({ success: true, result: { message: 'Pengaturan event berhasil disimpan!' }, data: buildClientEventSnapshot(evt) });
  }

  if (action === 'draw_groups') {
    if (evt.players.length < 2) {
      return res.status(400).json({ success: false, error: 'Minimal 2 peserta untuk drawing.' });
    }
    const shuffled = [...evt.players].sort(() => Math.random() - 0.5);
    if (evt.groupCount === 0) {
      evt.faseTurnamen = 'KNOCKOUT';
      const matches = [];
      for (let i = 0; i < shuffled.length; i += 2) {
        const p1 = shuffled[i];
        const p2 = shuffled[i + 1];
        if (!p2) break;
        matches.push({
          rowIndex: matches.length + 1,
          matchId: `KO-${matches.length + 1}`,
          round: shuffled.length <= 4 ? 'SF' : shuffled.length <= 8 ? 'QF' : 'R16',
          player1Id: p1.playerId,
          player1: p1.namaPlayer,
          klub1: p1.namaKlub,
          player2Id: p2.playerId,
          player2: p2.namaPlayer,
          klub2: p2.namaKlub,
          skor1: null,
          skor2: null,
          status: 'SCHEDULED'
        });
      }
      evt.knockoutMatches = matches;
      saveStore();
      return res.json({ success: true, result: { message: 'Drawing Knockout selesai!' }, data: buildClientEventSnapshot(evt) });
    }

    const groups = [];
    for (let g = 0; g < evt.groupCount; g++) groups.push(String.fromCharCode(65 + g));
    shuffled.forEach((p, idx) => {
      p.grup = groups[idx % groups.length];
    });
    evt.players = shuffled;
    evt.groupMatches = [];
    let matchCounter = 1;
    const todayIso = new Date().toISOString().slice(0, 10);

    groups.forEach(g => {
      const members = evt.players.filter(p => p.grup === g);
      for (let leg = 1; leg <= (evt.legs || 1); leg++) {
        for (let i = 0; i < members.length; i++) {
          for (let j = i + 1; j < members.length; j++) {
            const p1 = leg === 1 ? members[i] : members[j];
            const p2 = leg === 1 ? members[j] : members[i];
            evt.groupMatches.push({
              rowIndex: matchCounter,
              matchId: `G-${String(matchCounter).padStart(3, '0')}`,
              grup: g,
              leg,
              player1Id: p1.playerId,
              player1: p1.namaPlayer,
              klub1: p1.namaKlub,
              player2Id: p2.playerId,
              player2: p2.namaPlayer,
              klub2: p2.namaKlub,
              skor1: null,
              skor2: null,
              status: 'SCHEDULED',
              tanggal: todayIso
            });
            matchCounter++;
          }
        }
      }
    });
    evt.faseTurnamen = 'GROUP_STAGE';
    evt.statusPendaftaran = 'CLOSED';
    saveStore();
    return res.json({ success: true, result: { message: 'Drawing grup & jadwal selesai!' }, data: buildClientEventSnapshot(evt) });
  }

  if (action === 'update_group_schedule') {
    const schedules = Array.isArray(body.schedules) ? body.schedules : [];
    const byId = new Map(schedules.map(s => [s.matchId, s]));
    evt.groupMatches = evt.groupMatches.map(m => {
      const s = byId.get(m.matchId);
      return s ? { ...m, hari: s.hari, tanggal: s.tanggal, jadwalMain: s.jadwalMain } : m;
    });
    saveStore();
    return res.json({ success: true, result: { message: 'Jadwal grup tersimpan!' }, data: buildClientEventSnapshot(evt) });
  }

  if (action === 'update_group_score') {
    const m = evt.groupMatches.find(x => x.rowIndex === Number(body.rowIndex));
    if (!m) return res.status(404).json({ success: false, error: 'Match grup tidak ditemukan.' });
    m.skor1 = Number(body.skor1);
    m.skor2 = Number(body.skor2);
    m.status = 'FINISHED';
    m.updatedAt = new Date().toISOString();
    saveStore();
    return res.json({ success: true, result: { message: `Skor ${m.matchId} disimpan!` }, data: buildClientEventSnapshot(evt) });
  }

  if (action === 'draw_knockout') {
    const roundReq = body.round || 'OPENING';
    if (roundReq === 'OPENING') {
      const standings = computeClientEventStandings(evt);
      const qualifiers = [];
      const groups = [];
      for (let g = 0; g < evt.groupCount; g++) groups.push(String.fromCharCode(65 + g));
      groups.forEach(g => {
        const top2 = standings
          .filter(s => s.grup === g)
          .sort((a, b) => b.pts - a.pts || b.gd - a.gd)
          .slice(0, 2);
        qualifiers.push(...top2);
      });
      if (qualifiers.length < 2) {
        return res.status(400).json({ success: false, error: 'Belum cukup peserta lolos (Top 2/grup).' });
      }
      const roundName = qualifiers.length <= 2 ? 'FINAL' : qualifiers.length <= 4 ? 'SF' : qualifiers.length <= 8 ? 'QF' : qualifiers.length <= 16 ? 'R16' : 'R32';
      const newMatches = [];
      for (let i = 0; i < qualifiers.length; i += 2) {
        const p1 = qualifiers[i];
        const p2 = qualifiers[i + 1];
        if (!p2) break;
        newMatches.push({
          rowIndex: i / 2 + 1,
          matchId: `${roundName}-${i / 2 + 1}`,
          round: roundName,
          player1Id: p1.playerId,
          player1: p1.namaPlayer,
          klub1: p1.namaKlub,
          player2Id: p2.playerId,
          player2: p2.namaPlayer,
          klub2: p2.namaKlub,
          skor1: null,
          skor2: null,
          status: 'SCHEDULED'
        });
      }
      evt.knockoutMatches = newMatches;
      evt.faseTurnamen = 'KNOCKOUT';
      saveStore();
      return res.json({ success: true, result: { message: `Drawing ${roundName} selesai (Top 2/grup berdasarkan Poin & Agregat Gol)!` }, data: buildClientEventSnapshot(evt) });
    } else {
      const order = ['R32', 'R16', 'QF', 'SF', 'FINAL'];
      const currentRounds = order.filter(r => evt.knockoutMatches.some(m => m.round === r));
      const lastRound = currentRounds[currentRounds.length - 1];
      const nextIdx = order.indexOf(lastRound) + 1;
      if (!lastRound || nextIdx >= order.length) {
        return res.status(400).json({ success: false, error: 'Tidak ada babak berikutnya.' });
      }
      const prevMatches = evt.knockoutMatches.filter(m => m.round === lastRound);
      if (prevMatches.some(m => m.status !== 'FINISHED')) {
        return res.status(400).json({ success: false, error: `Selesaikan semua match ${lastRound} terlebih dahulu.` });
      }
      const winners = prevMatches.map(m => Number(m.skor1) >= Number(m.skor2)
        ? { playerId: m.player1Id, namaPlayer: m.player1, namaKlub: m.klub1 }
        : { playerId: m.player2Id, namaPlayer: m.player2, namaKlub: m.klub2 }
      );
      const nextRound = order[nextIdx];
      let nextRow = evt.knockoutMatches.length + 1;
      for (let i = 0; i < winners.length; i += 2) {
        const w1 = winners[i];
        const w2 = winners[i + 1];
        if (!w2) break;
        evt.knockoutMatches.push({
          rowIndex: nextRow++,
          matchId: `${nextRound}-${i / 2 + 1}`,
          round: nextRound,
          player1Id: w1.playerId,
          player1: w1.namaPlayer,
          klub1: w1.namaKlub,
          player2Id: w2.playerId,
          player2: w2.namaPlayer,
          klub2: w2.namaKlub,
          skor1: null,
          skor2: null,
          status: 'SCHEDULED'
        });
      }
      saveStore();
      return res.json({ success: true, result: { message: `Drawing ${nextRound} berhasil!` }, data: buildClientEventSnapshot(evt) });
    }
  }

  if (action === 'update_knockout_score') {
    const m = evt.knockoutMatches.find(x => x.rowIndex === Number(body.rowIndex));
    if (!m) return res.status(404).json({ success: false, error: 'Match knockout tidak ditemukan.' });
    m.skor1 = Number(body.skor1);
    m.skor2 = Number(body.skor2);
    m.status = 'FINISHED';
    m.updatedAt = new Date().toISOString();

    if (m.round === 'FINAL') {
      const winner = m.skor1 >= m.skor2 ? m.klub1 : m.klub2;
      removeFinishedEvent(eventId);
      return res.json({
        success: true,
        eventDeleted: true,
        result: {
          message: `Match Final selesai! Juara: ${winner}. Data event otomatis dihapus.`,
          eventDeleted: true
        }
      });
    }

    saveStore();
    return res.json({ success: true, result: { message: `Skor ${m.matchId} disimpan!` }, data: buildClientEventSnapshot(evt) });
  }

  res.status(400).json({ success: false, error: 'Aksi tidak dikenal.' });
});

app.post('/api/events/mark-finished', (req, res) => {
  const { eventId } = req.body || {};
  if (!eventId) return res.status(400).json({ success: false, error: 'eventId wajib diisi.' });
  removeFinishedEvent(eventId);
  res.json({ success: true, deletedEventIds: store.deletedEventIds });
});

app.get('/api/deleted-events', (req, res) => {
  res.json({ success: true, deletedEventIds: store.deletedEventIds });
});

if (!IS_VERCEL) {
  app.use((req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/live' });
  const liveRooms = new Map();

  function getRoom(eventId) {
    if (!liveRooms.has(eventId)) {
      liveRooms.set(eventId, { broadcaster: null, viewers: new Map() });
    }
    return liveRooms.get(eventId);
  }

  function broadcastRoomPresence(eventId) {
    const room = liveRooms.get(eventId);
    if (!room) return;
    const payload = JSON.stringify({
      type: 'room-status',
      eventId,
      broadcasterOnline: Boolean(room.broadcaster && room.broadcaster.readyState === 1),
      viewerCount: room.viewers.size
    });
    if (room.broadcaster && room.broadcaster.readyState === 1) {
      room.broadcaster.send(payload);
    }
    room.viewers.forEach(vWs => {
      if (vWs.readyState === 1) vWs.send(payload);
    });
  }

  wss.on('connection', (ws) => {
    const clientId = crypto.randomBytes(6).toString('hex');
    ws.clientId = clientId;
    ws.eventId = null;
    ws.role = null;

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      const eventId = String(msg.eventId || ws.eventId || 'EVT-MAIN-2026');
      const room = getRoom(eventId);

      if (msg.type === 'join-broadcaster') {
        ws.eventId = eventId;
        ws.role = 'broadcaster';
        if (room.broadcaster && room.broadcaster !== ws && room.broadcaster.readyState === 1) {
          room.broadcaster.send(JSON.stringify({ type: 'broadcaster-replaced' }));
        }
        room.broadcaster = ws;
        room.viewers.forEach((vWs, vId) => {
          if (vWs.readyState === 1) {
            vWs.send(JSON.stringify({ type: 'broadcaster-ready', eventId }));
            ws.send(JSON.stringify({ type: 'viewer-joined', viewerId: vId, eventId }));
          }
        });
        broadcastRoomPresence(eventId);
        return;
      }

      if (msg.type === 'join-viewer') {
        ws.eventId = eventId;
        ws.role = 'viewer';
        room.viewers.set(clientId, ws);
        ws.send(JSON.stringify({
          type: 'joined-as-viewer',
          viewerId: clientId,
          broadcasterOnline: Boolean(room.broadcaster && room.broadcaster.readyState === 1),
          viewerCount: room.viewers.size
        }));
        if (room.broadcaster && room.broadcaster.readyState === 1) {
          room.broadcaster.send(JSON.stringify({ type: 'viewer-joined', viewerId: clientId, eventId }));
        }
        broadcastRoomPresence(eventId);
        return;
      }

      if (msg.type === 'webrtc-offer' && msg.targetId) {
        const target = room.viewers.get(msg.targetId);
        if (target && target.readyState === 1) {
          target.send(JSON.stringify({ type: 'webrtc-offer', sdp: msg.sdp, fromId: clientId, eventId }));
        }
        return;
      }

      if (msg.type === 'webrtc-answer') {
        if (room.broadcaster && room.broadcaster.readyState === 1) {
          room.broadcaster.send(JSON.stringify({ type: 'webrtc-answer', sdp: msg.sdp, viewerId: clientId, eventId }));
        }
        return;
      }

      if (msg.type === 'webrtc-ice') {
        if (ws.role === 'broadcaster' && msg.targetId) {
          const target = room.viewers.get(msg.targetId);
          if (target && target.readyState === 1) {
            target.send(JSON.stringify({ type: 'webrtc-ice', candidate: msg.candidate, fromId: clientId }));
          }
        } else if (ws.role === 'viewer' && room.broadcaster && room.broadcaster.readyState === 1) {
          room.broadcaster.send(JSON.stringify({ type: 'webrtc-ice', candidate: msg.candidate, viewerId: clientId }));
        }
        return;
      }

      if (msg.type === 'stop-broadcast' && ws.role === 'broadcaster') {
        room.broadcaster = null;
        room.viewers.forEach(vWs => {
          if (vWs.readyState === 1) vWs.send(JSON.stringify({ type: 'broadcaster-stopped', eventId }));
        });
        broadcastRoomPresence(eventId);
      }
    });

    ws.on('close', () => {
      if (!ws.eventId) return;
      const room = liveRooms.get(ws.eventId);
      if (!room) return;
      if (ws.role === 'broadcaster' && room.broadcaster === ws) {
        room.broadcaster = null;
        room.viewers.forEach(vWs => {
          if (vWs.readyState === 1) vWs.send(JSON.stringify({ type: 'broadcaster-stopped', eventId: ws.eventId }));
        });
      } else if (ws.role === 'viewer') {
        room.viewers.delete(clientId);
        if (room.broadcaster && room.broadcaster.readyState === 1) {
          room.broadcaster.send(JSON.stringify({ type: 'viewer-left', viewerId: clientId }));
        }
      }
      broadcastRoomPresence(ws.eventId);
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`eFootball Championship Hub server running at http://0.0.0.0:${PORT}`);
  });
}

export default app;

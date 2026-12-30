import { randomBytes, randomInt } from 'node:crypto';
import { del } from '@vercel/blob';
import { redis, getRoom, saveRoom } from './_db.js';
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const clean = (s, n) => String(s || '').trim().slice(0, n);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const b = req.body || {}, fail = (c, m) => res.status(c).json({ error: m });
  if (req.method !== 'POST') return fail(405, 'POST only');
  try {
    if (b.action === 'create') {
      if (!process.env.HOST_PASSWORD || b.password !== process.env.HOST_PASSWORD) return fail(401, 'Wrong password.');
      const code = Array.from({ length: 6 }, () => ABC[randomInt(ABC.length)]).join('');
      const key = randomBytes(24).toString('hex');
      await saveRoom(code, { key, url: '', playing: false, t: 0, at: Date.now() });
      return res.json({ code, key });
    }
    const code = clean(b.code, 6).toUpperCase(), room = await getRoom(code);
    if (!room) return fail(404, 'Room not found. Check the code.');
    const host = b.key === room.key, chat = 'chat:' + code, seen = 'seen:' + code;
    if (b.action === 'poll') {
      const now = Date.now();
      const out = await redis(['ZADD', seen, now, clean(b.id, 20)], ['ZCOUNT', seen, now - 12000, '+inf'],
        ['LRANGE', chat, -30, -1], ['EXPIRE', seen, 86400]);
      return res.json({ url: room.url, playing: room.playing,
        t: room.t + (room.playing ? (now - room.at) / 1000 : 0),
        count: out[1], chat: (out[2] || []).map(x => JSON.parse(x)) });
    }
    if (b.action === 'say') {
      const text = clean(b.text, 200), name = clean(b.name, 24) || 'Guest';
      if (text) await redis(['RPUSH', chat, JSON.stringify({ name, text, host })],
        ['LTRIM', chat, -30, -1], ['EXPIRE', chat, 86400]);
      return res.json({});
    }
    if (!host) return fail(401, 'Only the host can do that.');
    if (b.action === 'sync') {
      await saveRoom(code, { ...room, playing: !!b.playing, t: Number(b.t) || 0, at: Date.now() });
      return res.json({});
    }
    if (b.action === 'video' || b.action === 'end') {
      const url = b.action === 'video' ? String(b.url) : '';
      if (url && !url.startsWith('https://')) return fail(400, 'The link must start with https://');
      if (room.url.includes('.blob.vercel-storage.com/') && room.url !== url) await del(room.url);
      if (b.action === 'end') await redis(['DEL', 'room:' + code, chat, seen]);
      else await saveRoom(code, { ...room, url, playing: false, t: 0, at: Date.now() });
      return res.json({});
    }
    fail(400, 'Unknown action');
  } catch (e) { console.error(e); fail(500, 'Server error. Check your Vercel logs.'); }
}

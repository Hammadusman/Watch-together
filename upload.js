import { handleUpload } from '@vercel/blob/client';
import { getRoom } from './_db.js';
export default async function handler(req, res) {
  try {
    res.json(await handleUpload({ body: req.body, request: req,
      onBeforeGenerateToken: async (_path, payload) => {
        const { code, key } = JSON.parse(payload);
        const room = await getRoom(code);
        if (!room || room.key !== key) throw new Error('Not allowed');
        return { allowedContentTypes: ['video/mp4', 'video/webm'],
          maximumSizeInBytes: 900 * 1024 * 1024, addRandomSuffix: true };
      } }));
  } catch (e) { res.status(400).json({ error: e.message }); }
}

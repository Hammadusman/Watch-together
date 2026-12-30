const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
export async function redis(...cmds) {
  const r = await fetch(URL_ + '/pipeline', { method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN }, body: JSON.stringify(cmds) });
  if (!r.ok) throw new Error('Database error');
  return (await r.json()).map(x => x.result);
}
export const getRoom = async code => JSON.parse((await redis(['GET', 'room:' + code]))[0] || 'null');
export const saveRoom = (code, room) => redis(['SET', 'room:' + code, JSON.stringify(room), 'EX', 86400]);

// Общее для сервера: обращения к GitHub и понятные ошибки.
export class Oops extends Error { constructor(status, message) { super(message); this.status = status; } }
export const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const okRepo = s => /^[\w.-]+\/[\w.-]+$/.test(s || '') && !s.split('/').some(p => /^\.+$/.test(p));
export const api = env => env.GH_API || 'https://api.github.com';
export const web = env => env.GH_WEB || 'https://github.com';
export async function gh(env, token, path, { accept, ...init } = {}) {
  const r = await fetch(api(env) + path, {
    ...init,
    headers: {
      accept: accept || 'application/vnd.github+json', 'user-agent': 'VibeMac', 'x-github-api-version': '2022-11-28',
      ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init.body ? { 'content-type': 'application/json' } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  if (r.status === 401 && token) throw new Oops(401, 'Вход устарел. Войдите через GitHub ещё раз.');
  return r;
}
export async function ghJson(env, token, path, what) {
  const r = await gh(env, token, path);
  if (!r.ok) throw new Oops(r.status === 404 ? 404 : 502, r.status === 404 ? `${what}: не найдено или нет доступа.` : `${what}: GitHub ответил ошибкой ${r.status}. Попробуйте через минуту.`);
  return r.json();
}


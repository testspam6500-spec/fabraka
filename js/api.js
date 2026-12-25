const settings = window.FABRAKA;
const url = settings.url.trim().replace(/\/+$/, '');
export const local = !url && ['localhost', '127.0.0.1'].includes(location.hostname);
export const online = !!(url && settings.publishableKey);
const admin = location.pathname.endsWith('/admin/') || location.pathname.endsWith('/admin/index.html');
export const client = online
  ? window.supabase.createClient(url, settings.publishableKey, {
      auth: { persistSession: admin, detectSessionInUrl: admin, autoRefreshToken: admin, flowType: 'pkce' },
    })
  : null;
export const escapeHtml = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const svg = (name) =>
  '<svg class="icon" aria-hidden="true"><use href="' +
  (admin ? '../' : '') +
  'assets/icons.svg#' +
  name +
  '"/></svg>';
export async function api(op, payload = {}) {
  if (!local && !online) throw new Error('الموقع بانتظار ربط Supabase. راجع دليل الربط المرفق مع اللعبة.');
  const headers = { 'Content-Type': 'application/json' };
  if (online) headers.apikey = settings.publishableKey;
  if (online && admin) {
    const { data } = await client.auth.getSession();
    if (data.session) headers.Authorization = 'Bearer ' + data.session.access_token;
  }
  const res = await fetch(local ? '/api' : url + '/functions/v1/game', {
    method: 'POST',
    headers,
    body: JSON.stringify({ ...payload, op }),
    signal: AbortSignal.timeout(12000),
  });
  const out = await res.json();
  if (!res.ok) throw Object.assign(new Error(out.error || 'تعذّر الاتصال بالخادم'), { status: res.status });
  return out;
}
let channel;
export function listen(id, fn) {
  if (!client) return;
  if (channel) client.removeChannel(channel);
  if (!id) return;
  channel = client.channel('game-' + id);
  for (const key of [id, 'settings'])
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'fabraka_pulse', filter: 'channel=eq.' + key },
      fn,
    );
  channel.subscribe();
}
export function errorText(e) {
  return ['TypeError', 'TimeoutError', 'AbortError'].includes(e.name)
    ? 'تأكّد من اتصالك وحاول مرة تانية'
    : e.message;
}

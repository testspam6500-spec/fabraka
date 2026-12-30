// Only extract a code. Pasted invite URLs are never opened or requested.
export function roomCode(value) {
  let raw = String(value ?? '').trim();
  if (/[?/:=]/.test(raw)) {
    try {
      raw = new URL(raw, 'https://example.invalid').searchParams.get('room') || '';
    } catch {
      return '';
    }
  }
  return raw.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15))
    .toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export const conflictingInvite = (code, saved) => Boolean(code && saved && code !== saved);
export const seatEnded = (e) => e.status === 400 && /الغرفة غير موجودة|انتهى مقعدك|الرمز من 6/.test(e.message);
export const temporary = (e) =>
  !e.status || [408, 409, 429].includes(e.status) || e.status >= 500 || /ضغط عالغرفة/.test(e.message);

export function sameTurn(room, item) {
  return !!item && room.code === item.code && room.channel === item.channel &&
    room.me === item.me && room.step === item.step && room.phase === item.phase;
}

export const received = (room, item) =>
  room.channel === item.channel && room.me === item.me && room.receipt?.id === item.requestId &&
  room.receipt.step === item.step;

// All attempts use the same seat, stage and id. The server decides when a stage ends.
export async function deliver(api, packet, remaining, retrying) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await api('play', packet);
    } catch (e) {
      const delay = 240 * (2 ** attempt) + Math.random() * 150;
      if (!temporary(e) || attempt >= 2 || remaining() <= delay) throw e;
      retrying();
      await new Promise((resolve) => setTimeout(resolve, delay));
      if (remaining() <= 0) throw e;
    }
  }
}

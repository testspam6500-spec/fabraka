import { api, listen, local, escapeHtml as h, svg as i, errorText } from './api.js';
import { createEffects } from './audio.js?v=8';
import { topics } from './topics.js';
import { questionVisual, openVisual } from './visual.js?v=10';
import { conflictingInvite, deliver, received, roomCode, sameTurn, seatEnded, temporary } from './session.js?v=10';
const $ = (q) => document.querySelector(q),
  view = $('#view'),
  dialog = $('dialog');
const icons = ['⚽', '💻', '🧉', '🚙', '🌍', '📱', '🩺', '🎬', '🍥', '🏷️', '🥙', '📜', '💡', '🐾'];
const category = (k) => icons[Object.keys(topics).indexOf(k)] + ' ' + topics[k];
const emotions = ['😂', '🤡', '💀', '🤨', '🐴', '🔥'];
const colors = ['#ffcd49', '#5be4d5', '#cca3ff', '#ffa2bc', '#87cafe', '#ffb668'];
const pic = (n) =>
  '<img class="pic" src="assets/p' + n + '.svg" alt="" style="background:' + colors[n % 6] + '">';
const cache = localStorage,
  temp = sessionStorage;
let muted = cache.mute === 'yes',
  av = Number(cache.avatar) || 0,
  username = cache.player || '',
  room = null;
let invite = roomCode(new URLSearchParams(location.search).get('room'));
if (invite.length !== 6) invite = '';
let holdRestore = conflictingInvite(invite, temp.code);
let reacting = false;
function saved(key) {
  try {
    return JSON.parse(temp[key] || 'null');
  } catch {
    return null;
  }
}
let outgoing = saved('outgoing');
const turn = () => ({ code: room.code, channel: room.channel, me: room.me, step: room.step, phase: room.phase });
const token = (temp.seat ||= crypto.randomUUID());
let busy = false,
  syncing = false,
  pending = false,
  offset = 0,
  stamp = '',
  timeout,
  noticeTimer,
  pulseTimer;
let draft = '',
  boost = false,
  detectKey = '',
  detectPlayer = '',
  lastReact = 0;
const opts = { rounds: 10, write: 30, vote: 30 };
const effects = createEffects();
function sound(key) {
  if (!muted) effects.play(key);
}
function pressSound(btn) {
  const action = btn.dataset.do;
  if (action !== 'sound') sound(action?.startsWith('av') ? 'select' : 'click');
}
// Some touch browsers unlock playback only on release of the first gesture.
for (const event of ['pointerdown', 'pointerup', 'keydown', 'click']) {
  document.addEventListener(
    event,
    (e) => {
      if (e.isTrusted) effects.unlock();
    },
    { capture: true, passive: true },
  );
}
function soundBtn() {
  const b = $('#audio');
  b.innerHTML = i(muted ? 'volume-x' : 'volume-2');
  b.setAttribute('aria-pressed', String(!muted));
  b.title = muted ? 'تشغيل الصوت' : 'إطفاء الصوت';
  b.setAttribute('aria-label', b.title);
}
document.querySelectorAll('[data-icon]').forEach((x) => (x.outerHTML = i(x.dataset.icon)));
soundBtn();
function notice(text) {
  const b = $('#notice');
  (dialog.open ? dialog : document.body).append(b);
  b.textContent = text;
  b.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (b.hidden = true), 3800);
}
const button = (act, text, icon, cl = 'soft', extra = '') =>
  '<button type="button" class="btn ' +
  cl +
  '" data-do="' +
  act +
  '" ' +
  extra +
  '>' +
  (icon ? i(icon) : '') +
  text +
  '</button>';
function popup(title, content) {
  if ($('#notice')) document.body.append($('#notice'));
  dialog.innerHTML =
    '<div class="dialogTop"><h2 id="modal-title">' +
    title +
    '</h2><button class="round" data-do="close" aria-label="إغلاق">' +
    i('x') +
    '</button></div>' +
    content;
  if (!dialog.open) dialog.showModal();
}
function home() {
  document.body.classList.remove('gaming');
  view.innerHTML = `<div class="home">
 <section class="hero">
 <div class="burst"></div>
 <img class="heroart" fetchpriority="high" src="assets/detective-640.webp" srcset="assets/detective-640.webp 640w, assets/detective-1200.webp 1200w" sizes="(max-width: 850px) min(94vw, 330px), min(52vw, 610px)" width="1328" height="1184" alt="راكون محقّق بعدسة وأوراق لعب">
 <h1 data-title="فبركة">فبركة</h1>
 <p>إذا ما بتعرفها، <strong>فبركها!</strong></p>
 </section>
 <section class="login panel">
 <h2>مين معنا؟</h2>
 <div class="picker">
 <button class="round" data-do="avR" aria-label="الشخصية السابقة">${i('chevron-right')}</button>
 <button class="face" data-do="avatars" aria-label="اختيار شخصية">${pic(av)}<b>${i('shuffle')}</b></button>
 <button class="round" data-do="avL" aria-label="الشخصية التالية">${i('chevron-left')}</button>
 </div>
 <label class="input">${i('user-round')}<input id="name" aria-label="اسم اللاعب" autocomplete="nickname" placeholder="اكتب اسمك هون" maxlength="18" value="${h(username)}"></label>
 ${holdRestore
   ? '<p class="invitePrompt">عندك مقعد بالغرفة <bdi>' + h(temp.code) + '</bdi> ودعوة لغرفة تانية.</p>' +
     button('returnRoom', 'ارجع لغرفتي', 'rotate-ccw', 'soft full')
   : button('create', 'أنشئ غرفة', 'circle-plus', 'primary full')}
 ${button('join', invite ? 'انضم للغرفة ' + h(invite.slice(0, 6)) : 'انضم لغرفة', 'log-in', 'purple full')}
 <button class="my" data-do="profile">${i('medal')} ملفّي وإنجازاتي</button>
 </section></div>
 <div class="features"><span>${i('users')} <bdi dir="ltr">2–16</bdi> لاعب</span><b></b><span>${i('layers')} 14 فئة</span><b></b><span>${i('circle-help')} 4,200 سؤال</span></div>`;
}
function changeAvatar(n) {
  av = (n + 12) % 12;
  cache.avatar = av;
  $('.face img').outerHTML = pic(av);
  $('.face img').classList.add('switching');
}
function readName() {
  username = $('#name').value.trim();
  if (username.length < 2) {
    $('#name')?.focus();
    notice('اكتب اسمك بحرفين عالأقل');
    return false;
  }
  cache.player = username;
  return true;
}
function joinDialog() {
  popup(
    'انضم لغرفة',
    `<form id="joinForm"><label>رمز الغرفة أو رابط الدعوة<input id="code" class="code" dir="ltr" required pattern="[A-Z0-9]{6}" placeholder="ABC123" value="${h(invite)}" autocomplete="off"></label><button class="btn primary full">دخول الغرفة ${i('log-in')}</button></form>`,
  );
  $('#code').focus();
}
function settings(edit) {
  const o = edit ? room.opts : opts;
  const numeric = (key, label, min, max, step) =>
    `<label>${label}<output id="${key}Val">${o[key]}</output><input type="range" min="${min}" max="${max}" step="${step}" name="${key}" value="${o[key]}"></label>`;
  popup(
    edit ? 'إعدادات الغرفة' : 'أنشئ غرفة',
    `<form id="settings">
 ${!edit && username.trim().length < 2 ? '<label>اسم اللاعب<input name="player" autocomplete="nickname" minlength="2" maxlength="18" placeholder="اكتب اسمك هون" required></label>' : ''}
 ${numeric('rounds', 'عدد الجولات', 10, 50, 1)}${numeric('write', 'وقت الكتابة بالثواني', 15, 90, 5)}${numeric('vote', 'وقت التصويت بالثواني', 10, 60, 5)}
 <p class="small">اختيار الفئة بيكون جوّا اللعبة، كل جولة دور حدا.</p>
 <button class="btn primary full">${i(edit ? 'check' : 'plus')}${edit ? 'حفظ الإعدادات' : 'إنشاء الغرفة'}</button></form>`,
  );
}
function help() {
  popup(
    'كيف نلعب؟',
    `<ol class="guide">
 <li>افتح غرفة وشارك الرمز مع الشلّة. اللعب من شخصين، والكأس من ٣ لاعبين متصلين بالنهاية.</li>
 <li>كل جولة واحد منكن بيختار من خمس فئات عشوائية. بعد ١٨ ثانية اللعبة بتختار عنه. اكتب جواب غلط بس مقنع. إذا كتبت الحقيقة بتتخطّى التصويت وبتاخد نقطتين إذا ما فعّلت الدبل.</li>
 <li>اختار الحقيقة من بين الكذبات والفخاخ. كذبتك عليها علامة «جوابك» وما فيك تصوّت إلها. إلك نقطتين عالصح ونقطة عن كل حدا صدّقك. الكذبات المتطابقة بتنحسب لكل أصحابها.</li>
 <li><b>الدبل</b> مرّة بالمباراة. بيضاعف نقاط الخداع، بس إذا كتبت الحقيقة مع الدبل بتنصرف المحاولة وبتاخد صفر عالجواب.</li>
 <li><b>المحقّق</b> مرتين بالمباراة من ٣ لاعبين. خمّن مين كتب جواب معيّن بعد التصويت لتربح نقطتين.</li>
 <li>بتقدر تفوت والمباراة شغّالة. بتشارك من الجولة الجاية، ووجهك العشوائي بيضلّ معك لنهاية المباراة.</li>
 <li>إذا فوّتّ جولة كاملة بلا كتابة ولا تصويت، بيتوقّف دورك مؤقتاً. اضغط «رجّعني للعب» لتشارك من جديد.</li>
 <li>إذا تعادلتوا عالصدارة، جولة فاصلة بينكم بلا قدرات. اللي بيجمع أعلى مجموع بيفوز.</li>
 </ol><p class="small">هاي القيم الافتراضية. الإحصائيات مشتركة بالاسم، فاختار لقب بيميّزك.</p>${button('close', 'فهمت اللعبة', 'check', 'primary full')}`,
  );
}
async function board(weekly = false) {
  const list = await api('board');
  if (weekly) list.sort((a, b) => b.weekly - a.weekly);
  popup(
    'المتصدّرون',
    `<div class="pair">${button('board', 'كل الوقت', 'trophy', weekly ? 'soft' : 'purple')}${button('weekly', 'آخر ٧ أيام', 'clock', weekly ? 'purple' : 'soft')}</div>
 ${list.length ? list.map((p, n) => `<div class="row"><b>${n + 1}</b><button data-do="who" data-id="${h(p.name)}">${h(p.name)}</button><strong>${weekly ? p.weekly : p.cups} 🏆</strong></div>`).join('') : '<p class="empty">لسّا ما في نتائج. مين رح ياخد أول كاس؟</p>'}`,
  );
}
let profileRequest = 0;
async function profile(name) {
  const request = ++profileRequest;
  const step = room?.step;
  const p = await api('profile', { name });
  if (request !== profileRequest || room?.step !== step) return;
  const player = room?.players.find((x) => x.id === p.id);
  const myProfile = room ? room.me === p.id : username === name;
  popup(
    'ملفّ ' + h(p.name),
    `${player ? '<div class="profileFace">' + pic(player.avatar) + '</div>' : ''}<div class="stats"><div>🏆<b>${p.cups}</b>الكؤوس</div><div>🎮<b>${p.played}</b>إجمالي المباريات</div></div>
 <div class="row">${myProfile ? 'أكتر شخص خدعك' : 'أكتر شخص خدعه'} <strong>${h(p.nemesis)}</strong></div>
 <h3>الألقاب</h3><div class="tags">${p.titles.map((t) => '<span>' + h(t) + '</span>').join('') || (myProfile ? 'لسّا ما فتحت أي لقب' : 'لسّا ما فتح أي لقب')}</div>
 <p class="small">${p.targets.map((x) => h(x.title) + ' · ' + x.count + ' ' + { wins: 'فوز', truth: 'إجابة صحيحة', fooled: 'كذبة صدّقتها' }[x.field]).join('<br>')}</p>`,
  );
}
const getName = (id) => h(room.names?.[id] || room.players.find((p) => p.id === id)?.name || id);
function profileButton(p, content, className = '') {
  const name = h(p.name);
  return (
    '<button type="button" class="' +
    className +
    '" data-do="who" data-id="' +
    name +
    '" aria-label="ملفّ ' +
    name +
    '">' +
    content +
    '</button>'
  );
}
const roster = (r, rank = false) =>
  [...r.players]
    .sort((a, b) => (rank ? b.score - a.score : 0))
    .map(
      (p, n) => `
 <div class="row ${r.me === p.id ? 'mine' : ''}">${rank ? '<b>' + (n + 1) + '</b>' : ''}${profileButton(p, pic(p.avatar) + '<span><bdi>' + h(p.name) + '</bdi>' + (r.me === p.id ? '<small>أنت</small>' : '') + (p.id === r.host ? ' 👑' : '') + (p.away ? ' · مستريح' : p.pending ? ' · متفرّج' : p.online ? '' : ' · فاصل') + '</span>', 'seat')}
 ${rank ? '<em>' + (p.gain ? '+' + p.gain : '') + '</em><strong>' + p.score + '</strong>' : r.host === r.me && p.id !== r.me ? '<button data-do="kick" data-id="' + h(p.id) + '" aria-label="إزالة اللاعب">' + i('x') + '</button>' : ''}</div>`,
    )
    .join('');
function playerTag(p, boosted = false) {
  if (!p) return '';
  return profileButton(
    p,
    '<bdi>' + h(p.name) + '</bdi>' + pic(p.avatar) + (boosted ? ' ⚡' : ''),
    'playerTag',
  );
}
function render() {
  const r = room,
    host = r.host === r.me,
    player = r.players.find((p) => p.id === r.me);
  document.body.classList.add('gaming');
  const ready = r.players.filter((p) => p.online && !p.away && !p.pending && (!r.tie || r.tie.includes(p.id))).length;
  const readyLine = '<p class="readyLine">الجاهزين · <bdi>' + ready + ' / ' + r.players.length +
    '</bdi> <span>المضيف · ' + getName(r.host) + '</span></p>';
  const tag = (id, boost = false) => {
    const person = r.players.find((p) => p.id === id);
    return person ? playerTag(person, boost) : getName(id);
  };
  const tieViewer = r.tie && !r.tie.includes(r.me);
  const spectate = tieViewer || player.pending || player.away;
  const inPlay = !['lobby', 'final', 'cancel'].includes(r.phase);
  const noMoreTurns = r.round >= r.opts.rounds && r.phase !== 'pause' && (!r.tie || tieViewer);
  const standby = !spectate || !inPlay ? '' :
    '<div class="standby" role="status">' + (
      tieViewer ? 'عم تتفرّج عالجولة الفاصلة' :
      noMoreTurns ? 'هالجولة الأخيرة. بتشارك بالمباراة الجاية.' :
      player.away ? 'وقّفنا دورك مؤقتاً، ونقاطك محفوظة.' + button('resume', 'رجّعني للعب', 'play', 'primary') :
      'إنت مع الشلّة! بتشارك من الجولة الجاية.'
    ) + '</div>';
  const truthMessage = r.doubleTruth
    ? '<h3>كتبت الصح مع الدبل، راحت المحاولة وصفر عالجواب.</h3>'
    : '<h3>كتبت الحقيقة! +' + r.rules?.correct + ' بلا تصويت</h3>';
  const rules = r.rules || {};
  const wait = '<p class="waiting">بانتظار باقي الشلّة…</p>';
  const replay = host ? button('reset', 'العودة لغرفة الانتظار', 'rotate-ccw', 'primary full') : '';
  let content = '';
  switch (r.phase) {
    case 'lobby':
      content = `<h2>غرفة الانتظار</h2>
 <div class="roomCode"><small>رمز الغرفة</small><button data-do="code" dir="ltr">${r.code} ${i('copy')}</button>
 ${button('share', 'انسخ رابط الدعوة', 'link')}</div>
 <div class="line"><strong>اللاعبون · ${r.players.length}/16</strong>${host ? button('edit', 'الإعدادات', 'settings') : ''}</div>
 ${readyLine}${roster(r)}
 <p class="profileHint">اضغط عالاسم أو الصورة لتشوف ملفّ اللاعب. أول ما نبلّش، منوزّع وجوه عشوائية للمباراة.</p>
 <p class="small">${r.opts.rounds} جولة · كتابة ${r.opts.write} ث · تصويت ${r.opts.vote} ث</p>
 ${host ? button('start', ready < 2 ? 'بانتظار لاعب تاني' : 'بلّش اللعبة', 'play', 'primary full', ready < 2 ? 'disabled' : '') : wait}
 ${r.players.length < 3 ? '<p class="small">الكؤوس من ٣ لاعبين، واللعب الثنائي للتسلية.</p>' : ''}`;
      break;
    case 'pause':
      content = '<h2>ناطرين لاعب تاني</h2><p>أول ما يصير في لاعبين جاهزين منكمّل بنفس النقاط.</p>' + readyLine + roster(r);
      break;
    case 'pick': {
      if (r.me !== r.picker) {
        const picker = r.players.find((p) => p.id === r.picker);
        content =
          '<div class="pickerWait" role="status">' +
          (picker ? profileButton(picker, pic(picker.avatar), 'turnFace') : '') +
          '<h2>' +
          getName(r.picker) +
          ' عم يختار الفئة</h2>' +
          '<div class="waitDots" aria-hidden="true"><i></i><i></i><i></i></div></div>';
        break;
      }
      content =
        '<h2>دورك تختار الفئة</h2><div class="choices">' +
        r.choices
          .map((k) => button('pick', category(k), '', 'tile topic', 'data-id="' + k + '"'))
          .join('') +
        '</div><p class="small">إذا خلص الوقت اللعبة بتختار تلقائياً.</p>';
      break;
    }
    case 'recycle':
      content =
        '<h2>خلّصنا الأسئلة الجديدة بهالفئة</h2><p>رح يطلع سؤال شافه حدا قبل، بس ما مرق بهالمباراة.</p>';
      break;
    case 'write':
      content = spectate
        ? wait
        : player.done
          ? (r.right
              ? truthMessage
              : '<h3>وصلت فبركتك!</h3>') + wait
          : `<form id="bluff"><label>اكتب كذبة مقنعة<input id="draft" autocomplete="off" maxlength="64" required value="${h(draft)}" placeholder="جوابك المفبرك…"></label>
 ${r.opts.powers && !r.tie && r.doubles < rules.doubleUses ? `<label class="power"><input type="checkbox" id="boost" ${boost ? 'checked' : ''}>⚡ دبل نقاط الخداع · باقي ${rules.doubleUses - r.doubles}</label><small class="doubleWarning">إذا كتبت الصح مع الدبل، بتاخد صفر عالجواب.</small>` : ''}
 <button class="btn primary full">${i('send')} مرّقها</button></form>`;
      break;
    case 'vote':
      content =
        spectate || player.done
          ? (r.right ? truthMessage : !spectate && player.done ? '<h3>وصل تصويتك!</h3>' : '') + wait
          : '<h3>أي جواب هو الصح؟</h3><div class="choices answers">' +
            r.cards
              .map((c, n) =>
                button(
                  'vote',
                  '<span class="num" aria-hidden="true">' +
                    (n + 1) +
                    '</span><bdi>' +
                    h(c.text) +
                    '</bdi>' +
                    (c.mine ? '<span class="ownMark">جوابك</span>' : ''),
                  '',
                  c.mine ? 'tile ownAnswer' : 'tile',
                  'data-id="' + c.key + '"' + (c.mine ? ' disabled' : ''),
                ),
              )
              .join('') +
            '</div>';
      break;
    case 'detect':
      content =
        spectate || player.done
          ? wait
          : `<h3>🕵️ المحقّق · باقي ${rules.detectUses - r.detects}</h3><p>اختار كذبة وخمّن مين كتبها (+${rules.detect})</p>
 <form id="detect"><select id="card" required><option value="">اختار الإجابة</option>${r.cards.map((c) => '<option value="' + c.key + '" ' + (c.key === detectKey ? 'selected' : '') + '>' + h(c.text) + '</option>').join('')}</select>
 <select id="target" required><option value="">مين صاحبها؟</option>${r.players
   .filter((p) => p.id !== r.me && !p.pending && !p.away)
   .map(
     (p) =>
       '<option value="' +
       h(p.id) +
       '" ' +
       (p.id === detectPlayer ? 'selected' : '') +
       '>' +
       h(p.name) +
       '</option>',
   )
   .join('')}</select>
 <div class="pair"><button class="btn primary">حقّق</button>${button('skip', 'وفّر المحاولة')}</div></form>`;
      break;
    case 'reveal':
      content = `<div class="results">${r.cards
        .map(
          (
            c,
            n,
          ) => `<div class="clue ${c.right ? 'yes' : ''}" style="--delay:${Math.max(0, n * 560 - (Date.now() + offset - r.start))}ms">
 <b>${h(c.text)}</b><em>${c.right ? 'حقيقة' : c.authors.length ? 'مفبركة' : 'فخ'}</em>
 ${c.authors.length ? '<div class="whoLine">فبركها ' + c.authors.map((id) => tag(id, r.boost.includes(id))).join('') + '</div>' : ''}
 ${c.victims.length ? '<div class="whoLine victims">' + (c.right ? 'عرفها ' : 'صدّقها ') + c.victims.map((id) => tag(id)).join('') + '</div>' : ''}</div>`,
        )
        .join('')}</div>
 ${r.doubleTruth ? '<p>كتبت الصح مع الدبل · صفر عالجواب</p>' : ''}${r.fact ? '<p>' + h(r.fact) + '</p>' : ''}<h3>${r.hit === true ? 'نجح التحقيق! ' : r.hit === false ? 'للأسف، تحقيق غلط. ' : ''}نقاطك بالجولة +${player.gain}</h3><div class="pair">${host ? button('next', 'الترتيب', 'trophy') : ''}${r.reported ? '<small>وصل البلاغ</small>' : button('report', 'بلّغ عن السؤال', 'circle-help')}</div>`;
      break;
    case 'rank':
      content =
        '<h2>ترتيب الشلّة</h2>' +
        roster(r, true) +
        (host ? button('next', 'كمّل', 'play', 'primary full') : '');
      break;
    case 'cancel':
      content = '<h2>توقّفت المباراة</h2><p>ما بقي عدد كافي من اللاعبين. ما انحسب كاس.</p>' + replay;
      break;
    case 'final': {
      const champ = r.players.find((p) => p.id === r.winner);
      const most = (k) => {
        const n = Math.max(...r.players.map((p) => p[k]));
        return n
          ? r.players
              .filter((p) => p[k] === n)
              .map((p) => h(p.name))
              .join('، ') +
              ' · ' +
              n
          : '—';
      };
      content = `<div class="champ"><div class="win-burst" aria-hidden="true"></div>${i('trophy')}${champ ? profileButton(champ, pic(champ.avatar), 'champLink') : ''}<h2>مبروك يا ${getName(r.winner)}!</h2>${r.ranked ? 'انضاف الكاس لسجلّك' : 'انتهت المباراة بلا كأس'}</div>
   <div class="award">🐍 أكبر كذّاب<b>${most('tricks')}</b></div>
   <div class="award">🤡 أكتر واحد صدّق كذبات<b>${most('fooled')}</b></div>
   <div class="award">💣 أقوى فبركة${r.best ? '<b>«' + h(r.best.text) + '»</b><span>' + r.best.names.map((name) => playerTag(r.players.find((p) => p.name === name)) || h(name)).join(' ') + '</span>' : '<b>—</b>'}</div>
   <details><summary>الترتيب النهائي</summary>${roster(r, true)}</details>${replay}`;
      break;
    }
  }
  const working = ['write', 'vote', 'detect'].includes(r.phase);
  view.innerHTML = `<div class="arena panel">
 <div class="line${r.end ? ' roundClock' : ''}"><span>${r.end ? (r.tie ? 'جولة فاصلة' : 'الجولة ' + r.round + ' / ' + r.opts.rounds) : 'فبركة'}</span>
 ${r.end ? '<strong id="time" role="timer"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8.5"/><path d="M9 2H15M12 2V5M18 7L20 5M12 13V8"/></svg><bdi></bdi></strong>' : ''}
 <button data-do="exit" class="exit">${i('log-out')} خروج</button></div>
 ${r.end ? '<div id="timebar" aria-hidden="true"><div></div></div>' : ''}
 <aside id="joke" hidden><img src="assets/logo.svg" width="42" height="42" alt=""><p role="status" aria-live="polite"></p><button type="button" data-do="hideJoke" aria-label="إخفاء التعليق">${i('x')}</button></aside>
 ${standby}
 ${r.asked && !['rank', 'final', 'cancel'].includes(r.phase) ? '<div class="question"><small>' + category(r.asked.cat) + ' · ' + h(r.asked.type) + '</small><h2>' + h(r.asked.text) + '</h2>' + questionVisual(r.asked) + '</div>' : ''}
 ${working && !spectate && !player.done ? '<p id="sending" role="status" hidden>عم نثبّت اختيارك…</p>' : ''}
 ${content}
 ${
   working
     ? readyLine + '<div class="ready">' +
       r.players
         .filter((p) => !p.away && !p.pending && (!r.tie || r.tie.includes(p.id)))
         .map((p) => profileButton(p, pic(p.avatar), (p.done ? 'ok' : '') + (p.online ? '' : ' offlineSeat')))
         .join('') +
       '</div>'
     : ''
 }
 <div class="react">${emotions.map((e, j) => '<button data-do="react" data-id="' + j + '">' + e + '</button>').join('')}</div>
 ${inPlay ? '<button type="button" class="inviteLive" data-do="share" aria-label="انسخ رابط الدعوة">' + i('link') + ' دعوة · <bdi dir="ltr">' + h(r.code) + '</bdi></button>' : ''}
 </div>`;
  setupClock();
  showSending();
}
function showSending() {
  const pendingPlay = !!room && sameTurn(room, outgoing);
  if ($('#sending')) $('#sending').hidden = !pendingPlay;
  for (const el of view.querySelectorAll('#bluff input, #bluff button, #detect select, #detect button, [data-do="skip"], [data-do="vote"]:not(.ownAnswer)')) {
    el.disabled = pendingPlay;
    el.classList.toggle('sendingVote', pendingPlay && el.dataset.do === 'vote' && el.dataset.id === outgoing.payload.key);
  }
}
let hiddenComment = '';
let lastComment = '';
function showComment() {
  const bubble = $('#joke');
  if (!room.joke) {
    bubble.hidden = true;
    hiddenComment = lastComment = '';
    return;
  }
  const key = room.channel + room.joke;
  if (key === hiddenComment) {
    bubble.hidden = true;
    return;
  }
  const line = bubble.querySelector('p');
  if (line.textContent !== room.joke) line.textContent = room.joke;
  bubble.hidden = false;
  if (key !== lastComment && motion.matches && bubble.animate) {
    bubble.animate(
      [
        { opacity: 0, transform: 'translateY(-9px) scale(.97)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 280, easing: 'cubic-bezier(.18,.88,.25,1.2)' },
    );
  }
  lastComment = key;
}
function adopt(next) {
  const prev = room;
  room = next;
  holdRestore = false;
  temp.code = room.code;
  const accepted = outgoing && received(room, outgoing);
  const missed = outgoing && !accepted && outgoing.channel === room.channel && !sameTurn(room, outgoing);
  if (outgoing && (accepted || !sameTurn(room, outgoing))) clearOutgoing();
  const measured = room.now - Date.now();
  offset = prev?.step === room.step ? Math.max(offset, measured) : measured;
  if (!prev || prev.channel !== room.channel) {
    listen(room.channel, () => {
      clearTimeout(pulseTimer);
      pulseTimer = setTimeout(sync, 110);
    });
    history.replaceState(null, '', location.pathname + '?v=10');
    invite = '';
  }
  if (prev?.step !== room.step || prev.channel !== room.channel) {
    const stored = saved('bluff');
    if (!sameTurn(room, stored)) delete temp.bluff;
    draft = sameTurn(room, stored) ? stored.text : '';
    boost = sameTurn(room, stored) && stored.double;
    detectPlayer = detectKey = '';
    if (dialog.open) dialog.close();
    if (prev)
      sound(
        { pick: 'question', write: 'open', vote: 'select', reveal: 'bong', final: 'confirmation' }[
          room.phase
        ] || 'click',
      );
    window.scrollTo(0, 0);
  }
  if (accepted) delete temp.bluff;
  const key = JSON.stringify({ ...room, now: 0, react: null, joke: '' });
  if (stamp !== key) {
    const el = document.activeElement,
      focus = el?.id,
      position = el?.selectionStart;
    stamp = key;
    render();
    if (prev?.step === room.step && ['draft', 'card', 'target'].includes(focus)) {
      const input = document.getElementById(focus);
      input?.focus({ preventScroll: true });
      if (input && position != null) input.setSelectionRange(position, position);
    }
  }
  showComment();
  if (room.react && room.react.at > lastReact && room.now - room.react.at < 3500) {
    lastReact = room.react.at;
    notice(room.react.name + ' ' + emotions[room.react.i]);
  }
  if (missed) notice('انتهت المرحلة قبل ما يتأكّد الإرسال');
  else if (accepted && prev?.step !== room.step) notice('وصل اختيارك ✓');
  if (prev?.channel === room.channel && prev.host !== room.host)
    notice('المضيف الجديد · ' + (room.players.find((p) => p.id === room.host)?.name || room.host));
  $('#network').hidden = !outgoing;
}
dialog.addEventListener('close', () => {
  if ($('#notice')) document.body.append($('#notice'));
});
function back() {
  room = null;
  stamp = '';
  delete temp.code;
  delete temp.bluff;
  clearOutgoing();
  listen(null);
  dialog.close();
  home();
  $('#network').hidden = true;
}
function report(e) {
  if (room && seatEnded(e)) back();
  sound('error');
  notice(errorText(e));
}
function clearOutgoing() {
  outgoing = null;
  delete temp.outgoing;
}
function reconnect() {
  $('#network').hidden = false;
}
async function sendReaction(i) {
  if (!room || reacting || busy || outgoing) return;
  reacting = true;
  const original = room;
  try {
    const snapshot = await api('react', { code: room.code, step: room.step, token, i });
    // A late reaction must never overwrite a vote or a newer sync.
    if (!busy && original === room) adopt(snapshot);
  } catch (e) {
    if (!busy && original === room) notice(errorText(e));
  } finally {
    reacting = false;
  }
}
async function submitPlay(payload) {
  if (!room || busy) return;
  if (!outgoing) {
    outgoing = { ...turn(), requestId: crypto.randomUUID(), payload };
    temp.outgoing = JSON.stringify(outgoing);
  }
  if (!sameTurn(room, outgoing)) return sync();
  const { code, step, requestId } = outgoing;
  busy = true;
  showSending();
  try {
    const next = await deliver(api, { ...outgoing.payload, token, code, step, requestId }, timeLeft, reconnect);
    // Older servers have no receipt field during a rolling deployment.
    if (!next.receipt && next.players.some((p) => p.id === next.me && p.done) && next.step === step)
      clearOutgoing();
    adopt(next);
  } catch (e) {
    if (temporary(e)) {
      reconnect();
      pending = true;
    } else {
      clearOutgoing();
      report(e);
      pending = true;
    }
  } finally {
    busy = false;
    showSending();
    if (pending) {
      pending = false;
      sync();
    }
  }
}
async function send(op, payload = {}) {
  if (op === 'play') return submitPlay(payload);
  if (op === 'react') return sendReaction(payload.i);
  if (busy) return;
  busy = true;
  try {
    const r = await api(op, { code: room?.code, step: room?.step, token, ...payload });
    if (op === 'leave') back();
    else {
      dialog.close();
      adopt(r);
    }
  } catch (e) {
    report(e);
  } finally {
    busy = false;
    if (pending) {
      pending = false;
      sync();
    }
  }
}
async function sync() {
  const code = room?.code || temp.code;
  if (!code || holdRestore) return;
  if (busy || syncing) {
    pending = true;
    return;
  }
  syncing = true;
  const old = room;
  try {
    const next = await api('sync', { code, token });
    if (!busy && old === room && temp.code === code) {
      adopt(next);
      if (outgoing && timeLeft() > 0) return submitPlay(outgoing.payload);
    }
  } catch (e) {
    if (busy || old !== room || temp.code !== code) return;
    if (seatEnded(e)) {
      back();
      notice(e.message);
    } else reconnect();
  } finally {
    syncing = false;
    if (pending && !busy) {
      pending = false;
      sync();
    }
  }
}
let secTick = -1;
const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const timeLeft = () => Math.max(0, room.end - Date.now() - offset);
function setupClock() {
  const fill = $('#timebar > div');
  if (!room.end || !fill) return;
  const left = timeLeft();
  const ratio = Math.min(1, left / (room.end - room.start));
  if (motion.matches && fill.animate && left > 0) {
    fill.animate([{ transform: 'scaleX(' + ratio + ')' }, { transform: 'scaleX(0)' }], {
      duration: left,
      fill: 'forwards',
      easing: 'linear',
    });
  }
  tick(true);
}
function tick(force = false) {
  if (!room?.end) return;
  const badge = $('#time');
  if (!badge) return;
  const left = timeLeft(),
    s = Math.ceil(left / 1000);
  if (force || s !== secTick) {
    const label = badge.querySelector('bdi');
    label.textContent = s + ' ث';
    const mapTime = $('#mapTime');
    if (mapTime) mapTime.textContent = label.textContent;
    badge.parentElement.parentElement.dataset.urgency = s <= 5 ? 'last' : s <= 10 ? 'soon' : 'calm';
    const fill = $('#timebar > div');
    if (!motion.matches || !fill.animate || !left)
      fill.style.transform = 'scaleX(' + Math.min(1, left / (room.end - room.start)) + ')';
    if (!force && motion.matches && label.animate)
      label.animate(
        [
          { transform: 'translateY(-3px)', opacity: 0.64 },
          { transform: 'translateY(0)', opacity: 1 },
        ],
        { duration: 180, easing: 'ease-out' },
      );
    if (s !== secTick && s <= 3 && s) sound('tick');
    secTick = s;
  }
  if (!left && Date.now() > (timeout || 0)) {
    timeout = Date.now() + 1100;
    sync();
  }
}
async function copy(value) {
  try {
    await navigator.clipboard.writeText(value);
    notice('تم النسخ!');
  } catch {
    popup('انسخ الدعوة', '<input readonly dir="ltr" value="' + h(value) + '">');
    $('dialog input').select();
  }
}
const actions = {
  sound() {
    muted = !muted;
    cache.mute = muted ? 'yes' : 'no';
    if (muted) effects.stop();
    else {
      effects.unlock();
      sound('confirmation');
    }
    soundBtn();
    notice(muted ? 'انكتم الصوت' : 'اشتغل الصوت');
  },
  home() {
    if (room) actions.exit();
    else home();
  },
  avR: () => changeAvatar(av - 1),
  avL: () => changeAvatar(av + 1),
  avatars: () =>
    popup(
      'اختار شخصيتك',
      '<div class="avatars">' +
        Array.from(
          { length: 12 },
          (_, n) => '<button data-do="avatar" data-id="' + n + '">' + pic(n) + '</button>',
        ).join('') +
        '</div>',
    ),
  avatar: (n) => {
    changeAvatar(+n);
    dialog.close();
  },
  profile: () => readName() && profile(username),
  who: profile,
  board: () => board(),
  weekly: () => board(true),
  help,
  join: () => readName() && joinDialog(),
  returnRoom: () => {
    holdRestore = false;
    invite = '';
    history.replaceState(null, '', location.pathname + '?v=10');
    home();
    return sync();
  },
  retry: () => sync(),
  create: () => {
    username = $('#name').value.trim();
    settings(false);
  },
  hideJoke() {
    hiddenComment = lastComment;
    $('#joke').hidden = true;
  },
  pick: (cat) => send('choose', { cat }),
  zoom: () => openVisual(dialog, popup, room.asked),
  edit: () => settings(true),
  close: () => dialog.close(),
  share: () => copy(new URL('?v=10&room=' + room.code, location.href).href),
  code: () => copy(room.code),
  start: () => send('start'),
  resume: () => send('resume'),
  vote: (key) => send('play', { key }),
  skip: () => send('play'),
  next: () => send('next'),
  report: () => send('report'),
  reset: () => send('reset'),
  react: (n) => send('react', { i: +n }),
  exit: () =>
    popup(
      'تطلع من الغرفة؟',
      '<p>إذا بدّك ترجع لنفس المقعد، خلّي الصفحة مفتوحة أو حدّثها.</p><div class="pair">' +
        button('leave', 'خروج', 'log-out', 'purple') +
        button('close', 'إلغاء') +
        '</div>',
    ),
  leave: () => send('leave'),
  kick: (id) =>
    popup(
      'إزالة ' + getName(id) + '؟',
      button('remove', 'إزالة من الغرفة', 'x', 'primary full', 'data-id="' + h(id) + '"'),
    ),
  remove: (target) => send('kick', { target }),
};
// Let quick taps finish the downstroke even when pointerup arrives before paint.
const pressTimers = new WeakMap();
document.addEventListener(
  'pointerdown',
  (e) => {
    const btn = e.target.closest('button:enabled');
    if (!btn || e.button !== 0 || !e.isPrimary) return;
    pressSound(btn);
    clearTimeout(pressTimers.get(btn));
    btn.classList.add('pressing');
    pressTimers.set(
      btn,
      setTimeout(() => btn.classList.remove('pressing'), 85),
    );
  },
  { passive: true },
);
document.addEventListener('click', (e) => {
  const btn = e.target.closest('button:enabled');
  if (!btn) return;
  if (e.detail === 0 || !window.PointerEvent) pressSound(btn);
  const act = btn.dataset.do;
  if (act !== 'who' && act !== 'profile') profileRequest++;
  if (!act) return;
  Promise.resolve()
    .then(() => actions[act](btn.dataset.id))
    .catch(report);
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.type === 'range') $('#' + el.name + 'Val').value = el.value;
  if (el.id === 'name') username = el.value;
  if (el.id === 'code') el.value = roomCode(el.value);
  if (el.id === 'draft') draft = el.value;
  if (el.id === 'boost') boost = el.checked;
  if (room && (el.id === 'draft' || el.id === 'boost'))
    temp.bluff = JSON.stringify({ ...turn(), text: draft, double: boost });
  if (el.id === 'card') detectKey = el.value;
  if (el.id === 'target') detectPlayer = el.value;
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  switch (e.target.id) {
    case 'settings': {
      if (!room) {
        if (f.has('player')) $('#name').value = String(f.get('player')).trim();
        if (!readName()) return;
      }
      const prefs = {
        rounds: +f.get('rounds'),
        write: +f.get('write'),
        vote: +f.get('vote'),
      };
      const submit = e.target.querySelector('button.primary');
      submit.disabled = true;
      const original = submit.innerHTML;
      submit.textContent = room ? 'عم نحفظ…' : 'عم ننشئ الغرفة…';
      send(room ? 'settings' : 'create', { name: username, avatar: av, opts: prefs }).finally(() => {
        submit.disabled = false;
        submit.innerHTML = original;
      });
      break;
    }
    case 'joinForm':
      send('join', { code: roomCode($('#code').value), name: username, avatar: av });
      break;
    case 'bluff':
      send('play', { text: draft, double: boost });
      break;
    case 'detect':
      send('play', { key: $('#card').value, target: $('#target').value });
      break;
  }
});
window.addEventListener('online', sync);
window.addEventListener('offline', () => { if (room) reconnect(); });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    if (!muted) effects.unlock();
    sync();
  }
});
setInterval(tick, 150);
setInterval(sync, local ? 850 : 6500);
home();
if (invite && invite !== temp.code) {
  if (!username) {
    notice('اكتب اسمك لتفوت عالغرفة');
    $('#name').focus();
  }
} else if (temp.code) sync();

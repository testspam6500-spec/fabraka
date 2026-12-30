import { client, local, api, errorText, escapeHtml as h } from '../js/api.js';
import { questionVisual } from '../js/visual.js?v=10';
const $ = (q) => document.querySelector(q),
  tab = $('#tab');
const labels = {
  setup: 'إعدادات اللعبة',
  bank: 'بنك الأسئلة',
  reports: 'البلاغات',
  fun: 'التعليقات',
  people: 'اللاعبون',
  rooms: 'الغرف',
  titles: 'الألقاب',
  log: 'سجل الإدارة',
};
const events = {
  join: 'الدخول',
  fool: 'الخداع',
  victim: 'تصديق الكذبة',
  truth: 'الجواب الصحيح',
  miss: 'كذبة بلا ضحايا',
  detective: 'تحقيق ناجح',
  wrong: 'اتهام خاطئ',
  double: 'الدبل',
  revenge: 'الثأر',
  win: 'الفوز',
};
const scores = {
  correct: 'الجواب الصحيح',
  bluff: 'كل ضحية',
  detect: 'التحقيق الناجح',
  detectUses: 'محاولات المحقق',
  doubleUses: 'محاولات الدبل',
};
const fields = {
  wins: 'الانتصارات',
  played: 'المباريات',
  cups: 'الكؤوس',
  truth: 'الإجابات الصحيحة',
  fooled: 'الكذبات المصدّقة',
};
const phase = {
  lobby: 'انتظار',
  pick: 'اختيار الفئة',
  pause: 'بانتظار لاعب',
  write: 'كتابة',
  vote: 'تصويت',
  detect: 'تحقيق',
  reveal: 'كشف',
  rank: 'ترتيب',
  recycle: 'إعادة أسئلة',
  final: 'منتهية',
  cancel: 'ملغاة',
};
let state,
  page = 'setup',
  qs = [],
  offset = 0,
  keyword = '',
  cat = '',
  event = 'join',
  tm,
  saving = false;
const call = (op, data) => api('admin.' + op, data);
function status(text) {
  $('#status').textContent = text;
  clearTimeout(tm);
  tm = setTimeout(() => ($('#status').textContent = ''), 5400);
}
function fail(e) {
  status(errorText(e));
}
const btn = (text, op, id = '', cl = 'soft') =>
  `<button type="button" class="btn ${cl}" data-op="${op}" data-id="${h(id)}">${text}</button>`;
const check = (n, t, v) =>
  `<label><input type="checkbox" name="${n}" ${v ? 'checked' : ''}> ${h(t)}</label>`;
const num = (n, t, v, max = 99999) =>
  `<label>${t}<input required type="number" name="${n}" value="${v}" min="0" max="${max}"></label>`;
const input = (n, t, v = '', required = true) =>
  `<label>${t}<input name="${n}" value="${h(v)}" ${required ? 'required' : ''}></label>`;
const options = (obj, value) =>
  Object.entries(obj)
    .map(
      ([k, v]) =>
        '<option value="' + h(k) + '" ' + (k === value ? 'selected' : '') + '>' + h(v) + '</option>',
    )
    .join('');
const save = '<button class="btn primary">حفظ</button>';
const form = (name, html) => '<form data-form="' + name + '">' + html + save + '</form>';
let maps;
function preview(form) {
  const { cat, text, type, visual } = form.elements;
  const geo = cat.value === 'geo';
  const pin = geo ? visual.value : form.dataset.original;
  visual.disabled = !geo;
  visual.parentElement.hidden = !geo;
  const map = maps?.find((m) => m.visual === pin);
  const country = geo && map?.type === 'دولة' && type.value.trim() === 'دولة';
  form.querySelector('.questionPreview').innerHTML = '<small>معاينة للاعبين</small><p>' +
    h(country ? 'شو اسم الدولة الملوّنة بالأصفر؟' : text.value || 'اكتب السؤال') + '</p>' +
    questionVisual({ cat: cat.value, visual: pin, type: type.value.trim() }, true) +
    (map ? '<small>الخريطة المختارة · ' + h(map.a) + ' · ' + h(map.type) + '</small>' : '');
}
function edit(q = {}) {
  const choices = (maps || []).map((m) =>
    '<option value="' + h(m.visual) + '" ' + (m.visual === q.visual ? 'selected' : '') + '>' +
    h(m.type) + ' · ' + h(m.a) + '</option>').join('');
  return form(
    'question',
    `<input type="hidden" name="id" value="${h(q.id)}"><select name="cat" aria-label="الفئة">${options(state.topics, q.cat || cat)}</select>
 ${input('text', 'السؤال', q.text)}<div class="fields">${input('a', 'الحقيقة', q.a)}${input('type', 'نوع الجواب', q.type)}</div>
 ${input('aliases', 'أجوبة مقبولة إضافية مفصولة بـ |', q.aliases?.join('|'), false)}${input('fact', 'معلومة بعد الكشف', q.fact, false)}
 <label>الخريطة<select name="visual"><option value="">بدون خريطة</option>${choices}</select></label>
 <div class="questionPreview" data-original="${h(q.visual)}" data-answer="${h(q.a)}"></div>`,
  );
}
function preparePreviews() {
  for (const el of tab.querySelectorAll('form[data-form="question"]')) {
    const box = el.querySelector('.questionPreview');
    el.dataset.original = box.dataset.original;
    preview(el);
  }
}
async function show() {
  const { c, players, rooms, topics, log } = state;
  $('.bar').innerHTML = Object.entries(labels)
    .map(([k, v]) => btn(v, 'tab', k, page === k ? 'purple' : 'soft'))
    .join('');
  $('.totals').innerHTML = Object.entries({
    سؤال: state.total,
    'لاعب مسجّل': players.length,
    'غرفة خلال ٢٤ ساعة': rooms.length,
    'مباراة مكتملة': state.matches,
  })
    .map(([k, v]) => '<div><strong>' + v + '</strong>' + k + '</div>')
    .join('');
  if (page === 'setup') {
    tab.innerHTML = form(
      'config',
      `<div class="master">${check('on', 'التعليقات الساخرة بكل الغرف', c.on)}</div>
   <p>إطفاء الزر وحفظ الإعدادات بيوقف كل التعليقات حتى بالمباريات الحالية.</p>
   <div class="fields">${check('royal', 'تعليقات مالك', c.royal)}${check('entry', 'تعليقات الدخول', c.entry)}${check('revenge', 'تعليقات الثأر', c.revenge)}${num('rate', 'التعليقات العادية %', c.rate, 100)}${num('special', 'تعليقات مالك عند حدث يخصّه %', c.special, 100)}</div>
   <h3>النقاط والقدرات للمباريات الجديدة</h3>
   <div class="master">${check('powers', 'تفعيل المحقّق والدبل', c.powers)}</div>
   <p>عدد المحاولات للمباراة كاملة. حط صفر لإيقاف قدرة لحالها. كتابة الحقيقة مع الدبل بتستهلك المحاولة وبتعطي صفر عالجواب.</p><div class="fields">${Object.entries(
     scores,
   )
     .map(([k, v]) => num(k, v, c[k], 10))
     .join('')}</div>
   <h3>الفئات المتاحة للاختيار داخل المباراة</h3><p>بتنطبق تغييرات الفئات والقدرات على المباريات اللي بتبدأ بعد الحفظ.</p><div class="fields">${Object.entries(
     topics,
   )
     .map(([k, v]) => check(k, v, !c.disabled.includes(k)))
     .join('')}</div>`,
    );
  } else if (page === 'bank') {
    maps ??= await call('maps');
    const result = await call('search', { offset, query: keyword, cat });
    if (page !== 'bank') return;
    qs = result;
    tab.innerHTML = `<details><summary>إضافة سؤال</summary>${edit()}</details>
   <details><summary>استيراد دفعة JSON</summary>${form('import', '<p>حتى ١٠٠ سؤال. مثال</p><code dir="ltr">' + h(JSON.stringify([{ cat: 'food', text: 'شو السؤال؟', a: 'جواب', type: 'مكوّن' }])) + '</code><textarea name="entries" rows="5" required></textarea>')}</details>
   <form data-form="find" class="tools"><input name="query" placeholder="بحث بالسؤال أو الجواب" value="${h(keyword)}"><select name="cat"><option value="">كل الفئات</option>${options(topics, cat)}</select><button class="btn purple">بحث</button></form>
   ${qs.map((q, j) => '<div class="row"><span>' + h(q.text) + '<br><small>' + h(topics[q.cat]) + ' · ' + h(q.a) + '</small></span>' + btn('تعديل', 'edit', j) + btn('حذف', 'delete', j) + '</div><div id="q' + j + '"></div>').join('') || '<p>ما في نتائج</p>'}
   <div class="tools">${offset ? btn('السابق', 'prev') : ''}${qs.length === 30 ? btn('التالي', 'next') : ''}</div>`;
    preparePreviews();
  } else if (page === 'reports') {
    maps ??= await call('maps');
    if (page !== 'reports') return;
    qs = state.reports;
    tab.innerHTML =
      qs
        .map(
          (q, j) =>
            '<div class="row"><span>' +
            h(q.text) +
            '<br><small>' +
            h(q.a) +
            ' · البلاغات ' +
            q.count +
            '</small></span>' +
            btn('تعديل', 'edit', j) +
            btn('تمت المراجعة', 'resolve', q.id) +
            '</div><div id="q' +
            j +
            '"></div>',
        )
        .join('') || 'ما في بلاغات معلّقة.';
  } else if (page === 'fun') {
    const lines = [
      ...state.jokes[event],
      ...c.extra.filter((x) => x.event === event).map((x) => x.line),
    ].filter((x) => !c.hidden.includes(x));
    tab.innerHTML =
      '<p>رمز # بيتبدّل باسم اللاعب، و @ باسم الخصم بتعليقات الثأر.</p><select id="events">' +
      options(events, event) +
      '</select>' +
      form('joke', input('line', 'تعليق جديد')) +
      lines
        .map(
          (t) =>
            '<div class="row"><span>' +
            h(t) +
            '</span>' +
            btn('تعديل', 'rewrite', t) +
            btn('إزالة', 'hide', t) +
            '</div>',
        )
        .join('');
  } else if (page === 'rooms') {
    tab.innerHTML =
      rooms
        .map(
          (r) =>
            '<div class="row"><b>' +
            r.code +
            '</b><span>' +
            h(r.host) +
            ' · ' +
            r.size +
            ' لاعبين · ' +
            h(phase[r.phase]) +
            '</span>' +
            btn('إغلاق', 'close', r.code) +
            '</div>',
        )
        .join('') || 'ما في غرف';
  } else if (page === 'people') {
    tab.innerHTML =
      players
        .map(
          (p) =>
            `<details><summary>${h(p.name)} · ${p.cups} 🏆 ${c.blocked.includes(p.id) ? ' · محظور' : ''}</summary>${form('person', '<input type="hidden" name="id" value="' + h(p.id) + '">' + input('name', 'الاسم', p.name) + '<div class="fields">' + num('cups', 'الكؤوس', p.cups) + num('played', 'المباريات', p.played) + num('wins', 'الفوز', p.wins) + '</div>' + check('blocked', 'حظر الاسم', c.blocked.includes(p.id)))}</details>`,
        )
        .join('') || 'بيظهر اللاعبون بعد أول مباراة كاملة.';
  } else if (page === 'titles') {
    tab.innerHTML =
      '<h3>الألقاب الأساسية</h3>' +
      state.c.titles
        .map((x, n) =>
          form(
            'baseTitle',
            '<input type="hidden" name="index" value="' +
              n +
              '"><div class="fields">' +
              input('title', 'اللقب', x.title) +
              num('count', fields[x.field], x.count) +
              '</div>',
          ),
        )
        .join('') +
      '<p>صاحب الفخامة خاص بمالك.</p><h3>ألقاب إضافية</h3>' +
      c.customTitles
        .map(
          (x, n) =>
            '<div class="row">' +
            h(x.title) +
            ' · ' +
            x.count +
            ' ' +
            fields[x.field] +
            btn('إزالة', 'untitle', n) +
            '</div>',
        )
        .join('') +
      form(
        'title',
        input('title', 'اسم اللقب') +
          '<select name="field">' +
          options(fields) +
          '</select>' +
          num('count', 'العدد المطلوب', 10),
      );
  } else {
    tab.innerHTML =
      log
        .map(
          (x) =>
            '<div class="row"><span>' +
            h(
              {
                resolve: 'مراجعة بلاغ',
                question: 'تحرير سؤال',
                delete: 'حذف سؤال',
                close: 'إغلاق غرفة',
                person: 'تعديل لاعب',
                config: 'تعديل الإعدادات',
                title: 'لقب جديد',
                untitle: 'إزالة لقب',
                baseTitle: 'تعديل لقب',
                import: 'استيراد أسئلة',
                joke: 'تحرير تعليق',
              }[x.op] || x.op,
            ) +
            ' ' +
            h(x.target) +
            '</span><small>' +
            new Date(x.at).toLocaleString('ar') +
            '</small></div>',
        )
        .join('') || 'سجل العمليات فارغ.';
  }
}
async function load() {
  state = await call('overview');
  $('#access').hidden = true;
  $('#console').hidden = false;
  await show();
}
async function update(op, payload) {
  if (saving) return;
  saving = true;
  try {
    await call(op, payload);
    await load();
    status('انحفظ التعديل');
  } finally {
    saving = false;
  }
}
async function click(e) {
  const b = e.target.closest('[data-op]');
  if (!b) return;
  const { op, id } = b.dataset;
  if (op === 'tab') {
    page = id;
    return show();
  }
  if (op === 'resolve') return update('resolve', { id });
  if (op === 'edit') {
    $('#q' + id).innerHTML = edit(qs[id]);
    preparePreviews();
    return;
  }
  if (op === 'delete' && confirm('متأكد من حذف السؤال؟')) return update(op, { id: qs[id].id });
  if (op === 'close' && confirm('إنهاء الغرفة وإخراج الجميع؟')) return update(op, { code: id });
  if (op === 'hide' && confirm('إزالة التعليق؟')) return update('joke', { event, remove: id });
  if (op === 'rewrite') {
    const line = prompt('التعليق الجديد', id);
    if (line && line !== id) return update('joke', { event, line, remove: id });
  }
  if (op === 'untitle' && confirm('إزالة اللقب؟')) return update(op, { index: +id });
  if (op === 'next' || op === 'prev') {
    offset += op === 'next' ? 30 : -30;
    await show();
    window.scrollTo(0, 0);
  }
}
async function submit(e) {
  e.preventDefault();
  const f = new FormData(e.target),
    o = Object.fromEntries(f),
    op = e.target.dataset.form;
  if (op === 'find') {
    keyword = o.query;
    cat = o.cat;
    offset = 0;
    return show();
  }
  if (op === 'config') {
    const settings = { disabled: Object.keys(state.topics).filter((k) => !f.has(k)) };
    for (const k of ['on', 'powers', 'royal', 'entry', 'revenge']) settings[k] = f.has(k);
    for (const k of ['rate', 'special', ...Object.keys(scores)]) settings[k] = +o[k];
    return update(op, { settings });
  }
  if (op === 'question') {
    const box = e.target.querySelector('.questionPreview');
    const previous = box.dataset.original;
    if (o.cat === 'geo' && previous && !o.visual)
      return status('اختار الخريطة المناسبة قبل الحفظ');
    if ((previous?.startsWith('m') || o.visual) &&
        (previous !== o.visual || box.dataset.answer !== o.a.trim())) {
      const selected = maps.find((m) => m.visual === o.visual);
      if (!confirm(selected
        ? 'الجواب «' + o.a.trim() + '» والخريطة المعروضة «' + selected.a + '». راجعت التطابق؟'
        : 'تغيير الفئة رح يشيل الخريطة من السؤال. متأكد؟')) return;
      o.confirmMap = true;
    }
    return update(op, {
      q: {
        ...o,
        aliases: o.aliases
          .split('|')
          .map((x) => x.trim())
          .filter(Boolean),
      },
    });
  }
  if (op === 'import') return update(op, { entries: JSON.parse(o.entries) });
  if (op === 'joke') return update(op, { event, line: o.line });
  if (op === 'person') {
    if (confirm('تأكيد تعديل سجل اللاعب؟'))
      return update(op, {
        ...o,
        blocked: f.has('blocked'),
        cups: +o.cups,
        played: +o.played,
        wins: +o.wins,
      });
    return;
  }
  return update(op, { ...o, count: +o.count, index: +o.index });
}
document.onclick = (e) => click(e).catch(fail);
document.onsubmit = (e) => submit(e).catch(fail);
document.addEventListener('input', (e) => {
  if (e.target.form?.dataset.form === 'question') preview(e.target.form);
});
document.onchange = (e) => {
  if (e.target.id === 'events') {
    event = e.target.value;
    show().catch(fail);
  }
};
$('#logout').onclick = async () => {
  await client.auth.signOut();
  location.reload();
};
$('#refresh').onclick = () => location.reload();
async function start() {
  if (!local && !client) {
    $('#access').textContent = 'اربط الموقع بـ Supabase أولاً حسب الدليل.';
    return;
  }
  if (client) {
    const { data } = await client.auth.getSession();
    if (!data.session) {
      $('#access').innerHTML =
        '<p>الدخول مخصّص لمدير فبركة.</p><button class="btn primary" id="github">دخول عبر GitHub</button>';
      $('#github').onclick = async () => {
        const { error } = await client.auth.signInWithOAuth({
          provider: 'github',
          options: { redirectTo: new URL('./', location.href).href },
        });
        if (error) fail(error);
      };
      return;
    }
    $('#logout').hidden = false;
  } else document.querySelector('h2').textContent += ' · تجربة محلية';
  await load();
}
start().catch((e) => ($('#access').textContent = errorText(e)));

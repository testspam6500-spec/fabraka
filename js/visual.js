import { pins } from './pins.js';

const clamp = (x, min, max) => Math.max(min, Math.min(x, max));
const center = (point, span, total) =>
  span >= total ? total / 2 : clamp(point, span / 2, total - span / 2);

export function questionVisual(q, preview = false) {
  if (!q?.visual || !/^[md]\d+$/.test(q.visual)) return '';
  const assets = preview ? '../assets/' : 'assets/';
  const map = q.cat === 'geo';
  const pin = pins[q.visual];
  const country = map && q.type === 'دولة' && !pin;
  const locator = country
    ? '<svg class="locator" viewBox="0 0 380 190" aria-hidden="true">' +
      '<use width="380" height="190" href="' + assets + 'locator.svg?v=1#' + q.visual + '"/></svg>'
    : '';
  const label = map
    ? pin
      ? 'الدبوس يحدّد موقعاً على الخريطة'
      : 'الدولة بالأصفر، والنقطة عخريطة العالم بتبيّن موقعها التقريبي'
    : 'رسم توضيحي للسؤال';
  const left = clamp((pin?.[0] ?? 200) - 170, 0, 60);
  const tip = pin
    ? '<circle cx="' +
      pin[0] +
      '" cy="' +
      pin[1] +
      '" r="3.8" stroke="#fff" stroke-width="1.4" fill="#d92054"/>'
    : '';
  return (
    (preview ? '<div' : '<button type="button" data-do="zoom" aria-label="' + (map ? 'تكبير الخريطة' : 'تكبير الصورة') + '"') +
    ' class="visual' + (country ? ' countryMap' : '') + '">' +
    '<svg viewBox="' +
    left +
    ' 0 340 184" role="img" aria-label="' +
    label +
    '"><use width="400" height="184" href="' + assets + 'atlas.svg?v=4#' +
    q.visual +
    '"/>' +
    tip +
    '</svg>' + locator + (preview ? '</div>' : '<span aria-hidden="true">⤢</span></button>')
  );
}

// Change the vector viewport, not the page zoom, to keep labels and controls fixed.
export function openVisual(dialog, popup, question) {
  const original = document.querySelector('.visual svg:not(.locator)');
  if (!original) return;
  const svg = original.cloneNode(true);
  popup(
    question.cat === 'geo' ? 'الخريطة' : 'الصورة',
    '<div class="zoomed" tabindex="0" aria-label="اسحب لتحريك الصورة"></div>' +
      '<div class="zoomTools" dir="ltr"><button type="button" aria-label="تصغير">−</button><button type="button" dir="rtl">عرض الكل</button><button type="button" aria-label="تكبير">+</button></div>',
  );
  const area = dialog.querySelector('.zoomed');
  const [less, reset, more] = dialog.querySelectorAll('.zoomTools button');
  area.append(svg);
  const locator = document.querySelector('.visual .locator')?.cloneNode(true);
  if (locator) area.append(locator);
  const seconds = document.createElement('strong');
  seconds.id = 'mapTime';
  seconds.textContent = document.querySelector('#time bdi')?.textContent || '';
  dialog.querySelector('.dialogTop h2').after(seconds);
  const [fx, fy] = pins[question.visual] || [200, 92];
  let x = fx,
    y = fy,
    zoom = locator ? 400 / 340 : area.clientHeight > area.clientWidth ? 2.2 : 1.3;
  let unit, width, height;
  const pointers = new Map();

  function paint() {
    width = area.clientWidth;
    height = area.clientHeight;
    if (!width || !height) return;
    unit = Math.min(width / 400, height / 184) * zoom;
    const w = width / unit,
      h = height / unit;
    x = center(x, w, 400);
    y = center(y, h, 184);
    svg.setAttribute('viewBox', [x - w / 2, y - h / 2, w, h].join(' '));
    less.disabled = zoom <= 1;
    more.disabled = zoom >= 6;
    area.style.cursor = zoom <= 1 ? 'default' : pointers.size ? 'grabbing' : 'grab';
  }
  const scale = (factor) => {
    if (zoom <= 1) {
      x = fx;
      y = fy;
    }
    zoom = clamp(zoom * factor, 1, 6);
    paint();
  };
  less.onclick = () => scale(1 / 1.45);
  more.onclick = () => scale(1.45);
  reset.onclick = () => {
    zoom = 1;
    paint();
  };
  area.onwheel = (e) => {
    e.preventDefault();
    scale(e.deltaY > 0 ? 1 / 1.18 : 1.18);
  };
  area.onpointerdown = (e) => {
    if (e.button !== 0) return;
    area.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
  };
  function gesture() {
    const [a, b] = pointers.values();
    return b
      ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])]
      : [a[0], a[1], 0];
  }
  area.onpointermove = (e) => {
    if (!pointers.has(e.pointerId) || !unit) return;
    const [oldX, oldY, oldGap] = gesture();
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    const [newX, newY, newGap] = gesture();
    const bounds = area.getBoundingClientRect();
    const cx = bounds.left + width / 2,
      cy = bounds.top + height / 2;
    const prior = zoom;
    if (oldGap > 1) zoom = clamp((zoom * newGap) / oldGap, 1, 6);
    x += (oldX - cx - ((newX - cx) * prior) / zoom) / unit;
    y += (oldY - cy - ((newY - cy) * prior) / zoom) / unit;
    paint();
  };
  area.onpointerup =
    area.onpointercancel =
    area.onlostpointercapture =
      (e) => {
        pointers.delete(e.pointerId);
        paint();
      };
  area.onkeydown = (e) => {
    if (e.key === '+') return scale(1.45);
    if (e.key === '-') return scale(1 / 1.45);
    const movement = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!movement) return;
    e.preventDefault();
    x += (movement[0] * 38) / unit;
    y += (movement[1] * 38) / unit;
    paint();
  };
  const observer = new ResizeObserver(paint);
  observer.observe(area);
  dialog.addEventListener('close', () => observer.disconnect(), { once: true });
  paint();
}

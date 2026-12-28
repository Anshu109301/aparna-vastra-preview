// Shop front behaviour. Every page still shows its content without this file.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
// Empty on the live site. On the GitHub Pages preview the shop sits in a folder.
const BASE = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const money = (n) => '₹' + n.toLocaleString('en-IN');
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
async function api(path, body) {
  let r;
  try { r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new Error('No internet connection. Please try again.'); }
  const d = r.status === 204 ? null : await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'Something went wrong. Please try again.'), { status: r.status });
  return d;
}

let bag = store.get('bag', []);
let saved = store.get('saved', []);
function paint() {
  for (const [k, n] of [['bag', bag.reduce((a, i) => a + i.qty, 0)], ['saved', saved.length]]) { const b = $(`[data-count=${k}]`); b.textContent = n; b.hidden = !n; }
  for (const b of $$('[data-save]')) b.setAttribute('aria-pressed', saved.includes(+b.dataset.save));
}
const keepBag = () => { store.set('bag', bag); paint(); };
let toastTimer;
function toast(msg, href, label) {
  $('.toast')?.remove();
  const t = el('div', { className: 'toast' }, msg);
  t.setAttribute('role', 'status');
  if (href) t.append(el('a', { href, textContent: label }));
  document.body.append(t);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.remove(), 4500);
}
const showErr = (form, msg) => { const e = $('.err', form); e.textContent = msg; e.hidden = !msg; };

document.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.save) { const id = +d.save; saved = saved.includes(id) ? saved.filter((x) => x !== id) : [id, ...saved].slice(0, 60); store.set('saved', saved); paint(); }
  if ('filters' in d) { const open = $('.fpanel').classList.toggle('open'); b.setAttribute('aria-expanded', open); }
  if (d.open) $('#' + d.open).showModal();
  if ('close' in d) b.closest('dialog').close();
  if (d.slide) { const s = $('.slides'); s.scrollTo({ left: s.clientWidth * +d.slide, behavior: 'smooth' }); }
  if (d.share) {
    const url = location.origin + location.pathname + '?utm_source=whatsapp';
    if (navigator.share) navigator.share({ title: d.share, url }).catch(() => {});
    else { try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { prompt('Copy this link', url); } }
  }
});
for (const d of $$('dialog')) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });

$('.slides')?.addEventListener('scroll', (e) => {
  const i = Math.round(e.target.scrollLeft / e.target.clientWidth);
  $$('.dots button').forEach((b, n) => (n === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
}, { passive: true });
$('.sort select')?.addEventListener('change', (e) => e.target.form.requestSubmit());
$('#filters')?.addEventListener('submit', (e) => { e.preventDefault(); const q = new URLSearchParams([...new FormData(e.target)].filter(([, v]) => v)); if (q.get('sort') === 'new') q.delete('sort'); location.href = BASE + '/shop?' + q; });

const chosen = () => $('#buy input[name=variant]:checked');
$('#buy')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const v = chosen();
  if (!v) return showErr(e.target, 'Choose a size first.');
  showErr(e.target, '');
  const id = +v.value, had = bag.find((i) => i.variant_id === id);
  if (had && had.qty >= +v.dataset.stock) return toast('That is all we have in this size.', BASE + '/bag', 'Open bag');
  if (had) had.qty++; else bag.push({ variant_id: id, qty: 1 });
  keepBag(); toast('Added to your bag', BASE + '/bag', 'Open bag');
  api('/api/added', { product_id: +$('[data-product]').dataset.product }).catch(() => {});
});
$('#buy')?.addEventListener('change', (e) => showErr(e.currentTarget, ''));

const me = store.get('me', {});
for (const f of $$('#checkout, #enquiry')) for (const [k, v] of Object.entries(me)) if (f.elements[k] && v) f.elements[k].value = v;
const remember = (f) => { for (const k of ['name', 'phone', 'address', 'pincode', 'city', 'state']) if (f.elements[k]?.value) me[k] = f.elements[k].value; store.set('me', me); };

$('#enquiry')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, b = $('button', f); b.disabled = true; showErr(f, '');
  try {
    const { url } = await api('/api/enquiries', { ...Object.fromEntries(new FormData(f)), product_id: +$('[data-product]').dataset.product, size: chosen()?.dataset.size ?? '' });
    remember(f); location.href = url;
  } catch (x) { showErr(f, x.message); }
  b.disabled = false;
});

/* Bag and checkout */
const box = $('#bag'), form = $('#checkout');
let rows = [], total = 0;
const method = () => form.elements.payment_method?.value ?? $('input[name=payment_method]:checked', form)?.value;
async function openBag() {
  if (!bag.length) return emptyBag();
  try { rows = await api('/api/bag', { items: bag }); } catch (e) { box.replaceChildren(el('p', { className: 'err', textContent: e.message }), el('button', { className: 'btn', textContent: 'Try again', onclick: openBag })); return; }
  let changed = rows.length !== bag.length;
  for (const r of rows) if (r.stock && r.qty > r.stock) { r.qty = r.stock; changed = true; }
  bag = rows.map(({ variant_id, qty }) => ({ variant_id, qty })); keepBag();
  if (changed) toast('We updated your bag to match what is in stock.');
  drawBag();
}
function emptyBag() {
  form.hidden = true;
  box.replaceChildren(el('div', { className: 'empty' }, el('h2', { textContent: 'Nothing here yet' }), el('p', { textContent: 'Pieces you add will wait here for you.' }), el('a', { className: 'btn', href: BASE + '/shop', textContent: 'See the collection' })));
}
function drawBag() {
  if (!rows.length) return emptyBag();
  const set = (r, q) => { if (q < 1) rows = rows.filter((x) => x !== r); else r.qty = q; bag = rows.map(({ variant_id, qty }) => ({ variant_id, qty })); keepBag(); drawBag(); };
  const live = rows.filter((r) => r.stock), sub = live.reduce((a, r) => a + r.qty * r.price, 0), mrp = live.reduce((a, r) => a + r.qty * r.mrp, 0);
  const free = +box.dataset.free, fee = method() === 'pickup' || (free && sub >= free) ? 0 : +box.dataset.fee;
  total = sub + fee;
  const line = (r) => el('div', { className: 'line-i' }, el('img', { src: r.image, alt: '' }), el('div', {},
    el('a', { href: BASE + '/p/' + r.slug, textContent: r.name }), el('p', { textContent: `Size ${r.size}` }), el('p', { textContent: money(r.price) }),
    r.stock ? el('div', { className: 'row' }, el('div', { className: 'qty' },
      Object.assign(el('button', { type: 'button', textContent: '−', onclick: () => set(r, r.qty - 1) }), { ariaLabel: `One less ${r.name}` }), el('output', { textContent: r.qty }),
      Object.assign(el('button', { type: 'button', textContent: '+', disabled: r.qty >= Math.min(r.stock, 20), onclick: () => set(r, r.qty + 1) }), { ariaLabel: `One more ${r.name}` })), el('button', { type: 'button', className: 'link', textContent: 'Remove', onclick: () => set(r, 0) }))
      : el('p', { className: 'err' }, 'Sold out. ', el('button', { type: 'button', className: 'link', textContent: 'Remove', onclick: () => set(r, 0) }))));
  const pair = (k, v, c = '') => el('div', { className: c }, el('dt', { textContent: k }), el('dd', { textContent: v }));
  box.replaceChildren(...rows.map(line), el('dl', { className: 'sum' }, ...(mrp > sub ? [pair('Total MRP', money(mrp)), pair('Discount', '− ' + money(mrp - sub))] : [pair('Items', money(sub))]), pair('Delivery', fee ? money(fee) : 'Free'), pair('Total', money(total), 'tot')));
  if (free && fee) box.append(el('p', { className: 'fine', textContent: `Add ${money(free - sub)} more for free delivery.` }));
  form.hidden = !live.length || live.length !== rows.length;
  $('#addr').hidden = method() === 'pickup';
  $('.big', form).textContent = `Place order, ${money(total)}`;
}
if (box) {
  openBag();
  form.addEventListener('change', (e) => { if (e.target.name === 'payment_method') drawBag(); });
  form.addEventListener('input', (e) => e.target.removeAttribute('aria-invalid'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); showErr(form, '');
    const bad = $$('[required]', form).find((i) => i.offsetParent && !i.value.trim());
    if (bad) { bad.setAttribute('aria-invalid', 'true'); bad.focus(); return showErr(form, `Please fill in: ${bad.closest('label').firstChild.textContent.toLowerCase()}.`); }
    const b = $('.big', form); b.disabled = true;
    // Kept until the order succeeds, so tapping twice or losing signal cannot order twice.
    let token = sessionStorage.getItem('order'); const shape = JSON.stringify([bag, method()]);
    if (!token || sessionStorage.getItem('shape') !== shape) { token = [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, '0')).join(''); sessionStorage.setItem('order', token); sessionStorage.setItem('shape', shape); }
    try {
      const { url } = await api('/api/orders', { ...Object.fromEntries(new FormData(form)), payment_method: method(), items: bag, expected_total: total, token });
      remember(form); bag = []; keepBag(); sessionStorage.removeItem('order'); location.href = url;
    } catch (x) { showErr(form, x.message); if (x.status === 409) openBag(); b.disabled = false; }
  });
}

const sv = $('#saved');
if (sv) {
  const html = saved.length ? await fetch('/api/saved?ids=' + saved.join(',')).then((r) => r.text()).catch(() => '') : '';
  if (html) sv.innerHTML = html;
  else sv.replaceChildren(el('div', { className: 'empty' }, el('h2', { textContent: 'Nothing saved yet' }), el('p', { textContent: 'Tap the heart on any piece to keep it here.' }), el('a', { className: 'btn', href: BASE + '/shop', textContent: 'See the collection' })));
}
paint();

// Owner's panel. Plain modules, no build step.
class Raw { constructor(s) { this.s = s; } }
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const put = (v) => (v instanceof Raw ? v.s : Array.isArray(v) ? v.map(put).join('') : v == null || v === false ? '' : esc(v));
/** Everything placed in the template is escaped unless it came from h`` itself. */
const h = (s, ...v) => new Raw(s.reduce((a, x, i) => a + put(v[i - 1]) + x));
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
/** The site's address, including the folder it sits in on the GitHub Pages preview. */
const SITE = new URL('..', import.meta.url).href.replace(/\/$/, '');
const money = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
const img = (r) => (!r ? '/mark.svg' : r.startsWith('/') ? r : `/img/${r}_t.jpg`);
const num = (id) => 'AV' + (1000 + id);
const when = (t) => new Date(t).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const wa = (phone, text) => `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;
const icon = (d) => h`<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const IC = { home: 'M4 20V10M10 20V4M16 20v-7M21 20H3', orders: 'M5 8h14l1 13H4L5 8zM9 8V6a3 3 0 0 1 6 0v2', products: 'M12 6a2 2 0 1 1 2-2c0 1.500-2 1.500-2 3.500L3 15h18l-9-7.500M6 15v6h12v-6', ask: 'M4 5h16v11H9l-5 4z', settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', camera: 'M4 8h4l2-3h4l2 3h4v11H4zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z' };

async function api(path, method = 'GET', body) {
  const form = body instanceof FormData;
  let r;
  try { r = await fetch('/api/admin' + path, { method, headers: { 'x-av': '1', ...(body && !form ? { 'content-type': 'application/json' } : {}) }, body: form ? body : body && JSON.stringify(body) }); }
  catch { throw new Error('No internet connection. Please try again.'); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/login') { loginView(); throw new Error('Please sign in.'); }
  if (!r.ok) throw new Error(d.error || 'Something went wrong. Please try again.');
  return d;
}
let toastT;
function toast(m, bad) { $('.toast')?.remove(); const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.setAttribute('role', bad ? 'alert' : 'status'); t.textContent = m; document.body.append(t); clearTimeout(toastT); toastT = setTimeout(() => t.remove(), bad ? 6000 : 3000); }
/** Runs a save: blocks double taps and shows any error. */
async function run(btn, fn) { if (btn?.disabled) return; if (btn) btn.disabled = true; try { return await fn(); } catch (e) { toast(e.message, true); } finally { if (btn) btn.disabled = false; } }

/* Shell and routes */
const TABS = [['home', 'Dashboard', IC.home], ['orders', 'Orders', IC.orders], ['products', 'Products', IC.products], ['enquiries', 'Enquiries', IC.ask], ['settings', 'Settings', IC.settings]];
const PARENT = { site: 'home', order: 'orders', sale: 'orders', product: 'products' };
let settings = null, pulse = null, seq = 0, dirty = false;

function loginView() {
  settings = null; dirty = false; seq++;
  $('#app').innerHTML = put(h`<form class="login"><img src="/logo-h.svg" alt="Aparna Vastra"><h1>Shop panel</h1><label>Password<input type="password" name="password" autocomplete="current-password" required></label><p class="err" role="alert" hidden></p><button class="btn">Sign in</button></form>`);
  $('form').onsubmit = async (e) => {
    e.preventDefault(); const b = $('button'), er = $('.err'); b.disabled = true;
    try { await api('/login', 'POST', { password: e.target.password.value }); await start(); } catch (x) { er.textContent = x.message; er.hidden = false; b.disabled = false; }
  };
}
async function start() {
  settings = await api('/settings');
  $('#app').innerHTML = put(h`<nav class="tabs" aria-label="Main"><img src="/logo-h.svg" alt="">${TABS.map(([k, l, i]) => h`<a href="#${k}" data-tab="${k}">${icon(i)}<span>${l}</span><b data-badge="${k}" hidden></b></a>`)}</nav><main id="view" tabindex="-1"></main>`);
  await route(); beat();
}
async function route() {
  if (!settings) return;
  const [name, arg] = (location.hash.slice(1) || 'home').split('/');
  const view = VIEWS[name] ?? VIEWS.home, tab = PARENT[name] ?? name;
  for (const a of $$('[data-tab]')) a.dataset.tab === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  const mine = ++seq; dirty = false;
  const box = $('#view'); box.innerHTML = '<p class="wait">Loading…</p>'; scrollTo(0, 0);
  try { await view(box, arg, () => mine === seq); }
  catch (e) { if (mine === seq && settings) { box.innerHTML = put(h`<div class="none"><p>${e.message}</p><button class="btn">Try again</button></div>`); $('button', box).onclick = route; } }
}
let here = location.hash;
addEventListener('hashchange', () => {
  if (location.hash === here) return;
  if (dirty && !confirm('Leave without saving?')) { history.replaceState(null, '', here); return; }
  here = location.hash; route();
});
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

/** Watches for new orders and enquiries while the panel is open. */
async function beat() {
  if (!settings || document.hidden) return;
  try {
    const p = await api('/pulse');
    for (const [k, n] of [['orders', p.orders], ['enquiries', p.enquiries]]) { const b = $(`[data-badge=${k}]`); if (b) { b.textContent = n; b.hidden = !n; } }
    document.title = (p.orders + p.enquiries ? `(${p.orders + p.enquiries}) ` : '') + 'Shop panel | Aparna Vastra';
    if (pulse && (p.last_order > pulse.last_order || p.last_enquiry > pulse.last_enquiry)) {
      const order = p.last_order > pulse.last_order;
      toast(order ? 'New order received' : 'New enquiry received'); navigator.vibrate?.([200, 100, 200]);
      if (['#orders', '#enquiries'].includes(location.hash)) route();
    }
    pulse = p;
  } catch { /* tries again on the next beat */ }
}
setInterval(beat, 30_000);
document.addEventListener('visibilitychange', beat);

/* Charts */
const short = (n) => (n >= 1e5 ? +(n / 1e5).toFixed(1) + 'L' : n >= 1000 ? +(n / 1000).toFixed(1) + 'k' : String(n));
const dayName = (d, o = { day: 'numeric', month: 'short' }) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { timeZone: 'UTC', ...o });
function bucket(daily, key) {
  if (daily.length <= 31) return daily.map((d) => ({ label: dayName(d.date), n: d[key] ?? 0 }));
  if (daily.length <= 92) { const out = []; for (let i = daily.length; i > 0; i -= 7) { const w = daily.slice(Math.max(0, i - 7), i); out.unshift({ label: `${dayName(w[0].date)} to ${dayName(w.at(-1).date)}`, n: w.reduce((a, d) => a + (d[key] ?? 0), 0) }); } return out; }
  const by = new Map(); for (const d of daily) { const m = dayName(d.date, { month: 'short', year: 'numeric' }); by.set(m, (by.get(m) ?? 0) + (d[key] ?? 0)); } return [...by].map(([label, n]) => ({ label, n }));
}
function barChart(title, daily, key, fmt, unit) {
  const rows = bucket(daily, key), max = Math.max(...rows.map((r) => r.n));
  const every = daily.length <= 31 ? 'day' : daily.length <= 92 ? 'week' : 'month';
  if (!max) return h`<section class="panel wide"><h2>${title}</h2><p class="soft">Nothing in this period yet.</p></section>`;
  const p = 10 ** Math.floor(Math.log10(max)), top = Math.max(2, [1, 2, 4, 5, 10].map((x) => x * p).find((x) => x >= max));
  return h`<section class="panel wide"><h2>${title}, by ${every}</h2><div class="chart"><div class="plot">
    ${[1, 0.5].map((f) => h`<div class="g" style="bottom:${f * 100}%"><span>${unit}${short(top * f)}</span></div>`)}
    ${rows.map((r) => h`<button class="bar" data-tip="${fmt(r.n)}" data-when="${r.label}" aria-label="${r.label}: ${fmt(r.n)}"><i style="height:${(r.n / top) * 100}%"></i></button>`)}
    </div><div class="axis"><span>${rows[0].label.split(' to ')[0]}</span><span>${rows.at(-1).label.split(' to ').at(-1)}</span></div></div>
    <details class="tbl"><summary>Show as a table</summary><div class="tw"><table><tr><th>${every[0].toUpperCase() + every.slice(1)}</th><th>${title}</th></tr>${[...rows].reverse().map((r) => h`<tr><td>${r.label}</td><td>${fmt(r.n)}</td></tr>`)}</table></div></details></section>`;
}
function hbars(title, rows, fmt = (n) => n, say = 'Nothing in this period yet.') {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return h`<section class="panel"><h2>${title}</h2>${rows.length ? rows.map((r) => h`<div class="hb"><span>${r.label}</span><b>${fmt(r.n)}</b><i><u style="width:${(r.n / max) * 100}%"></u></i></div>`) : h`<p class="soft">${say}</p>`}</section>`;
}
function tips(root) {
  const show = (b) => { $('.tip')?.remove(); const plot = b.parentElement, t = document.createElement('div'); t.className = 'tip'; t.innerHTML = put(h`<b>${b.dataset.tip}</b>${b.dataset.when}`); plot.append(t);
    const w = t.offsetWidth / 2, x = b.offsetLeft + b.offsetWidth / 2; t.style.left = Math.min(plot.offsetWidth - w, Math.max(w - 40, x)) + 'px'; t.style.top = `${plot.offsetHeight - $('i', b).offsetHeight - 6}px`; };
  for (const b of $$('.bar', root)) { b.onpointerenter = b.onfocus = () => show(b); b.onpointerleave = b.onblur = () => $('.tip')?.remove(); }
}
const tile = (label, value, now, before, note) => { const d = before ? Math.round(((now - before) / before) * 100) : null; return h`<div class="panel"><p>${label}</p><strong>${value}</strong><small class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${note ?? (d == null ? 'No earlier period to compare' : d === 0 ? 'Same as before' : `${Math.abs(d)}% vs previous`)}</small></div>`; };
let days = 30;
function dashHead(which) {
  return h`<div class="head"><h1>Dashboard</h1><div class="seg" role="group" aria-label="Dashboard type"><a href="#home" ${which === 'home' ? new Raw('aria-current="page"') : ''}>Shop</a><a href="#site" ${which === 'site' ? new Raw('aria-current="page"') : ''}>Website</a></div></div>
    <div class="filters">${[[7, '7 days'], [30, '30 days'], [90, '90 days'], [365, '1 year']].map(([n, l]) => h`<button class="pill" data-days="${n}" aria-pressed="${n === days}">${l}</button>`)}</div>`;
}
const bindDays = (box) => { for (const b of $$('[data-days]', box)) b.onclick = () => { days = +b.dataset.days; route(); }; tips(box); };
const FROM = { website: 'Website', shop: 'Shop counter', whatsapp: 'WhatsApp' };

const VIEWS = {
  async home(box, _, live) {
    const s = await api('/stats/shop?days=' + days); if (!live()) return;
    const todo = [[s.setup.product, 'Add your first product', '#product/new'], [s.setup.upi, 'Add your UPI ID to take UPI payments', '#settings'], [s.setup.policies, 'Read and approve the delivery and return rules', '#settings'], ...(s.setup.samples ? [[false, 'Remove the sample products', '#settings']] : [])];
    const pending = (s.byStatus.new ?? 0), going = (s.byStatus.confirmed ?? 0) + (s.byStatus.packed ?? 0) + (s.byStatus.shipped ?? 0);
    box.innerHTML = put(h`${dashHead('home')}
      ${todo.some(([ok]) => !ok) && h`<section class="panel todo"><h2>Finish setting up</h2><ul>${todo.map(([ok, l, href]) => h`<li class="${ok ? 'ok' : ''}">${ok ? l : h`<a href="${href}">${l}</a>`}</li>`)}</ul></section>`}
      <div class="tiles">${tile('Sales', money(s.now.revenue), s.now.revenue, s.before.revenue)}${tile('Money received', money(s.now.received), 0, 0, `${money(s.now.revenue - s.now.received)} still to collect`)}${tile('Orders', s.now.orders, s.now.orders, s.before.orders)}${tile('Average order', money(s.now.orders ? s.now.revenue / s.now.orders : 0), 0, 0, `${s.enquiries} ${s.enquiries === 1 ? 'enquiry' : 'enquiries'}`)}</div>
      <div class="cols"><section class="panel wide"><div class="row"><a class="btn" href="#orders">${pending ? `${pending} new ${pending === 1 ? 'order' : 'orders'} to confirm` : 'See orders'}</a><a class="btn line" href="#sale">Record a shop sale</a><span class="soft">${going} in progress</span></div></section>
      ${barChart('Sales', s.daily, 'revenue', money, '₹')}
      <section class="panel"><h2>Low or out of stock</h2><div class="list">${s.low.length ? s.low.slice(0, 6).map((p) => h`<a class="mini" href="#product/${p.id}"><img src="${img(p.images[0])}" alt=""><span>${p.name}<br><span class="soft">Size ${p.size}</span></span><span class="st low">${p.stock ? p.stock + ' left' : 'Out'}</span></a>`) : h`<p class="soft">Every size has enough stock.</p>`}</div>${s.low.length > 6 && h`<a class="link" href="#products">See all products</a>`}</section>
      <section class="panel"><h2>Best sellers</h2><div class="list">${s.best.length ? s.best.map((p) => h`<div class="mini"><img src="${img(p.image)}" alt=""><span>${p.name}<br><span class="soft">${p.qty} sold</span></span><b>${money(p.revenue)}</b></div>`) : h`<p class="soft">Nothing sold in this period yet.</p>`}</div></section>
      ${hbars('Where sales came from', s.sources.map((r) => ({ label: `${FROM[r.label]} (${r.orders})`, n: r.n })), money)}
      <section class="panel"><h2>Stock in the shop now</h2><p><strong>${s.stock.pieces}</strong> pieces across <strong>${s.stock.products}</strong> designs, worth <strong>${money(s.stock.value)}</strong> at selling price.</p></section></div>`);
    bindDays(box);
  },
  async site(box, _, live) {
    const s = await api('/stats/site?days=' + days); if (!live()) return;
    const first = s.funnel[0].n || 1;
    box.innerHTML = put(h`${dashHead('site')}
      <div class="tiles">${tile('Visitors', s.now.visitors, s.now.visitors, s.before.visitors)}${tile('Pages opened', s.now.views ?? 0, s.now.views, s.before.views)}${tile('Sent an enquiry', s.enquirers, 0, 0, 'visitors')}${tile('Placed an order', s.funnel[3].n, 0, 0, `${((s.funnel[3].n / first) * 100).toFixed(1)}% of visitors`)}</div>
      <div class="cols">${barChart('Visitors', s.daily, 'visitors', (n) => n.toLocaleString('en-IN'), '')}
      ${hbars('From visit to order', s.funnel, (n) => `${n} (${Math.round((n / first) * 100)}%)`)}${hbars('Where visitors came from', s.sources)}
      <section class="panel wide"><h2>Most viewed products</h2>${s.top.length ? h`<div class="tw"><table><tr><th>Product</th><th>Views</th><th>Bag</th><th>Asked</th></tr>${s.top.map((p) => h`<tr><td><a href="#product/${p.id}">${p.name}</a></td><td>${p.views}</td><td>${p.bags}</td><td>${p.enquiries}</td></tr>`)}</table></div>` : h`<p class="soft">Nothing in this period yet.</p>`}</section>
      ${hbars('City', s.cities, undefined, 'City appears once the site is live on Cloudflare.')}${hbars('Device', s.devices)}</div>
      <p class="soft">Your own visits are not counted on a phone that is signed in here. A person who comes back on another day counts again.</p>`);
    bindDays(box);
  },

  async orders(box, arg, live) {
    const st = arg ?? 'open';
    const FILTERS = [['open', 'To do'], ['new', 'New'], ['confirmed', 'Confirmed'], ['packed', 'Packed'], ['shipped', 'Shipped'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled'], ['returned', 'Returned'], ['all', 'All']];
    box.innerHTML = put(h`<div class="head"><h1>Orders</h1><div class="row"><a class="btn small" href="#sale">Record a sale</a><button class="link" id="csv">Download sheet (CSV)</button></div></div>
      <form class="find"><label><span class="vh">Search orders</span><input type="search" placeholder="Name, mobile or AV1001"></label></form><br>
      <div class="filters">${FILTERS.map(([k, l]) => h`<a class="pill" style="text-decoration:none" href="#orders/${k}" ${k === st ? new Raw('aria-current=\"page\"') : ''}>${l}</a>`)}</div><div id="rows"><p class="wait">Loading…</p></div>`);
    const load = async (q) => {
      const list = await api('/orders?' + new URLSearchParams(q ? { q } : { status: st === 'all' ? '' : st })); if (!live()) return;
      $('#rows').innerHTML = put(list.length ? list.map((o) => h`<a class="panel" href="#order/${o.id}"><div class="item"><img src="${img(o.items[0]?.image)}" alt=""><p><b>${o.name}</b><br>${o.items.map((i) => `${i.name} (${i.size})${i.qty > 1 ? ' × ' + i.qty : ''}`).join(', ')}<br><span class="soft">${num(o.id)}, ${when(o.created_at)}</span></p><p class="end"><b>${money(o.total)}</b><br><span class="st ${o.status}">${o.status}</span></p></div></a>`) : h`<div class="none"><p>${q ? 'No order matches that.' : st === 'open' ? 'All caught up. New orders will show here.' : 'No orders here.'}</p></div>`);
    };
    $('#csv').onclick = (e) => run(e.target, async () => {
      const r = await fetch('/api/admin/orders.csv').catch(() => null); if (!r?.ok) throw new Error('Could not download the sheet. Please try again.');
      const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = 'aparna-vastra-orders.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    });
    $('.find', box).onsubmit = (e) => { e.preventDefault(); load($('input', e.target).value.trim()).catch((x) => toast(x.message, true)); };
    $('.find input', box).oninput = (e) => { if (!e.target.value) load(); };
    await load();
  },

  async order(box, id, live) {
    const draw = (o) => {
      const NEXT = { new: ['confirmed', 'Confirm order'], confirmed: ['packed', 'Mark packed'], packed: o.payment_method === 'pickup' ? ['delivered', 'Mark collected'] : ['shipped', 'Mark shipped'], shipped: ['delivered', 'Mark delivered'] }[o.status];
      const first = o.name.split(' ')[0], n = num(o.id);
      const SAY = { new: `Hello ${first}, thank you for your order ${n} (${money(o.total)}) at ${settings.shop_name}. Shall we confirm it?`, confirmed: `Hello ${first}, your order ${n} is confirmed. We are getting it ready.`, packed: o.payment_method === 'pickup' ? `Hello ${first}, your order ${n} is ready. Please collect it from our shop: ${settings.address}.` : `Hello ${first}, your order ${n} is packed and will be sent soon.`, shipped: `Hello ${first}, your order ${n} is on its way.`, delivered: `Hello ${first}, thank you for shopping at ${settings.shop_name}. We hope you like it.` };
      const text = (SAY[o.status] ?? `Hello ${first}, this is about your order ${n}.`) + (o.source === 'website' ? `\n${SITE}/order/${o.token}` : '');
      const closed = ['cancelled', 'returned'].includes(o.status), addr = [o.address, o.city, o.state === o.city ? '' : o.state, o.pincode].filter(Boolean).join(', ');
      const PAY = { cod: 'Cash on delivery', upi: 'UPI', pickup: 'Pay at shop', cash: 'Cash' };
      box.innerHTML = put(h`<div class="head"><h1>${n}</h1><span class="st ${o.status}">${o.status}</span></div>
        ${NEXT && h`<div class="panel"><button class="btn big" data-to="${NEXT[0]}">${NEXT[1]}</button></div>`}
        <div class="grid2"><section class="panel"><h2>${o.name}</h2>${o.phone && h`<p>+91 ${o.phone}</p>`}${addr && h`<p>${addr}</p>`}${o.note && h`<p><b>Note:</b> ${o.note}</p>`}
          <div class="row" style="margin-top:12px">${o.phone && h`<a class="btn wa small" href="${wa(o.phone, text)}" target="_blank" rel="noopener">WhatsApp</a><a class="btn line small" href="tel:+91${o.phone}">Call</a>`}${addr && h`<button class="btn line small" data-copy>Copy address</button>`}</div></section>
        <section class="panel"><h2>Items</h2><div class="list">${o.items.map((i) => h`<div class="mini"><img src="${img(i.image)}" alt=""><span>${i.name}<br><span class="soft">Size ${i.size}, quantity ${i.qty}</span></span><b>${money(i.qty * i.price)}</b></div>`)}</div>
          <table>${o.shipping > 0 && h`<tr><td>Delivery</td><td>${money(o.shipping)}</td></tr>`}<tr><td><b>Total</b></td><td><b>${money(o.total)}</b></td></tr></table></section>
        <section class="panel"><h2>Payment</h2><p>${PAY[o.payment_method]} <span class="st ${o.payment_status}">${o.payment_status}</span></p>${o.payment_method === 'upi' && o.payment_status === 'unpaid' && h`<p class="soft">Check your UPI app for ${money(o.total)} before marking it paid.</p>`}<button class="btn line small" style="margin-top:10px" data-paid="${o.payment_status === 'paid' ? 'unpaid' : 'paid'}">Mark ${o.payment_status === 'paid' ? 'unpaid' : 'paid'}</button></section>
        <section class="panel"><form class="f" id="note"><label>Private note <small>(only you see this)</small><textarea rows="2" maxlength="1000">${o.admin_note}</textarea></label><button class="btn line small">Save note</button></form></section></div>
        <p class="soft">${FROM[o.source]}, ${when(o.created_at)}</p>
        ${!closed && h`<div class="row" style="margin-top:14px">${o.status === 'delivered' ? h`<button class="btn danger small" data-to="returned">Customer returned it</button>` : h`<button class="btn danger small" data-to="cancelled">Cancel order</button>`}</div>`}`);
      for (const b of $$('[data-to]', box)) b.onclick = () => { const to = b.dataset.to; if (['cancelled', 'returned'].includes(to) && !confirm(`${to === 'cancelled' ? 'Cancel' : 'Mark as returned'} ${n}? The pieces go back into stock. This cannot be undone.`)) return; run(b, async () => { draw(await api('/orders/' + o.id, 'PATCH', { status: to })); toast('Saved'); beat(); }); };
      $('[data-paid]', box).onclick = (e) => run(e.target, async () => { draw(await api('/orders/' + o.id, 'PATCH', { payment_status: e.target.dataset.paid })); toast('Saved'); });
      const cp = $('[data-copy]', box); if (cp) cp.onclick = () => navigator.clipboard.writeText(`${o.name}\n${addr}\n+91 ${o.phone}`).then(() => toast('Address copied'), () => toast('Could not copy', true));
      $('#note').oninput = () => { dirty = true; };
      $('#note').onsubmit = (e) => { e.preventDefault(); run($('button', e.target), async () => { await api('/orders/' + o.id, 'PATCH', { admin_note: $('textarea', e.target).value }); dirty = false; toast('Note saved'); }); };
    };
    const o = await api('/orders/' + id); if (live()) draw(o);
  },

  async sale(box, _, live) {
    const all = (await api('/products')).filter((p) => p.stock); if (!live()) return;
    if (!all.length) { box.innerHTML = put(h`<div class="none"><p>Add a product with stock first.</p><a class="btn" href="#product/new">Add a product</a></div>`); return; }
    const items = [];
    box.innerHTML = put(h`<div class="head"><h1>Record a sale</h1></div><form class="f"><section class="panel f"><div class="seg" role="group" aria-label="Where was it sold">${[['shop', 'Sold in shop'], ['whatsapp', 'WhatsApp order']].map(([k, l]) => h`<button type="button" data-src="${k}">${l}</button>`)}</div></section>
      <section class="panel"><h2>What was sold</h2><label>Product<select id="pick"><option value="">Choose a product</option>${all.map((p) => h`<option value="${p.id}">${p.name}, ${money(p.price)}</option>`)}</select></label><div class="chips" id="szs" style="margin-top:10px"></div><div id="items"></div></section>
      <section class="panel f"><label>Payment<select name="payment_method"><option value="cash">Cash</option><option value="upi">UPI</option><option value="cod">Cash on delivery</option></select></label><label class="sw">Money received<input type="checkbox" name="paid" checked></label>
      <label>Customer name <small>(optional)</small><input name="name" maxlength="80"></label><label>Mobile number <small>(optional)</small><input name="phone" type="tel" inputmode="tel"></label><label id="ad" hidden>Address <small>(optional)</small><textarea name="address" rows="2" maxlength="400"></textarea></label></section>
      <div class="save-bar"><button class="btn">Save sale</button></div></form>`);
    let src = 'shop'; const f = $('form', box);
    const setSrc = (s) => { src = s; for (const b of $$('[data-src]', box)) b.dataset.src === s ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); $('#ad').hidden = s === 'shop'; };
    for (const b of $$('[data-src]', box)) b.onclick = () => { setSrc(b.dataset.src); f.elements.paid.checked = src === 'shop'; }; setSrc(src);
    const paint = () => {
      $('#items').innerHTML = put(h`<div class="stock">${items.map((i, n) => h`<div><span>${i.name}<br><span class="soft">Size ${i.size}</span></span><span class="row" style="flex-wrap:nowrap"><span class="step"><button type="button" data-n="${n}" data-d="-1" aria-label="One less">−</button><output>${i.qty}</output><button type="button" data-n="${n}" data-d="1" aria-label="One more">+</button></span><label><span class="vh">Price for one</span><input style="width:92px;margin:0" inputmode="numeric" value="${i.price}" data-price="${n}"></label></span></div>`)}</div>${items.length > 0 && h`<p><b>Total ${money(items.reduce((a, i) => a + i.qty * (+i.price || 0), 0))}</b> <span class="soft">You can change the price if you gave a discount.</span></p>`}`);
      for (const b of $$('[data-d]', box)) b.onclick = () => { const i = items[b.dataset.n]; i.qty = Math.min(i.stock, i.qty + +b.dataset.d); if (i.qty < 1) items.splice(b.dataset.n, 1); paint(); };
      for (const p of $$('[data-price]', box)) p.onchange = () => { items[p.dataset.price].price = p.value.trim(); paint(); };
    };
    $('#pick').onchange = (e) => {
      const p = all.find((x) => x.id === +e.target.value);
      $('#szs').innerHTML = put(p ? p.variants.filter((v) => v.stock).map((v) => h`<button type="button" class="pill" data-v="${v.id}">Add ${v.size} (${v.stock})</button>`) : '');
      for (const b of $$('[data-v]', box)) b.onclick = () => { const v = p.variants.find((x) => x.id === +b.dataset.v), had = items.find((i) => i.variant_id === v.id); if (had) had.qty = Math.min(v.stock, had.qty + 1); else items.push({ variant_id: v.id, qty: 1, price: p.price, name: p.name, size: v.size, stock: v.stock }); dirty = true; paint(); };
    };
    f.onsubmit = (e) => { e.preventDefault(); if (!items.length) return toast('Choose a product and size first.', true); run($('.save-bar .btn'), async () => { const d = new FormData(f); const r = await api('/orders', 'POST', { source: src, items: items.map(({ variant_id, qty, price }) => ({ variant_id, qty, price })), payment_method: d.get('payment_method'), paid: d.has('paid'), name: d.get('name'), phone: d.get('phone'), address: d.get('address') }); dirty = false; toast(`Sale saved as ${r.number}`); location.hash = '#order/' + r.id; }); };
  },

  async products(box, _, live) {
    const all = await api('/products'); if (!live()) return;
    let q = '', cat = '';
    const cats = [...new Set(all.map((p) => p.category))];
    box.innerHTML = put(h`<div class="head"><h1>Products</h1><a class="btn small" href="#product/new">Add product</a></div>${all.length > 0 && h`<label><span class="vh">Search products</span><input type="search" id="q" placeholder="Search products"></label><br><div class="filters">${['', ...cats, 'Low stock', 'Hidden'].map((c) => h`<button class="pill" data-cat="${c}" aria-pressed="${c === ''}">${c || `All (${all.length})`}</button>`)}</div>`}<div id="rows" class="grid2"></div>`);
    const low = +settings.low_stock;
    const paint = () => {
      const list = all.filter((p) => (!q || `${p.name} ${p.color} ${p.fabric}`.toLowerCase().includes(q)) && (!cat || (cat === 'Low stock' ? p.variants.some((v) => v.stock <= low) : cat === 'Hidden' ? p.status === 'hidden' : p.category === cat)));
      $('#rows').innerHTML = put(list.length ? list.map((p) => h`<article class="panel"><div class="item"><a href="#product/${p.id}" tabindex="-1" aria-hidden="true"><img src="${img(p.images[0])}" alt=""></a><p><a href="#product/${p.id}"><b>${p.name}</b></a><br>${money(p.price)} ${p.mrp > p.price && h`<s class="soft">${money(p.mrp)}</s>`}<br>${p.is_sample ? h`<span class="st">Sample</span> ` : ''}${p.status === 'hidden' ? h`<span class="st">Hidden</span>` : ''}</p><p class="end"><b data-sum="${p.id}">${p.stock}</b><br><span class="soft">in stock</span></p></div>
        <div class="stock">${p.variants.map((v) => h`<div class="${v.stock ? '' : 'zero'}"><span>${v.size}</span><span class="step"><button data-stock="${v.id}" data-by="-1" aria-label="One less ${p.name} ${v.size}">−</button><output>${v.stock}</output><button data-stock="${v.id}" data-by="1" aria-label="One more ${p.name} ${v.size}">+</button></span></div>`)}</div></article>`) : h`<div class="none"><p>${all.length ? 'No product matches that.' : 'Your products will show here. Add the first one with a photo from your phone.'}</p>${!all.length && h`<a class="btn" href="#product/new">Add product</a>`}</div>`);
      for (const b of $$('[data-stock]', box)) b.onclick = () => run(b, async () => { const r = await api('/stock', 'POST', { variant_id: +b.dataset.stock, change: +b.dataset.by }); const p = all.find((x) => x.variants.some((v) => v.id === r.id)); p.variants.find((v) => v.id === r.id).stock = r.stock; p.stock = p.variants.reduce((a, v) => a + v.stock, 0); $('output', b.parentElement).textContent = r.stock; b.closest('.stock>div').classList.toggle('zero', !r.stock); $(`[data-sum="${p.id}"]`).textContent = p.stock; });
    };
    if (all.length) $('#q').oninput = (e) => { q = e.target.value.trim().toLowerCase(); paint(); };
    for (const b of $$('[data-cat]', box)) b.onclick = () => { cat = b.dataset.cat; for (const x of $$('[data-cat]', box)) x.setAttribute('aria-pressed', x === b); paint(); };
    paint();
  },

  async product(box, id, live) {
    const all = await api('/products'); if (!live()) return;
    const isNew = id === 'new';
    const p = isNew ? { name: '', category: '', images: [], variants: [], mrp: '', price: '', fabric: '', color: '', occasion: '', style: '', work: '', set_contents: '', wash_care: '', description: '', status: 'active', featured: 0 } : all.find((x) => x.id === +id);
    if (!p) throw new Error('Product not found.');
    const cats = [...new Set([...settings.categories.split('\n'), ...(p.category ? [p.category] : [])])];
    const opts = (k, extra) => [...new Set([...all.map((x) => x[k]).filter(Boolean), ...extra])];
    const list = (n, v) => h`<datalist id="${n}">${v.map((x) => h`<option value="${x}">`)}</datalist>`;
    let photos = p.images.map((ref) => ({ ref })), sizes = p.variants.map((v) => ({ size: v.size, stock: v.stock, was: v.stock }));
    box.innerHTML = put(h`<div class="head"><h1>${isNew ? 'Add product' : 'Edit product'}</h1>${!isNew && p.status === 'active' && h`<a class="link" href="${SITE}/p/${p.slug}" target="_blank">See on website</a>`}</div>
      <form class="f" novalidate><section class="panel"><h2>Photos</h2><div class="photos"></div><p class="soft">Take them in daylight, upright. The first photo is the cover. Up to 8.</p></section>
      <section class="panel f"><label>Product name<input name="name" maxlength="120" value="${p.name}" placeholder="Pink Cotton Anarkali Suit"></label>
        <label>Category<select name="category">${cats.map((c) => h`<option ${c === p.category ? new Raw('selected') : ''}>${c}</option>`)}</select></label>
        <div class="two"><label>Selling price (₹)<input name="price" inputmode="numeric" value="${p.price}"></label><label>MRP (₹)<input name="mrp" inputmode="numeric" value="${p.mrp}"></label></div><p class="soft" id="off" aria-live="polite"></p></section>
      <section class="panel"><h2>Sizes and stock</h2><div class="chips" id="add"></div><div class="stock" id="sizes"></div></section>
      <section class="panel f"><h2>Details customers ask about</h2><div class="two"><label>Fabric<input name="fabric" list="l1" maxlength="40" value="${p.fabric}"></label><label>Colour<input name="color" list="l2" maxlength="40" value="${p.color}"></label></div>
        <label>What is in the set<input name="set_contents" list="l4" maxlength="200" value="${p.set_contents}"></label><div class="two"><label>Style<input name="style" list="l5" maxlength="40" value="${p.style}"></label><label>Print and work<input name="work" list="l6" maxlength="40" value="${p.work}"></label></div><label>Good for<input name="occasion" list="l3" maxlength="40" value="${p.occasion}"></label><label>Wash care<input name="wash_care" maxlength="300" value="${p.wash_care}"></label><label>Description <small>(optional)</small><textarea name="description" rows="3" maxlength="3000">${p.description}</textarea></label></section>
      ${list('l1', opts('fabric', ['Cotton', 'Rayon', 'Cotton Silk', 'Georgette', 'Chanderi', 'Crepe', 'Silk', 'Linen']))}${list('l2', opts('color', ['Red', 'Pink', 'Magenta', 'Yellow', 'Green', 'Blue', 'Black', 'White', 'Purple', 'Peach']))}${list('l3', opts('occasion', ['Daily Wear', 'Office Wear', 'Festive', 'Wedding', 'Party']))}${list('l5', opts('style', ['Straight', 'Anarkali', 'A-Line', 'Pakistani', 'Punjabi', 'Short']))}${list('l6', opts('work', ['Printed', 'Embroidered', 'Plain', 'Bandhani', 'Leheriya', 'Chikankari', 'Gota Patti']))}${list('l4', opts('set_contents', ['Kurti only', 'Kurta, bottom and dupatta', 'Kurta 2.5 m, bottom 2.5 m, dupatta 2.25 m']))}
      <section class="panel"><label class="sw">Show on website<input type="checkbox" name="on" ${p.status === 'active' ? new Raw('checked') : ''}></label><label class="sw">Put on the home page<input type="checkbox" name="featured" ${p.featured ? new Raw('checked') : ''}></label></section>
      <div class="save-bar"><button class="btn">${isNew ? 'Save product' : 'Save changes'}</button></div></form>
      ${!isNew && h`<div class="row">${p.status === 'active' && h`<a class="btn wa small" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`${p.name}, ${money(p.price)}\n${SITE}/p/${p.slug}?utm_source=whatsapp`)}">Share on WhatsApp</a>`}<button class="btn danger small" id="del">Delete product</button></div>`}`);
    const f = $('form', box), touch = () => { dirty = true; };
    f.addEventListener('input', touch);
    const offer = () => { const a = +f.elements.price.value, b = +f.elements.mrp.value; $('#off').textContent = a && b > a ? `Customers will see ${Math.round((1 - a / b) * 100)}% off` : a && b && b < a ? 'Selling price is more than MRP. Please check.' : 'Leave MRP empty if there is no discount.'; };
    f.elements.price.oninput = f.elements.mrp.oninput = offer; offer();
    const paintPhotos = () => {
      $('.photos').innerHTML = put(h`${photos.map((x, i) => h`<figure class="${x.ref ? '' : 'busy'}"><img src="${x.ref ? img(x.ref) : x.local}" alt="Photo ${i + 1}"><figcaption>${!x.ref ? h`<span>Uploading</span>` : h`${i ? h`<button type="button" data-cover="${i}">Cover</button>` : h`<span>Cover</span>`}<button type="button" data-rm="${i}">Remove</button>`}</figcaption></figure>`)}${photos.length < 8 && h`<label class="add">${icon(IC.camera)}Add photos<input type="file" accept="image/*" multiple></label>`}`);
      for (const b of $$('[data-cover]', box)) b.onclick = () => { photos.unshift(...photos.splice(b.dataset.cover, 1)); touch(); paintPhotos(); };
      for (const b of $$('[data-rm]', box)) b.onclick = () => { photos.splice(b.dataset.rm, 1); touch(); paintPhotos(); };
      const inp = $('.add input', box);
      if (inp) inp.onchange = async () => { touch(); const jobs = [...inp.files].slice(0, 8 - photos.length).map((file) => ({ file, local: URL.createObjectURL(file) })); photos.push(...jobs); paintPhotos();
        for (const j of jobs) { try { j.ref = await upload(j.file); } catch (e) { photos = photos.filter((x) => x !== j); toast(e.message, true); } URL.revokeObjectURL(j.local); if (live()) paintPhotos(); } };
    };
    const ALL = ['S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size', 'Unstitched'];
    const paintSizes = () => {
      $('#add').innerHTML = put(h`${ALL.filter((s) => !sizes.some((x) => x.size === s)).map((s) => h`<button type="button" class="pill" data-size="${s}">+ ${s}</button>`)}<button type="button" class="pill" data-size="">Other size</button>`);
      $('#sizes').innerHTML = put(sizes.length ? sizes.map((v, i) => h`<div class="${v.stock ? '' : 'zero'}"><span>${v.size}</span><span class="row" style="flex-wrap:nowrap"><span class="step"><button type="button" data-i="${i}" data-d="-1" aria-label="One less ${v.size}">−</button><input inputmode="numeric" value="${v.stock}" data-set="${i}" aria-label="Stock for ${v.size}"><button type="button" data-i="${i}" data-d="1" aria-label="One more ${v.size}">+</button></span><button type="button" class="link" data-drop="${i}" aria-label="Remove size ${v.size}">Remove</button></span></div>`) : h`<p class="soft">Tap the sizes you have.</p>`);
      for (const b of $$('[data-size]', box)) b.onclick = () => { const s = b.dataset.size || prompt('Size name, for example 42')?.trim(); if (!s || sizes.some((x) => x.size.toLowerCase() === s.toLowerCase())) return; sizes.push({ size: s.slice(0, 20), stock: 1, was: 0 }); sizes.sort((a, c) => (ALL.indexOf(a.size) + 99) % 99 - (ALL.indexOf(c.size) + 99) % 99); touch(); paintSizes(); };
      for (const b of $$('#sizes [data-d]', box)) b.onclick = () => { const v = sizes[b.dataset.i]; v.stock = Math.max(0, (+v.stock || 0) + +b.dataset.d); touch(); const r = b.closest('#sizes>div'); $('input', r).value = v.stock; r.classList.toggle('zero', !v.stock); };
      for (const n of $$('[data-set]', box)) n.oninput = () => { sizes[n.dataset.set].stock = n.value.trim(); };
      for (const b of $$('[data-drop]', box)) b.onclick = () => { sizes.splice(b.dataset.drop, 1); touch(); paintSizes(); };
    };
    paintPhotos(); paintSizes();
    f.onsubmit = (e) => { e.preventDefault(); if (photos.some((x) => !x.ref)) return toast('Wait for the photos to finish uploading.', true);
      run($('.save-bar .btn'), async () => { const d = new FormData(f), v = (k) => String(d.get(k) ?? '').trim();
        const body = { ...Object.fromEntries(['name', 'category', 'price', 'mrp', 'fabric', 'color', 'occasion', 'style', 'work', 'set_contents', 'wash_care', 'description'].map((k) => [k, v(k)])), status: d.has('on') ? 'active' : 'hidden', featured: d.has('featured'), images: photos.map((x) => x.ref), variants: sizes };
        await api(isNew ? '/products' : '/products/' + p.id, isNew ? 'POST' : 'PUT', body); dirty = false; toast(isNew ? 'Product added' : 'Changes saved'); location.hash = '#products'; }); };
    const del = $('#del'); if (del) del.onclick = () => { if (confirm(`Delete ${p.name}? Past orders keep their record. To take it off the website for now, turn off "Show on website" instead.`)) run(del, async () => { await api('/products/' + p.id, 'DELETE'); dirty = false; toast('Product deleted'); location.hash = '#products'; }); };
  },

  async enquiries(box, arg, live) {
    const st = arg ?? 'new', list = await api('/enquiries' + (st === 'all' ? '' : '?status=' + st)); if (!live()) return;
    box.innerHTML = put(h`<div class="head"><h1>Enquiries</h1></div><div class="filters">${[['new', 'New'], ['contacted', 'Replied'], ['closed', 'Closed'], ['all', 'All']].map(([k, l]) => h`<a class="pill" style="text-decoration:none" href="#enquiries/${k}" ${k === st ? new Raw('aria-current=\"page\"') : ''}>${l}</a>`)}</div><div class="grid2">
      ${list.length ? list.map((e) => h`<article class="panel"><div class="item"><img src="${img(e.images[0])}" alt=""><p><b>${e.name}</b><br>+91 ${e.phone}<br><span class="soft">${when(e.created_at)}</span></p><span class="st ${e.status}">${{ new: 'new', contacted: 'replied', closed: 'closed' }[e.status]}</span></div>
        <p style="margin-top:8px">About <b>${e.product_name}</b>${e.size && `, size ${e.size}`}</p>${e.message && h`<p>“${e.message}”</p>`}
        <div class="row" style="margin-top:10px"><a class="btn wa small" data-reply="${e.id}" target="_blank" rel="noopener" href="${wa(e.phone, `Hello ${e.name.split(' ')[0]}, this is ${settings.shop_name}. You asked about ${e.product_name}${e.size ? ` (size ${e.size})` : ''}.${e.slug ? `\n${SITE}/p/${e.slug}` : ''}`)}">Reply</a><a class="btn line small" href="tel:+91${e.phone}">Call</a>${e.status !== 'closed' && h`<button class="link" data-close="${e.id}">Close</button>`}<button class="link" data-del="${e.id}">Delete</button></div></article>`) : h`<div class="none"><p>${st === 'new' ? 'No new enquiries. They appear here with the customer\'s name and number.' : 'Nothing here.'}</p></div>`}</div>`);
    const set = (id, status) => api('/enquiries/' + id, 'PATCH', { status }).then(beat);
    for (const a of $$('[data-reply]', box)) a.addEventListener('click', () => { const e = list.find((x) => x.id === +a.dataset.reply); if (e.status === 'new') set(e.id, 'contacted').then(() => { if (live()) route(); }).catch(() => {}); });
    for (const b of $$('[data-close]', box)) b.onclick = () => run(b, async () => { await set(b.dataset.close, 'closed'); route(); });
    for (const b of $$('[data-del]', box)) b.onclick = () => { if (confirm('Delete this enquiry and the customer\'s details in it?')) run(b, async () => { await api('/enquiries/' + b.dataset.del, 'DELETE'); beat(); route(); }); };
  },

  async settings(box, _, live) {
    settings = await api('/settings'); const s = settings, stats = await api('/stats/shop?days=7'); if (!live()) return;
    const inp = (k, l, o = {}) => h`<label>${l}${o.hint && h` <small>${o.hint}</small>`}${o.rows ? h`<textarea name="${k}" rows="${o.rows}">${s[k]}</textarea>` : h`<input name="${k}" value="${s[k]}" ${o.num ? new Raw('inputmode="numeric"') : ''}>`}</label>`;
    const sw = (k, l) => h`<label class="sw">${l}<input type="checkbox" name="${k}" ${s[k] === '1' ? new Raw('checked') : ''}></label>`;
    let hero = s.hero_image;
    box.innerHTML = put(h`<div class="head"><h1>Settings</h1></div><form class="f" novalidate>
      <section class="panel f"><h2>Payment and delivery</h2>${inp('upi_id', 'UPI ID', { hint: '(like name@bank, leave empty to turn UPI off)' })}${inp('upi_name', 'Name on the UPI account')}${sw('cod', 'Cash on delivery')}${sw('pickup', 'Collect from the shop')}
        <div class="two">${inp('shipping_fee', 'Delivery charge (₹)', { num: 1 })}${inp('free_shipping_above', 'Free above (₹)', { num: 1, hint: '(0 = never)' })}</div>${inp('delivery_pincodes', 'Deliver only to these pincodes', { hint: '(like 110, 121001. Empty = all India)' })}</section>
      <section class="panel f"><h2>Shop details</h2>${inp('whatsapp', 'WhatsApp number')}${inp('phone', 'Phone number')}${inp('address', 'Address', { rows: 2 })}${inp('hours', 'Opening hours')}${inp('map_url', 'Google Maps link')}${inp('instagram', 'Instagram link', { hint: '(optional)' })}</section>
      <section class="panel f"><h2>Home page</h2><div class="photos" id="hero"></div>${inp('hero_title', 'Big heading')}${inp('hero_text', 'Text under it', { rows: 2 })}${inp('announcement', 'Strip at the very top', { hint: '(offers, holidays)' })}</section>
      <section class="panel f"><h2>Collection</h2>${inp('categories', 'Categories', { rows: 4, hint: '(one on each line)' })}${inp('low_stock', 'Warn me when a size has this many left', { num: 1 })}${inp('size_chart', 'Size chart', { rows: 6, hint: '(size | bust | waist | hip, in inches)' })}</section>
      <section class="panel f"><h2>Rules customers read</h2>${inp('policy_shipping', 'Delivery', { rows: 6 })}${inp('policy_returns', 'Returns and exchange', { rows: 6 })}${inp('policy_privacy', 'Privacy', { rows: 6 })}${sw('policies_reviewed', 'I have read these and they are right for my shop')}</section>
      <div class="save-bar"><button class="btn">Save settings</button></div></form>
      <section class="panel"><h2>Sample products</h2><p class="soft">Eight drawn products to try the shop with. Customers can see them while they are loaded.</p><div class="row" style="margin-top:10px">${stats.setup.samples ? h`<button class="btn danger small" id="unsample">Remove ${stats.setup.samples} samples</button>` : h`<button class="btn line small" id="sample">Load samples</button>`}</div></section>
      <section class="panel"><h2>This phone</h2><p class="soft">To keep this panel as an app, open your browser menu and choose “Add to Home screen”.</p><div class="row" style="margin-top:10px"><button class="btn line small" data-out="">Sign out</button><button class="btn danger small" data-out="1">Sign out on all phones</button></div></section>`);
    const f = $('form', box); f.oninput = () => { dirty = true; };
    const paintHero = () => { $('#hero').innerHTML = put(h`${hero && h`<figure><img src="${img(hero)}" alt="Banner photo"><figcaption><button type="button" id="nohero">Remove</button></figcaption></figure>`}<label class="add">${icon(IC.camera)}${hero ? 'Change photo' : 'Add banner photo'}<input type="file" accept="image/*"></label>`); if (hero) $('#nohero').onclick = () => { hero = ''; dirty = true; paintHero(); }; $('#hero input').onchange = async (e) => { try { toast('Uploading…'); hero = await upload(e.target.files[0]); dirty = true; paintHero(); toast('Photo ready. Save settings to use it.'); } catch (x) { toast(x.message, true); } }; }; paintHero();
    f.onsubmit = (e) => { e.preventDefault(); run($('.save-bar .btn'), async () => { const d = Object.fromEntries(new FormData(f)); for (const k of ['cod', 'pickup', 'policies_reviewed']) d[k] = k in d ? '1' : ''; settings = await api('/settings', 'PUT', { ...d, hero_image: hero }); dirty = false; toast('Settings saved'); }); };
    const act = (id, fn) => { const b = $(id, box); if (b) b.onclick = () => run(b, fn); };
    act('#sample', async () => { await api('/samples', 'POST', {}); toast('Samples loaded'); route(); });
    act('#unsample', async () => { if (!confirm('Remove all sample products? Your own products are not touched.')) return; await api('/samples', 'DELETE'); toast('Samples removed'); route(); });
    for (const b of $$('[data-out]', box)) b.onclick = () => run(b, async () => { await api('/logout', 'POST', { everywhere: !!b.dataset.out }); dirty = false; loginView(); });
  },
};

/** Shrinks a phone photo before sending: a 5 MB picture becomes about 200 KB. */
async function upload(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error('This phone cannot read that photo. Try a JPG or a screenshot of it.'); }
  const make = async (side, quality) => {
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Could not prepare that photo.'))), 'image/jpeg', quality));
  };
  const d = new FormData(); d.append('full', await make(1500, 0.82), 'full.jpg'); d.append('thumb', await make(640, 0.78), 'thumb.jpg'); bmp.close?.();
  return (await api('/photos', 'POST', d)).ref;
}

start().catch(() => { if (!$('.login')) loginView(); });

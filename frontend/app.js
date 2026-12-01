const KEY = 'radio_access_token';
const services = ['ads', 'obituaries', 'traffic', 'weather', 'notifications', 'payments', 'users'];
const names = { ads: 'Oglasi', obituaries: 'Osmrtnice', traffic: 'Promet', weather: 'Vreme', notifications: 'Obvestila', payments: 'Plačila', users: 'Profil' };
const $ = (selector) => document.querySelector(selector);
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const query = new URLSearchParams(window.location.search);
const checkoutResult = ['success', 'cancel'].includes(query.get('checkout')) ? query.get('checkout') : null;
const state = { token: localStorage.getItem(KEY), username: '', role: '', userId: '', tab: checkoutResult ? 'payments' : 'ads', checkout: checkoutResult ? { result: checkoutResult, paymentId: query.get('paymentId'), attempts: 0 } : null, paymentDetails: null, weatherEdit: null };
let paymentRefreshTimer;

function toast(message, error = false) {
  const el = $('#toast'); el.textContent = message; el.className = error ? 'error' : ''; el.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { el.hidden = true; }, 5500);
}
function errorText(data) {
  const detail = data?.detail ?? data?.message ?? data?.error;
  return typeof detail === 'string' ? detail : Array.isArray(detail) ? detail.map((x) => x.msg).join('; ') : 'Zahteva ni uspela.';
}
async function api(service, path, options = {}) {
  const headers = { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}) };
  let response;
  try { response = await fetch(`/api/${service}${path}`, { ...options, headers }); }
  catch { throw new Error('Storitev ni dosegljiva. Preveri docker compose.'); }
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && state.token && !(service === 'users' && path === '/users/login')) { clearSession(); toast('Seja je potekla. Prijavi se znova.', true); }
    throw new Error(errorText(data) || `HTTP ${response.status}`);
  }
  return data;
}
const send = (service, path, method, data) => api(service, path, { method, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
const idPath = (id) => encodeURIComponent(id);
function clearSession() { clearTimeout(paymentRefreshTimer); localStorage.removeItem(KEY); state.token = null; state.role = ''; state.username = ''; state.paymentDetails = null; state.checkout = null; state.weatherEdit = null; $('#auth').hidden = false; $('#workspace').hidden = true; $('#account').innerHTML = ''; }
function authView() {
  $('#auth').hidden = true; $('#workspace').hidden = false;
  $('#account').innerHTML = `<span class="small">${escape(state.username || state.role)}</span> <button class="secondary" id="logout">Odjava</button>`;
  $('#welcome').textContent = `Pozdravljeni, ${state.username || 'uporabnik'}`;
  $('#nav').innerHTML = services.map((s) => `<button data-tab="${s}" class="${s === state.tab ? 'active' : ''}">${names[s]}</button>`).join('');
  render();
}
async function restore() {
  if (!state.token) return;
  try {
    const user = await api('users', '/users/authenticate', { method: 'POST' });
    if (!user?.authenticated) throw new Error('Neveljavna seja.');
    state.role = user.role; state.userId = user.user_id;
    const profile = await api('users', `/users/${idPath(state.userId)}`);
    state.username = profile.username;
    authView();
  } catch (e) {
    if (state.token) { toast(e.message, true); setTimeout(() => { if (state.token) restore(); }, 5000); }
  }
}
function heading(name, action = '') { return `<div class="panel-heading"><h2>${escape(name)}</h2>${action}</div>`; }
function field(name, label, type = 'text', value = '', required = false) { return `<label>${escape(label)}<input name="${name}" type="${type}" value="${escape(value)}" ${required ? 'required' : ''}></label>`; }
function form(action, fields, label, extra = '') { return `<form class="box" data-form="${action}"><h3>${escape(label)}</h3><div class="form-grid">${fields}</div>${extra}<button class="primary" type="submit">${escape(label)}</button></form>`; }
function cards(items, display) { return items.length ? `<div class="grid">${items.map(display).join('')}</div>` : '<div class="empty">Ni podatkov za prikaz.</div>'; }
function date(value) { return value ? new Date(value).toLocaleString('sl-SI') : '—'; }
function actions(service, id, actionNames) { return `<footer>${actionNames.map(([action, title, danger]) => `<button class="${danger ? 'danger' : 'secondary'}" data-action="${service}:${action}" data-id="${escape(id)}">${escape(title)}</button>`).join('')}</footer>`; }
function checkout(url) { if (url && /^https:\/\/checkout\.stripe\.com\//.test(url)) window.location.assign(url); else toast('Neveljaven naslov za Stripe Checkout.', true); }

async function render() {
  const tab = state.tab; $('#nav').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  $('#panel').innerHTML = '<div class="empty">Nalagam …</div>';
  try {
    const html = await panels[tab]();
    if (state.tab === tab && state.token) $('#panel').innerHTML = html;
  } catch (e) { if (state.tab === tab && state.token) $('#panel').innerHTML = `<div class="empty">${escape(e.message)} <button class="text" id="retry">Poskusi znova</button></div>`; }
}
const panels = {
  async ads() {
    const [mine, published, tags, costs] = await Promise.all([api('ads', '/ads/list'), api('ads', '/ads'), api('ads', '/ads/tags'), api('ads', '/ads/cost_classes')]);
    const tagOptions = tags.map((t) => `<option value="${escape(t.id)}">${escape(t.name)}</option>`).join('');
    const costOptions = costs.map((c) => `<option value="${escape(c.id)}">${escape(c.title)} · ${escape(c.price)} €</option>`).join('');
    return heading('Oglasi', `<span class="badge">${mine.length} mojih / ${published.length} objavljenih</span>`) +
      form('ad', `${field('title', 'Naslov', 'text', '', true)}${field('description', 'Opis')}<label>Trajanje / cena<select name="cost_class_id" required><option value="">Izberi paket</option>${costOptions}</select></label><label>Oznake (več izbir)<select name="tags" multiple size="4">${tagOptions}</select></label><label class="full">Vsebina<textarea name="content"></textarea></label>`, 'Nov oglas') +
      '<h3>Moji oglasi</h3>' + cards(mine, (a) => `<article class="card"><span class="badge">${escape(a.status)}</span><h3>${escape(a.title)}</h3><p>${escape(a.description || a.content)}</p><p class="meta">Paket: ${escape(a.cost_class_id || '—')} · ${escape(a.id)}</p>${actions('ads', a.id, a.status === 'draft' ? [['edit', 'Uredi'], ['prepare', 'Pripravi plačilo'], ['delete', 'Izbriši', true]] : a.status === 'pending' ? [] : [['delete', 'Izbriši', true]])}</article>`) +
      '<h3 class="section-title">Objavljeni oglasi</h3>' + cards(published, (a) => `<article class="card"><h3>${escape(a.title)}</h3><p>${escape(a.description)}</p><p class="meta">${escape((a.tags || []).join(', '))}</p></article>`);
  },
  async obituaries() {
    const rows = await api('obituaries', '/obituaries');
    return heading('Osmrtnice', `<span class="badge">${rows.length} zapisov</span>`) + (state.role === 'user' ? form('obituary', `${field('deceased_name', 'Ime pokojne osebe', 'text', '', true)}${field('funeral_location', 'Kraj pogreba', 'text', '', true)}${field('funeral_at', 'Datum in ura pogreba', 'datetime-local', '', true)}<label class="full">Opis<textarea name="description" required></textarea></label>`, 'Nova osmrtnica') : '<p class="muted">Postaja vidi objavljene osmrtnice.</p>') + cards(rows, (o) => `<article class="card"><span class="badge">${escape(o.status)}</span><h3>${escape(o.deceased_name)}</h3><p>${escape(o.description)}</p><p class="meta">${escape(o.funeral_location)} · ${escape(date(o.funeral_at))}</p>${state.role === 'user' ? actions('obituaries', o.id, o.status === 'draft' ? [['edit', 'Uredi'], ['prepare', 'Pripravi plačilo'], ['cancel', 'Prekliči'], ['delete', 'Izbriši', true]] : o.status === 'paid' ? [['publish', 'Objavi'], ['cancel', 'Prekliči']] : o.status === 'pending' ? [['cancel', 'Prekliči']] : []) : ''}</article>`);
  },
  async traffic() {
    const rows = await api('traffic', '/traffic/events');
    const types = '<option value="INCIDENT">Nesreča</option><option value="CONGESTION">Zastoj</option><option value="ROAD_CLOSURE">Zapora</option>';
    return heading('Promet', '<button class="secondary" data-action="traffic:sync">Osveži s ponudnika</button>') +
      form('traffic', `<label>Vrsta<select name="type">${types}</select></label>${field('location', 'Lokacija', 'text', '', true)}<label class="full">Opis<textarea name="description" required></textarea></label>`, 'Nov prometni dogodek') + cards(rows, (e) => `<article class="card"><span class="badge">${escape(e.status)}</span><h3>${escape(e.location)}</h3><p>${escape(e.description)}</p><p class="meta">${escape(e.type)}</p>${actions('traffic', e.id, [['status', 'Spremeni status'], ['edit', 'Uredi'], ['delete', 'Izbriši', true]])}</article>`);
  },
  async weather() {
    const locations = await api('weather', '/locations');
    const reports = await Promise.all(locations.map((l) => api('weather', `/reports?locationId=${idPath(l.id)}`)));
    const write = state.role === 'station';
    return heading('Vreme', `<span class="badge">${locations.length} lokacij</span>`) + (write ? form('location', field('name', 'Ime lokacije', 'text', '', true), 'Dodaj lokacijo') : '') +
      cards(locations, (l, i) => {
        const owned = write && l.stationId === state.userId;
        const editingLocation = owned && state.weatherEdit?.type === 'location' && state.weatherEdit.id === l.id;
        const locationForm = editingLocation ? `<form class="box" data-form="location-update" data-id="${escape(l.id)}"><h3>Uredi lokacijo</h3>${field('name', 'Ime lokacije', 'text', l.name, true)}<div class="form-grid"><label>Zemljepisna širina<input name="latitude" type="number" step="any" min="-90" max="90" value="${escape(l.latitude)}" required></label><label>Zemljepisna dolžina<input name="longitude" type="number" step="any" min="-180" max="180" value="${escape(l.longitude)}" required></label></div><button class="primary" type="submit">Shrani lokacijo</button> <button class="secondary" type="button" data-action="weather:closeedit">Prekliči</button></form>` : '';
        const reportCards = reports[i].length ? reports[i].map((r) => {
          const editingReport = owned && state.weatherEdit?.type === 'report' && state.weatherEdit.id === r.id;
          return `<div class="weather-report"><p>${escape(r.text)}</p><p class="meta">${escape(r.temperature)} °C · vlaga ${escape(r.humidity)} % · veter ${escape(r.windSpeed)} km/h · koda ${escape(r.weatherCode)}</p><p class="meta">${escape(date(r.createdAt))}</p>` +
            (owned ? actions('weather', r.id, [['editreport', 'Uredi besedilo'], ['deletereport', 'Izbriši poročilo', true]]) : '') +
            (editingReport ? `<form class="box" data-form="report-update" data-id="${escape(r.id)}"><label>Besedilo poročila<textarea name="text" required>${escape(r.text)}</textarea></label><button class="primary" type="submit">Shrani poročilo</button> <button class="secondary" type="button" data-action="weather:closeedit">Prekliči</button></form>` : '') + '</div>';
        }).join('') : '<p>Ni poročil.</p>';
        return `<article class="card"><h3>${escape(l.name)}</h3><p class="meta">${escape(l.country || '')} · ${escape(l.latitude)}, ${escape(l.longitude)}</p>` +
          (owned ? actions('weather', l.id, [['report', 'Novo poročilo'], ['editlocation', 'Uredi lokacijo'], ['deletelocation', 'Izbriši lokacijo', true]]) : '') +
          locationForm + reportCards + '</article>';
      });
  },
  async notifications() {
    const station = state.role === 'station';
    const rows = station ? await api('notifications', '/notifications') : [];
    const options = ['weather', 'ads', 'traffic', 'obituaries'].map((t) => `<option value="${t}">${names[t]}</option>`).join('');
    return heading('Obvestila', station ? `<button class="secondary" data-action="notifications:readall">Označi vse kot prebrano</button>` : '') +
      form('notification', `<label>Vrsta<select name="type">${options}</select></label><label class="full">Vsebina<textarea name="content" required></textarea></label>`, 'Pošlji obvestilo') + (station ? cards(rows, (n) => `<article class="card"><span class="badge">${escape(n.type)} · ${n.isRead ? 'prebrano' : 'novo'}</span><p class="notification-content">${escape(n.content)}</p><p class="meta">${escape(date(n.createdAt))}</p>${actions('notifications', n.id, [[n.isRead ? 'unread' : 'read', n.isRead ? 'Označi kot novo' : 'Prebrano'], ['delete', 'Skrij', true]])}</article>`) : '<p class="muted">Prejeta obvestila so na voljo računom radijskih postaj.</p>');
  },
  async payments() {
    const rows = await api('payments', '/payments');
    const detail = state.paymentDetails && (rows.find((p) => p.id === state.paymentDetails.id) || state.paymentDetails);
    const detailsHtml = detail ? `<div class="box"><h3>Podrobnosti plačila</h3>` +
      `<p>ID: ${escape(detail.id)}</p><p>Vir: ${escape(detail.source)} · ${escape(detail.sourceId)}</p>` +
      `<p>Status: ${escape(detail.status)} · Znesek: ${escape((detail.amountCents / 100).toFixed(2))} €</p>` +
      `<p>Podatki za račun: ${escape(detail.billingDetails?.name || '—')}, ${escape(detail.billingDetails?.address || '—')}</p>` +
      `<p>E-pošta za potrdilo: ${escape(detail.receiptEmail || '—')}</p>` +
      `<p>Ustvarjeno: ${escape(date(detail.createdAt))} · Posodobljeno: ${escape(date(detail.updatedAt))}</p>` +
      actions('payments', detail.id, [['details', 'Osveži podrobnosti'], ['closedetails', 'Zapri']]) + '</div>' : '';
    let message = '';
    if (state.checkout) {
      const payment = rows.find((p) => p.id === state.checkout.paymentId);
      if (state.checkout.result === 'cancel') message = 'Postopek plačila je bil prekinjen. Če želiš, ga lahko nadaljuješ spodaj.';
      else if (payment?.status === 'paid') message = 'Plačilo je potrjeno. Če gre za osmrtnico, jo lahko zdaj objaviš v zavihku Osmrtnice.';
      else if (payment?.status === 'failed' || payment?.status === 'canceled') message = `Plačilo ni bilo potrjeno (status: ${payment.status}).`;
      else {
        message = 'Vrnili ste se iz Stripe. Čakam na potrditev plačila; trenutno stanje je prikazano spodaj.';
        if (state.checkout.attempts++ < 10) paymentRefreshTimer = setTimeout(() => { if (state.token && state.tab === 'payments') render(); }, 2000);
      }
    }
    return heading('Plačila', `<span class="badge">${rows.length} plačil</span>`) +
      (message ? `<div class="box" role="status">${escape(message)}</div>` : '') +
      detailsHtml +
      '<p class="muted">Pripravi plačilo pri oglasu ali osmrtnici, vnesi podatke za račun in nato nadaljuj na Stripe.</p>' +
      cards(rows, (p) => {
        const draft = p.status === 'draft';
        const ready = Boolean(p.billingDetails?.name && p.billingDetails?.address);
        const buttons = [
          ['details', 'Podrobnosti'],
          ...(draft ? [['billing', ready ? 'Uredi podatke za račun' : 'Podatki za račun'], ['email', 'E-pošta za potrdilo'], ...(ready ? [['submitprepared', 'Plačaj s Stripe']] : []), ['canceldraft', 'Prekliči osnutek', true]] : []),
          ...(['pending', 'failed'].includes(p.status) ? [['checkout', 'Nadaljuj plačilo']] : []),
          ...(p.status === 'pending' ? [['cancelcheckout', 'Prekini odprto sejo', true]] : []),
          ...(p.status === 'canceled' ? [['restart', 'Pripravi znova']] : []),
        ];
        return `<article class="card"><span class="badge">${escape(p.status)}</span>` +
          `<h3>${escape(p.source === 'ad' ? 'Oglas' : 'Osmrtnica')}</h3>` +
          `<p class="value">${escape((p.amountCents / 100).toFixed(2))} €</p>` +
          `<p class="meta">${escape(p.id)} · ${escape(date(p.createdAt))}</p>` +
          (draft ? `<p>${ready ? `Račun: ${escape(p.billingDetails.name)}, ${escape(p.billingDetails.address)}` : 'Najprej vnesi podatke za račun.'}</p>` : '') +
          actions('payments', p.id, buttons) + '</article>';
      });
  },
  async users() {
    return heading('Moj profil') + `<div class="box"><p>ID: ${escape(state.userId)}</p><p>Vloga: <span class="badge">${escape(state.role)}</span></p></div>` + form('profile', `${field('username', 'Novo uporabniško ime')}${field('email', 'E-pošta', 'email')}${field('password', 'Novo geslo', 'password')}`, 'Posodobi profil');
  },
};

$('#auth-form').addEventListener('submit', async (event) => {
  event.preventDefault(); const f = event.currentTarget, button = $('#auth-submit'); button.disabled = true;
  const data = Object.fromEntries(new FormData(f));
  try {
    if (f.dataset.mode === 'register') { await send('users', '/users/register', 'POST', data); toast('Račun ustvarjen. Sedaj se prijavi.'); $('[data-auth-tab="login"]').click(); }
    else {
      const result = await send('users', '/users/login', 'POST', { username: data.username, password: data.password });
      if (!result?.access_token) throw new Error('Odgovor prijave ne vsebuje žetona.');
      state.token = result.access_token; localStorage.setItem(KEY, state.token); state.username = result.username || data.username;
      const user = await api('users', '/users/authenticate', { method: 'POST' }); state.role = user.role; state.userId = user.user_id; authView(); toast('Prijava je uspela.');
    }
  } catch (e) { toast(e.message, true); } finally { button.disabled = false; }
});
document.addEventListener('click', async (event) => {
  const tab = event.target.closest('[data-auth-tab]');
  if (tab) { const register = tab.dataset.authTab === 'register'; $('#auth-form').dataset.mode = register ? 'register' : 'login'; $('#email-field').hidden = $('#role-field').hidden = !register; $('#auth-title').textContent = register ? 'Registracija' : 'Prijava'; $('#auth-submit').textContent = register ? 'Registriraj se' : 'Prijavi se'; $('#auth-form [name=password]').autocomplete = register ? 'new-password' : 'current-password'; document.querySelectorAll('[data-auth-tab]').forEach((b) => b.classList.toggle('active', b === tab)); return; }
  if (event.target.closest('#logout')) { try { await api('users', '/users/logout', { method: 'DELETE' }); } catch { /* Local logout is always completed. */ } clearSession(); toast('Odjavljen.'); return; }
  const nav = event.target.closest('[data-tab]'); if (nav) { state.tab = nav.dataset.tab; render(); return; }
  if (event.target.closest('#retry')) { render(); return; }
  const button = event.target.closest('[data-action]'); if (!button) return;
  const [service, action] = button.dataset.action.split(':'); const id = button.dataset.id; button.disabled = true;
  try {
    if (action === 'delete' || action === 'cancel') { if (!confirm(`Res želiš ${action === 'delete' ? 'izbrisati' : 'preklicati'} zapis?`)) return; await send(service, service === 'ads' ? `/ads/${idPath(id)}` : service === 'obituaries' ? `/obituaries/${idPath(id)}${action === 'cancel' ? '/cancel' : ''}` : service === 'traffic' ? `/traffic/events/${idPath(id)}` : service === 'weather' ? `/locations/${idPath(id)}` : `/notifications/${idPath(id)}`, action === 'cancel' ? 'PUT' : 'DELETE'); }
    else if (action === 'prepare') {
      await send('payments', '/payments/prepare', 'POST', { source: service === 'ads' ? 'ad' : 'obituary', sourceId: id });
      state.tab = 'payments';
      toast('Plačilo je pripravljeno. Vnesi podatke za račun, nato klikni Plačaj s Stripe.');
      await render();
      return;
    }
    else if (action === 'submitprepared') {
      const payment = await api('payments', `/payments/${idPath(id)}`);
      if (payment.status !== 'draft' || !payment.billingDetails?.name || !payment.billingDetails?.address) throw new Error('Najprej vnesi podatke za račun.');
      const sourceService = payment.source === 'ad' ? 'ads' : 'obituaries';
      const path = payment.source === 'ad' ? `/ads/submit/${idPath(payment.sourceId)}` : `/obituaries/${idPath(payment.sourceId)}/submit`;
      const result = await send(sourceService, path, 'POST');
      checkout(result.checkoutUrl);
      return;
    }
    else if (action === 'details') {
      state.paymentDetails = await api('payments', `/payments/${idPath(id)}`);
      state.tab = 'payments';
      await render();
      return;
    }
    else if (action === 'closedetails') { state.paymentDetails = null; await render(); return; }
    else if (action === 'canceldraft' || action === 'cancelcheckout') {
      if (!confirm(action === 'canceldraft' ? 'Res želiš preklicati osnutek plačila?' : 'Res želiš prekiniti odprto Stripe sejo?')) return;
      await send('payments', `/payments/${idPath(id)}${action === 'cancelcheckout' ? '/checkout' : ''}`, 'DELETE');
      state.paymentDetails = null;
    }
    else if (action === 'restart') {
      const payment = await api('payments', `/payments/${idPath(id)}`);
      await send('payments', '/payments/prepare', 'POST', { source: payment.source, sourceId: payment.sourceId });
      state.paymentDetails = null;
    }
    else if (action === 'publish') await send('obituaries', `/obituaries/${idPath(id)}/publish`, 'POST');
    else if (action === 'sync') { const result = await send('traffic', '/traffic/events/sync', 'POST'); toast(`Uvoženih dogodkov: ${result.imported}`); }
    else if (action === 'readall') await send('notifications', '/notifications/read', 'PUT');
    else if (action === 'read' || action === 'unread') await send('notifications', `/notifications/${idPath(id)}/read`, 'PUT', { isRead: action === 'read' });
    else if (action === 'status') { const status = prompt('Status: ACTIVE, PLANNED, RESOLVED ali CANCELLED'); if (!status) return; await send('traffic', `/traffic/events/${idPath(id)}/status`, 'PUT', { status: status.toUpperCase() }); }
    else if (action === 'report') await send('weather', '/reports', 'POST', { locationId: id });
    else if (action === 'editlocation' || action === 'editreport') {
      state.weatherEdit = { type: action === 'editlocation' ? 'location' : 'report', id };
      await render();
      return;
    }
    else if (action === 'closeedit') { state.weatherEdit = null; await render(); return; }
    else if (action === 'deletelocation' || action === 'deletereport') {
      if (!confirm(action === 'deletelocation' ? 'Izbrišem lokacijo in vsa njena poročila?' : 'Izbrišem to poročilo?')) return;
      await send('weather', action === 'deletelocation' ? `/locations/${idPath(id)}` : `/reports/${idPath(id)}`, 'DELETE');
      state.weatherEdit = null;
    }
    else if (action === 'checkout') { const result = await send('payments', `/payments/${idPath(id)}/checkout`, 'POST'); checkout(result.checkoutUrl); }
    else if (action === 'email') { const email = prompt('E-pošta za potrdilo:'); if (!email) return; await send('payments', `/payments/${idPath(id)}/receipt-email`, 'PUT', { email }); }
    else if (action === 'billing') { const name = prompt('Ime za račun:'); if (!name) return; const address = prompt('Naslov za račun:'); if (!address) return; await send('payments', `/payments/${idPath(id)}/billing-details`, 'PUT', { name, address }); }
    else if (action === 'edit') { const value = prompt(service === 'ads' ? 'Nov naslov:' : service === 'obituaries' ? 'Nov opis:' : service === 'weather' ? 'Novo ime lokacije:' : 'Nov opis:'); if (!value) return; const path = service === 'ads' ? `/ads/${idPath(id)}` : service === 'obituaries' ? `/obituaries/${idPath(id)}` : service === 'weather' ? `/locations/${idPath(id)}` : `/traffic/events/${idPath(id)}`; await send(service, path, 'PUT', { [service === 'ads' ? 'title' : service === 'weather' ? 'name' : 'description']: value }); }
    toast('Uspešno posodobljeno.'); await render();
  } catch (e) { toast(e.message, true); } finally { button.disabled = false; }
});
$('#panel').addEventListener('submit', async (event) => {
  const f = event.target.closest('[data-form]'); if (!f) return; event.preventDefault(); const button = f.querySelector('[type=submit]'); button.disabled = true;
  const data = Object.fromEntries(new FormData(f));
  try {
    if (f.dataset.form === 'ad') { data.tags = Array.from(f.elements.tags.selectedOptions, (o) => o.value); await send('ads', '/ads/create', 'POST', data); }
    if (f.dataset.form === 'obituary') { data.funeral_at = new Date(data.funeral_at).toISOString(); await send('obituaries', '/obituaries', 'POST', data); }
    if (f.dataset.form === 'traffic') await send('traffic', '/traffic/events', 'POST', data);
    if (f.dataset.form === 'location') await send('weather', '/locations', 'POST', data);
    if (f.dataset.form === 'location-update') {
      await send('weather', `/locations/${idPath(f.dataset.id)}`, 'PUT', { name: data.name, latitude: Number(data.latitude), longitude: Number(data.longitude) });
      state.weatherEdit = null;
    }
    if (f.dataset.form === 'report-update') {
      await send('weather', `/reports/${idPath(f.dataset.id)}`, 'PUT', { text: data.text });
      state.weatherEdit = null;
    }
    if (f.dataset.form === 'notification') await send('notifications', '/notifications', 'POST', data);
    if (f.dataset.form === 'profile') { const updates = Object.fromEntries(Object.entries(data).filter(([, v]) => v)); if (!Object.keys(updates).length) throw new Error('Vnesi vsaj eno spremembo.'); await send('users', '/users/update', 'PUT', updates); if (updates.username) state.username = updates.username; authView(); }
    toast('Uspešno shranjeno.'); await render();
  } catch (e) { toast(e.message, true); } finally { button.disabled = false; }
});
restore();
const KEY = 'radio_access_token';
const TAB_KEY = 'radio_active_tab';
const services = ['ads', 'obituaries', 'traffic', 'weather', 'notifications', 'payments', 'users'];
const names = { ads: 'Oglasi', obituaries: 'Osmrtnice', traffic: 'Promet', weather: 'Vreme', notifications: 'Obvestila', payments: 'Plačila', users: 'Profil' };
const $ = (selector) => document.querySelector(selector);
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const query = new URLSearchParams(window.location.search);
const checkoutResult = ['success', 'cancel'].includes(query.get('checkout')) ? query.get('checkout') : null;
const savedTab = localStorage.getItem(TAB_KEY);
const state = { token: localStorage.getItem(KEY), username: '', role: '', userId: '', tab: checkoutResult ? 'payments' : services.includes(savedTab) ? savedTab : 'ads', checkout: checkoutResult ? { result: checkoutResult, paymentId: query.get('paymentId'), attempts: 0 } : null, paymentDetails: null, weatherEdit: null, edit: null, notificationFilter: { type: '', unread: false } };
if (checkoutResult) localStorage.setItem(TAB_KEY, 'payments');
let paymentRefreshTimer;

function selectTab(tab) {
  state.tab = tab;
  localStorage.setItem(TAB_KEY, tab);
  const params = new URLSearchParams(window.location.search);
  if (params.has('checkout')) {
    params.delete('checkout');
    params.delete('paymentId');
    const remaining = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`);
  }
}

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
function clearSession() { clearTimeout(paymentRefreshTimer); selectTab('ads'); localStorage.removeItem(KEY); localStorage.removeItem(TAB_KEY); state.token = null; state.role = ''; state.username = ''; state.paymentDetails = null; state.checkout = null; state.weatherEdit = null; state.edit = null; $('#auth').hidden = false; $('#workspace').hidden = true; $('#account').innerHTML = ''; }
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
function editForm(action, id, fields, label) { return `<form class="edit-form" data-form="${action}" data-id="${escape(id)}"><h3>${escape(label)}</h3><div class="form-grid">${fields}</div><div class="form-actions"><button class="primary" type="submit">Shrani</button><button class="secondary" type="button" data-action="form:closeform">Prekliči</button></div></form>`; }
function editing(service, id, type) { return state.edit?.service === service && state.edit.id === id && state.edit.type === type; }
function localDateTime(value) { const d = new Date(value); return Number.isNaN(d.getTime()) ? '' : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
function cards(items, display) { return items.length ? `<div class="grid">${items.map(display).join('')}</div>` : '<div class="empty">Ni podatkov za prikaz.</div>'; }
function date(value) { return value ? new Date(value).toLocaleString('sl-SI') : '—'; }
function actions(service, id, actionNames) { return `<footer>${actionNames.map(([action, title, danger]) => `<button class="${danger ? 'danger' : 'secondary'}" data-action="${service}:${action}" data-id="${escape(id)}">${escape(title)}</button>`).join('')}</footer>`; }
function confirmationMessage(service, action) {
  if (action === 'delete') return service === 'notifications' ? 'Skrijem to obvestilo?' : 'Izbrišem ta zapis?';
  if (action === 'cancel') return 'Prekličem to osmrtnico?';
  if (action === 'canceldraft') return 'Prekličem osnutek plačila?';
  if (action === 'cancelcheckout') return 'Prekinem odprto Stripe sejo?';
  if (action === 'hideall') return `Skrijem vsa obvestila ${state.notificationFilter.type ? `vrste ${names[state.notificationFilter.type]}` : 'vseh vrst'}?`;
  if (action === 'deletelocation') return 'Izbrišem lokacijo in vsa njena poročila?';
  if (action === 'deletereport') return 'Izbrišem to poročilo?';
  return null;
}
function showConfirmation(button, message) {
  if (button.nextElementSibling?.classList.contains('inline-confirm')) { button.nextElementSibling.remove(); return; }
  document.querySelectorAll('.inline-confirm').forEach((item) => item.remove());
  const group = document.createElement('span'); group.className = 'inline-confirm';
  const label = document.createElement('span'); label.textContent = message;
  const yes = document.createElement('button'); yes.type = 'button'; yes.className = 'danger'; yes.dataset.action = button.dataset.action; if (button.dataset.id) yes.dataset.id = button.dataset.id; yes.dataset.confirmed = 'true'; yes.textContent = 'Potrdi';
  const no = document.createElement('button'); no.type = 'button'; no.className = 'secondary'; no.dataset.action = 'ui:cancelconfirm'; no.textContent = 'Nazaj';
  group.append(label, yes, no); button.after(group);
}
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
      '<h3>Moji oglasi</h3>' + cards(mine, (a) => {
        const editor = a.status === 'draft' && editing('ads', a.id, 'edit') ? editForm('ad-update', a.id,
          `${field('title', 'Naslov', 'text', a.title, true)}<label>Trajanje / cena<select name="cost_class_id"><option value="">Brez paketa</option>${costs.map((c) => `<option value="${escape(c.id)}" ${a.cost_class_id === c.id ? 'selected' : ''}>${escape(c.title)} · ${escape(c.price)} €</option>`).join('')}</select></label>` +
          `<label class="full">Opis<textarea name="description">${escape(a.description)}</textarea></label><label class="full">Vsebina<textarea name="content">${escape(a.content)}</textarea></label>` +
          `<label class="full">Oznake (več izbir)<select name="tags" multiple size="4">${tags.map((t) => `<option value="${escape(t.id)}" ${(a.tags || []).includes(t.id) ? 'selected' : ''}>${escape(t.name)}</option>`).join('')}</select></label>`, 'Uredi oglas') : '';
        return `<article class="card ${editor ? 'editing-card' : ''}"><span class="badge">${escape(a.status)}</span><h3>${escape(a.title)}</h3><p>${escape(a.description || a.content)}</p><p class="meta">Paket: ${escape(a.cost_class_id || '—')} · ${escape(a.id)}</p>${actions('ads', a.id, a.status === 'draft' ? [['edit', 'Uredi'], ['prepare', 'Pripravi plačilo'], ['delete', 'Izbriši', true]] : a.status === 'pending' ? [] : a.status === 'published' ? [['notify', 'Pošlji obvestilo'], ['delete', 'Izbriši', true]] : [['delete', 'Izbriši', true]])}${editor}</article>`;
      }) +
      '<h3 class="section-title">Objavljeni oglasi</h3>' + cards(published, (a) => `<article class="card"><h3>${escape(a.title)}</h3><p>${escape(a.description)}</p><p class="meta">${escape((a.tags || []).join(', '))}</p></article>`);
  },
  async obituaries() {
    const rows = await api('obituaries', '/obituaries');
    return heading('Osmrtnice', `<span class="badge">${rows.length} zapisov</span>`) + (state.role === 'user' ? form('obituary', `${field('deceased_name', 'Ime pokojne osebe', 'text', '', true)}${field('funeral_location', 'Kraj pogreba', 'text', '', true)}${field('funeral_at', 'Datum in ura pogreba', 'datetime-local', '', true)}<label class="full">Opis<textarea name="description" required></textarea></label>`, 'Nova osmrtnica') : '<p class="muted">Postaja vidi objavljene osmrtnice.</p>') + cards(rows, (o) => {
      const editor = state.role === 'user' && o.status === 'draft' && editing('obituaries', o.id, 'edit') ? editForm('obituary-update', o.id,
        `${field('deceased_name', 'Ime pokojne osebe', 'text', o.deceased_name, true)}${field('funeral_location', 'Kraj pogreba', 'text', o.funeral_location, true)}${field('funeral_at', 'Datum in ura pogreba', 'datetime-local', localDateTime(o.funeral_at), true)}<label class="full">Opis<textarea name="description" required>${escape(o.description)}</textarea></label>`, 'Uredi osmrtnico') : '';
      return `<article class="card ${editor ? 'editing-card' : ''}"><span class="badge">${escape(o.status)}</span><h3>${escape(o.deceased_name)}</h3><p>${escape(o.description)}</p><p class="meta">${escape(o.funeral_location)} · ${escape(date(o.funeral_at))}</p>${state.role === 'user' ? actions('obituaries', o.id, o.status === 'draft' ? [['edit', 'Uredi'], ['prepare', 'Pripravi plačilo'], ['cancel', 'Prekliči'], ['delete', 'Izbriši', true]] : o.status === 'paid' ? [['publish', 'Objavi'], ['cancel', 'Prekliči']] : o.status === 'pending' ? [['cancel', 'Prekliči']] : []) : ''}${editor}</article>`;
    });
  },
  async traffic() {
    const rows = await api('traffic', '/traffic/events');
    const types = '<option value="INCIDENT">Nesreča</option><option value="CONGESTION">Zastoj</option><option value="ROAD_CLOSURE">Zapora</option>';
    return heading('Promet', '<button class="secondary" data-action="traffic:sync">Osveži s ponudnika</button>') +
      form('traffic', `<label>Vrsta<select name="type">${types}</select></label>${field('location', 'Lokacija', 'text', '', true)}<label class="full">Opis<textarea name="description" required></textarea></label>`, 'Nov prometni dogodek') + cards(rows, (e) => {
        const typeOptions = [['INCIDENT', 'Nesreča'], ['CONGESTION', 'Zastoj'], ['ROAD_CLOSURE', 'Zapora']].map(([value, name]) => `<option value="${value}" ${e.type === value ? 'selected' : ''}>${name}</option>`).join('');
        const statusOptions = [['ACTIVE', 'Aktivno'], ['PLANNED', 'Načrtovano'], ['RESOLVED', 'Razrešeno'], ['CANCELLED', 'Preklicano']].map(([value, name]) => `<option value="${value}" ${e.status === value ? 'selected' : ''}>${name}</option>`).join('');
        const editor = editing('traffic', e.id, 'edit') ? editForm('traffic-update', e.id, `<label>Vrsta<select name="type">${typeOptions}</select></label>${field('location', 'Lokacija', 'text', e.location, true)}<label class="full">Opis<textarea name="description" required>${escape(e.description)}</textarea></label>`, 'Uredi dogodek') : editing('traffic', e.id, 'status') ? editForm('traffic-status', e.id, `<label>Status<select name="status">${statusOptions}</select></label>`, 'Spremeni status') : '';
        return `<article class="card ${editor ? 'editing-card' : ''}"><span class="badge">${escape(e.status)}</span><h3>${escape(e.location)}</h3><p>${escape(e.description)}</p><p class="meta">${escape(e.type)}</p>${actions('traffic', e.id, [['status', 'Spremeni status'], ['edit', 'Uredi'], ['delete', 'Izbriši', true]])}${editor}</article>`;
      });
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
        return `<article class="card ${editingLocation || reports[i].some((r) => owned && state.weatherEdit?.type === 'report' && state.weatherEdit.id === r.id) ? 'editing-card' : ''}"><h3>${escape(l.name)}</h3><p class="meta">${escape(l.country || '')} · ${escape(l.latitude)}, ${escape(l.longitude)}</p>` +
          (owned ? actions('weather', l.id, [['report', 'Novo poročilo'], ['editlocation', 'Uredi lokacijo'], ['deletelocation', 'Izbriši lokacijo', true]]) : '') +
          locationForm + reportCards + '</article>';
      });
  },
  async notifications() {
    const station = state.role === 'station';
    const filter = state.notificationFilter;
    const listPath = `/notifications${filter.type ? `/${idPath(filter.type)}` : ''}${filter.unread ? '?unread=true' : ''}`;
    const rows = station ? await api('notifications', listPath) : [];
    const options = ['weather', 'ads', 'traffic', 'obituaries'].map((t) => `<option value="${t}">${names[t]}</option>`).join('');
    const stationList = station ? `<form class="box" data-form="notification-filter"><h3>Prejeta obvestila</h3><div class="form-grid"><label>Vrsta<select name="type"><option value="">Vse vrste</option>${['weather', 'ads', 'traffic', 'obituaries'].map((t) => `<option value="${t}" ${filter.type === t ? 'selected' : ''}>${names[t]}</option>`).join('')}</select></label><label class="checkbox-label"><input type="checkbox" name="unread" ${filter.unread ? 'checked' : ''}> Samo neprebrana</label></div><button class="secondary" type="submit">Prikaži</button> <button class="secondary" type="button" data-action="notifications:readall">Označi vse izbrane vrste kot prebrano</button> <button class="danger" type="button" data-action="notifications:hideall">Skrij vse izbrane vrste</button></form>` +
      cards(rows, (n) => `<article class="card"><span class="badge">${escape(names[n.type] || n.type)} · ${n.isRead ? 'prebrano' : 'novo'}</span><p class="notification-content">${escape(n.content)}</p><p class="meta">${escape(date(n.createdAt))}</p>${actions('notifications', n.id, [[n.isRead ? 'unread' : 'read', n.isRead ? 'Označi kot novo' : 'Prebrano'], ['delete', 'Skrij', true]])}</article>`) : '<p class="muted">Prejeta obvestila so na voljo računom radijskih postaj.</p>';
    return heading('Obvestila') + stationList +
      form('notification', `<label>Vrsta<select name="type">${options}</select></label><label class="full">Vsebina<textarea name="content" required></textarea></label>`, 'Pošlji obvestilo') +
      form('notification-batch', `<label>Vrsta<select name="type">${options}</select></label><label class="full">Vsebine (eno obvestilo na vrstico, največ 100)<textarea name="contents" required></textarea></label>`, 'Pošlji več obvestil');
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
        const editor = draft && editing('payments', p.id, 'billing') ? editForm('payment-billing', p.id,
          `${field('name', 'Ime za račun', 'text', p.billingDetails?.name, true)}<label class="full">Naslov za račun<textarea name="address" required>${escape(p.billingDetails?.address)}</textarea></label>`, 'Podatki za račun') :
          draft && editing('payments', p.id, 'email') ? editForm('payment-email', p.id, field('email', 'E-pošta za potrdilo', 'email', p.receiptEmail, true), 'E-pošta za potrdilo') : '';
        return `<article class="card ${editor ? 'editing-card' : ''}"><span class="badge">${escape(p.status)}</span>` +
          `<h3>${escape(p.source === 'ad' ? 'Oglas' : 'Osmrtnica')}</h3>` +
          `<p class="value">${escape((p.amountCents / 100).toFixed(2))} €</p>` +
          `<p class="meta">${escape(p.id)} · ${escape(date(p.createdAt))}</p>` +
          (draft ? `<p>${ready ? `Račun: ${escape(p.billingDetails.name)}, ${escape(p.billingDetails.address)}` : 'Najprej vnesi podatke za račun.'}</p>` : '') +
          actions('payments', p.id, buttons) + editor + '</article>';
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
  const nav = event.target.closest('[data-tab]'); if (nav) { selectTab(nav.dataset.tab); state.edit = null; render(); return; }
  if (event.target.closest('#retry')) { render(); return; }
  const button = event.target.closest('[data-action]'); if (!button) return;
  const [service, action] = button.dataset.action.split(':'); const id = button.dataset.id;
  if (action === 'cancelconfirm') { button.closest('.inline-confirm')?.remove(); return; }
  const message = confirmationMessage(service, action);
  if (message && button.dataset.confirmed !== 'true') { showConfirmation(button, message); return; }
  button.disabled = true;
  try {
    if (action === 'delete' || action === 'cancel') { await send(service, service === 'ads' ? `/ads/${idPath(id)}` : service === 'obituaries' ? `/obituaries/${idPath(id)}${action === 'cancel' ? '/cancel' : ''}` : service === 'traffic' ? `/traffic/events/${idPath(id)}` : service === 'weather' ? `/locations/${idPath(id)}` : `/notifications/${idPath(id)}`, action === 'cancel' ? 'PUT' : 'DELETE'); }
    else if (action === 'prepare') {
      await send('payments', '/payments/prepare', 'POST', { source: service === 'ads' ? 'ad' : 'obituary', sourceId: id });
      selectTab('payments');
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
      selectTab('payments');
      await render();
      return;
    }
    else if (action === 'closedetails') { state.paymentDetails = null; await render(); return; }
    else if (action === 'canceldraft' || action === 'cancelcheckout') {
      await send('payments', `/payments/${idPath(id)}${action === 'cancelcheckout' ? '/checkout' : ''}`, 'DELETE');
      state.paymentDetails = null;
    }
    else if (action === 'restart') {
      const payment = await api('payments', `/payments/${idPath(id)}`);
      await send('payments', '/payments/prepare', 'POST', { source: payment.source, sourceId: payment.sourceId });
      state.paymentDetails = null;
    }
    else if (action === 'publish') await send('obituaries', `/obituaries/${idPath(id)}/publish`, 'POST');
    else if (action === 'notify' && service === 'ads') {
      await send('ads', `/ads/${idPath(id)}/notify`, 'POST');
      toast('Obvestilo o oglasu je poslano. Preveri ga z računom postaje.');
      await render();
      return;
    }
    else if (action === 'sync') { const result = await send('traffic', '/traffic/events/sync', 'POST'); toast(`Uvoženih dogodkov: ${result.imported}`); }
    else if (action === 'readall' || action === 'hideall') {
      const type = state.notificationFilter.type;
      const path = `/notifications${action === 'readall' ? '/read' : ''}${type ? `?type=${idPath(type)}` : ''}`;
      await send('notifications', path, action === 'readall' ? 'PUT' : 'DELETE');
    }
    else if (action === 'read' || action === 'unread') await send('notifications', `/notifications/${idPath(id)}/read`, 'PUT', { isRead: action === 'read' });
    else if (action === 'closeform') { state.edit = null; await render(); return; }
    else if ((action === 'edit' && ['ads', 'obituaries', 'traffic'].includes(service)) || (action === 'status' && service === 'traffic') || (['billing', 'email'].includes(action) && service === 'payments')) {
      state.edit = { service, id, type: action };
      await render();
      return;
    }
    else if (action === 'report') await send('weather', '/reports', 'POST', { locationId: id });
    else if (action === 'editlocation' || action === 'editreport') {
      state.weatherEdit = { type: action === 'editlocation' ? 'location' : 'report', id };
      await render();
      return;
    }
    else if (action === 'closeedit') { state.weatherEdit = null; await render(); return; }
    else if (action === 'deletelocation' || action === 'deletereport') {
      await send('weather', action === 'deletelocation' ? `/locations/${idPath(id)}` : `/reports/${idPath(id)}`, 'DELETE');
      state.weatherEdit = null;
    }
    else if (action === 'checkout') { const result = await send('payments', `/payments/${idPath(id)}/checkout`, 'POST'); checkout(result.checkoutUrl); }
    toast('Uspešno posodobljeno.'); await render();
  } catch (e) { toast(e.message, true); } finally { button.disabled = false; }
});
$('#panel').addEventListener('submit', async (event) => {
  const f = event.target.closest('[data-form]'); if (!f) return; event.preventDefault(); const button = f.querySelector('[type=submit]'); button.disabled = true;
  const data = Object.fromEntries(new FormData(f));
  try {
    if (f.dataset.form === 'ad') { data.tags = Array.from(f.elements.tags.selectedOptions, (o) => o.value); await send('ads', '/ads/create', 'POST', data); }
    if (f.dataset.form === 'ad-update') {
      await send('ads', `/ads/${idPath(f.dataset.id)}`, 'PUT', {
        title: data.title, description: data.description, content: data.content,
        cost_class_id: data.cost_class_id || null,
        tags: Array.from(f.elements.tags.selectedOptions, (o) => o.value),
      });
    }
    if (f.dataset.form === 'obituary') { data.funeral_at = new Date(data.funeral_at).toISOString(); await send('obituaries', '/obituaries', 'POST', data); }
    if (f.dataset.form === 'obituary-update') {
      await send('obituaries', `/obituaries/${idPath(f.dataset.id)}`, 'PUT', { ...data, funeral_at: new Date(data.funeral_at).toISOString() });
    }
    if (f.dataset.form === 'traffic') await send('traffic', '/traffic/events', 'POST', data);
    if (f.dataset.form === 'traffic-update') await send('traffic', `/traffic/events/${idPath(f.dataset.id)}`, 'PUT', data);
    if (f.dataset.form === 'traffic-status') await send('traffic', `/traffic/events/${idPath(f.dataset.id)}/status`, 'PUT', data);
    if (f.dataset.form === 'payment-billing') await send('payments', `/payments/${idPath(f.dataset.id)}/billing-details`, 'PUT', data);
    if (f.dataset.form === 'payment-email') await send('payments', `/payments/${idPath(f.dataset.id)}/receipt-email`, 'PUT', data);
    if (f.dataset.form === 'location') await send('weather', '/locations', 'POST', data);
    if (f.dataset.form === 'location-update') {
      await send('weather', `/locations/${idPath(f.dataset.id)}`, 'PUT', { name: data.name, latitude: Number(data.latitude), longitude: Number(data.longitude) });
      state.weatherEdit = null;
    }
    if (f.dataset.form === 'report-update') {
      await send('weather', `/reports/${idPath(f.dataset.id)}`, 'PUT', { text: data.text });
      state.weatherEdit = null;
    }
    if (f.dataset.form === 'notification-filter') {
      state.notificationFilter = { type: data.type, unread: f.elements.unread.checked };
      await render();
      return;
    }
    if (f.dataset.form === 'notification') await send('notifications', '/notifications', 'POST', data);
    if (f.dataset.form === 'notification-batch') {
      const contents = data.contents.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      if (!contents.length || contents.length > 100) throw new Error('Vnesi od 1 do 100 nepraznih vrstic.');
      await send('notifications', '/notifications/batch', 'POST', { notifications: contents.map((content) => ({ type: data.type, content })) });
    }
    if (f.dataset.form === 'profile') { const updates = Object.fromEntries(Object.entries(data).filter(([, v]) => v)); if (!Object.keys(updates).length) throw new Error('Vnesi vsaj eno spremembo.'); await send('users', '/users/update', 'PUT', updates); if (updates.username) state.username = updates.username; authView(); }
    if (['ad-update', 'obituary-update', 'traffic-update', 'traffic-status', 'payment-billing', 'payment-email'].includes(f.dataset.form)) state.edit = null;
    toast('Uspešno shranjeno.'); await render();
  } catch (e) { toast(e.message, true); } finally { button.disabled = false; }
});
restore();

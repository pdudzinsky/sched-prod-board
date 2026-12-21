import { fetchIncidents, ack } from './api.js';

const REFRESH_MS = 2000;

const list = document.querySelector('[data-testid="incident-list"]');
const loader = document.querySelector('[data-testid="loader"]');
const empty = document.querySelector('[data-testid="empty"]');
const errorBox = document.querySelector('.error');

// One <li> per incident id, kept across refreshes so their state survives (R1).
const rows = new Map();
const incidentsById = new Map();
const ackedAt = new Map();

// R5: viewer's local zone and locale order (en-GB/de-DE → day before month, en-US → month first).
const timeFormat = new Intl.DateTimeFormat(undefined, {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZoneName: 'short',
});

function text(tag, cls, value) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  el.textContent = value;
  return el;
}

function buildRow(i) {
  const li = document.createElement('li');
  li.dataset.testid = 'incident-row';
  li.dataset.id = i.id;
  li.className = `row ${i.severity}`;
  li.tabIndex = 0;
  li.setAttribute('role', 'button');
  li.setAttribute('aria-label', `Open ${i.id}`);

  const time = text('time', '', timeFormat.format(new Date(i.openedAt)));
  time.dateTime = i.openedAt; // full UTC value stays in the attribute
  time.title = i.openedAt;

  li.append(
    text('span', 'id', i.id),
    text('span', 'sev', i.severity),
    text('span', 'what', `${i.service} · ${i.region} · ${i.summary}`),
    time,
    text('span', 'state', ''),
  );
  // Product's decision: a row opens its incident panel; Ack lives in the panel, not in the row.
  li.addEventListener('click', () => openPanel(i.id));
  li.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openPanel(i.id);
    }
  });
  return li;
}

// The incident panel names one incident by id and holds its Ack.
const panel = document.querySelector('[data-testid="incident-panel"]');
const panelTitle = panel.querySelector('.panel-id');
const panelBody = panel.querySelector('.panel-body');
const panelAck = panel.querySelector('[data-testid="panel-ack"]');
const panelState = panel.querySelector('.panel-state');
let panelId = null;

function openPanel(id) {
  const i = incidentsById.get(id);
  if (!i) return;
  panelId = id;
  for (const li of rows.values()) li.classList.toggle('is-open', li.dataset.id === id);
  panelTitle.textContent = `${i.id} · ${i.severity}`;
  panelBody.replaceChildren(
    text('p', 'what', `${i.service} · ${i.region}`),
    text('p', 'summary', i.summary),
    text('p', 'opened', `opened ${timeFormat.format(new Date(i.openedAt))}`),
  );
  syncPanelAck();
  panel.hidden = false;
}

function closePanel() {
  panelId = null;
  panel.hidden = true;
  for (const li of rows.values()) li.classList.remove('is-open');
}

function syncPanelAck() {
  const at = ackedAt.get(panelId);
  panelAck.hidden = Boolean(at);
  panelAck.disabled = false;
  panelAck.textContent = `Ack ${panelId}`;
  panelState.textContent = at ? `✓ acked ${timeFormat.format(new Date(at))}` : '';
}

function markAcked(id, at) {
  ackedAt.set(id, at);
  const li = rows.get(id);
  if (li && !li.querySelector('[data-testid="acked"]')) {
    const mark = text('span', 'acked', '✓ acked');
    mark.dataset.testid = 'acked';
    li.querySelector('.state').replaceWith(mark);
    li.classList.add('is-acked');
  }
}

panelAck.addEventListener('click', async () => {
  const id = panelId; // the incident the panel names, not whatever row is under the pointer now
  if (!id) return;
  panelAck.disabled = true;
  panelAck.textContent = 'Acking…';
  try {
    const reply = await ack(id);
    markAcked(id, reply.ackedAt);
    showError('');
  } catch (err) {
    showError(`Ack failed for ${id}: ${err.message}`);
  }
  if (panelId === id) syncPanelAck();
});
panel.querySelector('.panel-close').addEventListener('click', closePanel);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !panel.hidden) closePanel();
});

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.hidden = !msg;
}

function render(incidents) {
  // incidents arrive newest first; new ones go on top, existing rows stay as they are.
  let anchor = list.firstChild;
  for (const i of incidents) {
    incidentsById.set(i.id, i);
    let li = rows.get(i.id);
    if (!li) {
      li = buildRow(i);
      rows.set(i.id, li);
      list.insertBefore(li, anchor);
    }
    anchor = li.nextSibling;
  }
  const current = new Set(incidents.map((i) => i.id));
  for (const [id, li] of rows) {
    if (!current.has(id)) {
      li.remove();
      rows.delete(id);
      if (panelId === id) closePanel();
    }
  }
  empty.hidden = incidents.length > 0;
}

async function refresh() {
  try {
    const page = await fetchIncidents();
    render(page.incidents);
    showError('');
  } catch (err) {
    showError(`Could not load incidents: ${err.message}`);
  } finally {
    loader.hidden = true; // R3: gone once the first answer is in
    loader.remove();
  }
}

// R4: refresh every 2 s while open, never two requests at once.
async function loop() {
  await refresh();
  setTimeout(loop, REFRESH_MS);
}
loop();

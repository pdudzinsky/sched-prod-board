import { fetchIncidents, ack } from './api.js';

const REFRESH_MS = 2000;

const list = document.querySelector('[data-testid="incident-list"]');
const loader = document.querySelector('[data-testid="loader"]');
const empty = document.querySelector('[data-testid="empty"]');
const errorBox = document.querySelector('.error');

// One <li> per incident id, kept across refreshes so the Ack state survives (R1, R2).
const rows = new Map();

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

  const time = text('time', '', timeFormat.format(new Date(i.openedAt)));
  time.dateTime = i.openedAt; // full UTC value stays in the attribute
  time.title = i.openedAt;

  const btn = text('button', 'ack', 'Ack');
  btn.type = 'button';
  btn.dataset.testid = 'ack';
  btn.addEventListener('click', () => onAck(i.id, li, btn));

  li.append(
    text('span', 'id', i.id),
    text('span', 'sev', i.severity),
    text('span', 'what', `${i.service} · ${i.region} · ${i.summary}`),
    time,
    btn,
  );
  return li;
}

async function onAck(id, li, btn) {
  btn.disabled = true;
  btn.textContent = 'Acking…';
  try {
    const reply = await ack(id);
    const mark = text('span', 'acked', '✓ acked');
    mark.dataset.testid = 'acked';
    mark.title = reply.ackedAt;
    btn.replaceWith(mark);
    li.classList.add('is-acked');
  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'Ack';
    showError(`Ack failed for ${id}: ${err.message}`);
  }
}

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.hidden = !msg;
}

function render(incidents) {
  // incidents arrive newest first; new ones go on top, existing rows stay as they are.
  let anchor = list.firstChild;
  for (const i of incidents) {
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

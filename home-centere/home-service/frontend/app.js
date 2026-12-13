const API = '/api/bookings';
const form = document.getElementById('form');
const rows = document.getElementById('rows');
const msg = document.getElementById('msg');

async function call(url, method = 'GET', body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body)
  });
  if (!res.ok) throw new Error('Request failed (' + res.status + ')');
  return res.status === 204 ? null : res.json();
}

function button(label, action) {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = () => action().then(load).catch(e => msg.textContent = e.message);
  return b;
}

async function load() {
  const list = await call(API);
  rows.replaceChildren();
  for (const b of list) {
    const tr = rows.insertRow();
    // textContent keeps user input from running as HTML
    [b.customerName, b.service, b.bookingDate, b.technician || '-', b.status]
      .forEach(v => tr.insertCell().textContent = v);
    tr.insertCell().append(
      button('Assign', async () => {
        const name = prompt('Technician name?');
        if (name) await call(API + '/' + b.id, 'PUT', { ...b, technician: name, status: 'ASSIGNED' });
      }),
      button('Done', () => call(API + '/' + b.id, 'PUT', { ...b, status: 'COMPLETED' })),
      button('Delete', () => call(API + '/' + b.id, 'DELETE'))
    );
  }
}

form.onsubmit = async e => {
  e.preventDefault();
  try {
    await call(API, 'POST', Object.fromEntries(new FormData(form)));
    form.reset();
    msg.textContent = 'Booking saved!';
    await load();
  } catch (err) {
    msg.textContent = err.message;
  }
};

load().catch(e => msg.textContent = e.message);

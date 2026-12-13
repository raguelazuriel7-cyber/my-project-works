const $ = id => document.getElementById(id);
const STATUSES = ['PLACED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'];
let foods = [];
let cart = {};
let user = JSON.parse(sessionStorage.getItem('user') || 'null');

async function call(url, method = 'GET', body) {
  const headers = { 'Content-Type': 'application/json' };
  if (user) headers.Authorization = 'Bearer ' + user.token;
  const res = await fetch('/api' + url, { method, headers, body: body && JSON.stringify(body) });
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (!res.ok) {
    if (res.status === 401 && user) setUser(null);
    throw new Error(data?.error || 'Request failed');
  }
  return data;
}

// textContent keeps user input from running as HTML
function el(tag, text = '', props = {}) {
  return Object.assign(document.createElement(tag), { textContent: text }, props);
}
function row(text, ...controls) {
  const d = el('div', '', { className: 'row' });
  d.append(el('span', text), ...controls);
  return d;
}
function btn(label, onclick, disabled = false) {
  return el('button', label, { onclick, disabled, type: 'button' });
}
const say = text => ($('msg').textContent = text);
const guard = fn => async (...args) => {
  try { await fn(...args); } catch (e) { say(e.message); }
};

function setUser(u) {
  user = u;
  if (u) sessionStorage.setItem('user', JSON.stringify(u));
  else sessionStorage.removeItem('user');
  $('ordersBtn').hidden = !u || u.role === 'admin';
  $('adminBtn').hidden = u?.role !== 'admin';
  $('accountBtn').textContent = u ? `Logout (${u.name})` : 'Login';
}

const show = guard(async view => {
  say('');
  document.querySelectorAll('section').forEach(s => s.classList.toggle('active', s.id === view));
  if (view === 'menu') await loadFoods();
  if (view === 'cart') drawCart();
  if (view === 'orders') drawOrders($('orderList'), await call('/orders'));
  if (view === 'admin') await drawAdmin();
});

async function loadFoods() {
  foods = await call('/foods');
  const selected = $('category').value;
  const names = ['All', ...new Set(foods.map(f => f.category))];
  $('category').replaceChildren(...names.map(n => el('option', n)));
  if (names.includes(selected)) $('category').value = selected;
  drawFoods();
}

function drawFoods() {
  const q = $('search').value.toLowerCase(), cat = $('category').value;
  const list = foods.filter(f => f.name.toLowerCase().includes(q) && (cat === 'All' || f.category === cat));
  $('foods').replaceChildren(...list.map(f => {
    const card = el('article', '', { className: 'card' });
    card.append(el('h3', f.name), el('p', `${f.category} · Rs ${f.price}`),
      btn(f.available ? 'Add to cart' : 'Sold out', () => { change(f.id, 1); say(f.name + ' added'); }, !f.available));
    return card;
  }));
}

function change(id, by) {
  cart[id] = Math.min(20, (cart[id] || 0) + by);
  if (cart[id] <= 0) delete cart[id];
  $('count').textContent = Object.values(cart).reduce((a, b) => a + b, 0);
}

function drawCart() {
  let total = 0;
  const rows = Object.entries(cart).map(([id, qty]) => {
    const f = foods.find(x => x.id === Number(id));
    total += f.price * qty;
    return row(`${f.name} × ${qty} = Rs ${f.price * qty}`,
      btn('−', () => { change(id, -1); drawCart(); }), btn('+', () => { change(id, 1); drawCart(); }));
  });
  $('cartItems').replaceChildren(...(rows.length ? rows : [el('p', 'Cart is empty')]), el('h3', 'Total: Rs ' + total));
  $('checkout').hidden = !rows.length;
}

function drawOrders(box, orders) {
  const isAdmin = user?.role === 'admin';
  box.replaceChildren(...orders.map(o => {
    const card = el('article', '', { className: 'card' });
    card.append(el('h3', `Order #${o.id} · Rs ${o.total}`),
      el('p', o.items.map(i => `${i.name} × ${i.qty}`).join(', ')),
      el('p', `${isAdmin ? o.customer + ' · ' + o.phone + ' · ' : ''}${o.address}`));
    if (isAdmin) {
      const select = el('select');
      select.append(...STATUSES.map(s => el('option', s)));
      select.value = o.status;
      select.onchange = guard(async () => {
        await call('/orders/' + o.id, 'PUT', { status: select.value });
        await drawAdmin();
      });
      card.append(select);
    } else {
      card.append(row('Status: ' + o.status, btn('Refresh', () => show('orders'))));
      if (o.status === 'PLACED') card.append(btn('Cancel order', guard(async () => {
        await call(`/orders/${o.id}/cancel`, 'POST');
        await show('orders');
      })));
    }
    return card;
  }));
  if (!orders.length) box.append(el('p', 'No orders yet'));
}

async function drawAdmin() {
  const [menu, orders] = [await call('/foods'), await call('/orders')];
  const sales = orders.filter(o => o.status === 'DELIVERED').reduce((s, o) => s + o.total, 0);
  $('sales').textContent = `Total orders: ${orders.length} · Delivered sales: Rs ${sales}`;
  const save = guard(async f => { await call('/foods/' + f.id, 'PUT', f); await drawAdmin(); });
  $('adminFoods').replaceChildren(...menu.map(f => row(`${f.name} · Rs ${f.price}`,
    btn('Change price', () => {
      const price = prompt('New price for ' + f.name, f.price);
      if (price) save({ ...f, price: Number(price) });
    }),
    btn(f.available ? 'Mark sold out' : 'Mark available', () => save({ ...f, available: f.available ? 0 : 1 })))));
  drawOrders($('adminOrders'), orders);
}

document.querySelector('nav').onclick = guard(async e => {
  const view = e.target.closest('button')?.dataset.view;
  if (!view) return;
  if (view === 'account' && user) {
    await call('/logout', 'POST');
    setUser(null);
    cart = {};
    change(0, 0);
    return show('menu');
  }
  show(view);
});

$('search').oninput = drawFoods;
$('category').onchange = drawFoods;

$('checkout').onsubmit = guard(async e => {
  e.preventDefault();
  if (!user) { await show('account'); return say('Login to place your order'); }
  const items = Object.entries(cart).map(([id, qty]) => ({ id: Number(id), qty }));
  await call('/orders', 'POST', { ...Object.fromEntries(new FormData(e.target)), items });
  cart = {};
  change(0, 0);
  e.target.reset();
  await show('orders');
  say('Order placed!');
});

$('foodForm').onsubmit = guard(async e => {
  e.preventDefault();
  await call('/foods', 'POST', Object.fromEntries(new FormData(e.target)));
  e.target.reset();
  await drawAdmin();
});

$('auth').onsubmit = guard(async e => {
  e.preventDefault();
  const path = e.submitter?.value === 'register' ? '/register' : '/login';
  setUser(await call(path, 'POST', Object.fromEntries(new FormData(e.target))));
  e.target.reset();
  await show(Object.keys(cart).length ? 'cart' : 'menu');
});

setUser(user);
show('menu');

const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const db = new DatabaseSync(process.env.DB_FILE || path.join(__dirname, '../database/data.db'));
db.exec('PRAGMA foreign_keys = ON');
db.exec(fs.readFileSync(path.join(__dirname, '../database/schema.sql'), 'utf8'));

const STATUSES = ['PLACED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'];
const get = (sql, ...a) => db.prepare(sql).get(...a);
const all = (sql, ...a) => db.prepare(sql).all(...a);
const run = (sql, ...a) => db.prepare(sql).run(...a);
const clean = v => (typeof v === 'string' ? v.trim().slice(0, 200) : '');
const hashOf = (password, salt) => crypto.scryptSync(password, salt, 64).toString('hex');

function createUser(name, email, password, role) {
  const salt = crypto.randomBytes(16).toString('hex');
  return Number(run('INSERT INTO users (name, email, salt, hash, role) VALUES (?, ?, ?, ?, ?)',
    name, email, salt, hashOf(password, salt), role).lastInsertRowid);
}

// First run: create the admin account and a sample menu
if (!get("SELECT 1 FROM users WHERE role = 'admin'")) {
  const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(6).toString('hex');
  createUser('Admin', 'admin@food.local', password, 'admin');
  console.log(`Admin login (shown only once): admin@food.local / ${password}`);
}
if (!get('SELECT 1 FROM foods')) {
  [['Masala Dosa', 'Breakfast', 60], ['Idli (4)', 'Breakfast', 40], ['Chicken Biryani', 'Meals', 180],
   ['Veg Meals', 'Meals', 100], ['Paneer Fried Rice', 'Meals', 130], ['Samosa (2)', 'Snacks', 30],
   ['Filter Coffee', 'Drinks', 25], ['Lime Juice', 'Drinks', 35]]
    .forEach(f => run('INSERT INTO foods (name, category, price) VALUES (?, ?, ?)', ...f));
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));
const fail = (res, code, error) => res.status(code).json({ error });

function login(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  run('INSERT INTO sessions (token, user_id) VALUES (?, ?)', token, userId);
  const user = get('SELECT name, role FROM users WHERE id = ?', userId);
  res.json({ token, ...user });
}

app.post('/api/register', (req, res) => {
  const name = clean(req.body?.name), email = clean(req.body?.email).toLowerCase();
  const password = clean(req.body?.password);
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || password.length < 6)
    return fail(res, 400, 'Enter name, valid email and password (min 6 characters)');
  if (get('SELECT 1 FROM users WHERE email = ?', email)) return fail(res, 409, 'Email already registered');
  login(res, createUser(name, email, password, 'customer'));
});

app.post('/api/login', (req, res) => {
  const user = get('SELECT * FROM users WHERE email = ?', clean(req.body?.email).toLowerCase());
  if (!user || hashOf(clean(req.body?.password), user.salt) !== user.hash)
    return fail(res, 401, 'Wrong email or password');
  login(res, user.id);
});

app.get('/api/foods', (req, res) => res.json(all('SELECT * FROM foods ORDER BY category, name')));

// Everything below needs login
app.use('/api', (req, res, next) => {
  req.token = (req.headers.authorization || '').replace('Bearer ', '');
  req.user = get('SELECT u.id, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?', req.token);
  if (!req.user) return fail(res, 401, 'Please login');
  next();
});
const adminOnly = (req, res, next) => (req.user.role === 'admin' ? next() : fail(res, 403, 'Admin only'));

app.post('/api/logout', (req, res) => {
  run('DELETE FROM sessions WHERE token = ?', req.token);
  res.sendStatus(204);
});

app.post('/api/orders', (req, res) => {
  const address = clean(req.body?.address), phone = clean(req.body?.phone);
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!address || !/^\d{10}$/.test(phone)) return fail(res, 400, 'Enter address and 10 digit phone');
  // Prices come from the database, never from the browser
  const lines = items.map(i => ({
    food: get('SELECT * FROM foods WHERE id = ? AND available = 1', Number(i?.id) || 0),
    qty: Number(i?.qty)
  }));
  if (!lines.length || lines.some(l => !l.food || !Number.isInteger(l.qty) || l.qty < 1 || l.qty > 20))
    return fail(res, 400, 'Cart is empty or has an invalid item');
  const total = lines.reduce((sum, l) => sum + l.food.price * l.qty, 0);
  db.exec('BEGIN');
  try {
    const id = Number(run('INSERT INTO orders (user_id, address, phone, total) VALUES (?, ?, ?, ?)',
      req.user.id, address, phone, total).lastInsertRowid);
    lines.forEach(l => run('INSERT INTO order_items VALUES (?, ?, ?, ?)', id, l.food.name, l.food.price, l.qty));
    db.exec('COMMIT');
    res.status(201).json({ id, total });
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
});

app.get('/api/orders', (req, res) => {
  const base = 'SELECT o.*, u.name AS customer FROM orders o JOIN users u ON u.id = o.user_id';
  const orders = req.user.role === 'admin'
    ? all(base + ' ORDER BY o.id DESC')
    : all(base + ' WHERE o.user_id = ? ORDER BY o.id DESC', req.user.id);
  orders.forEach(o => { o.items = all('SELECT name, qty FROM order_items WHERE order_id = ?', o.id); });
  res.json(orders);
});

app.post('/api/orders/:id/cancel', (req, res) => {
  const r = run("UPDATE orders SET status = 'CANCELLED' WHERE id = ? AND user_id = ? AND status = 'PLACED'",
    Number(req.params.id) || 0, req.user.id);
  if (!r.changes) return fail(res, 409, 'This order cannot be cancelled');
  res.sendStatus(204);
});

app.put('/api/orders/:id', adminOnly, (req, res) => {
  if (!STATUSES.includes(req.body?.status)) return fail(res, 400, 'Invalid status');
  const r = run('UPDATE orders SET status = ? WHERE id = ?', req.body.status, Number(req.params.id) || 0);
  if (!r.changes) return fail(res, 404, 'Order not found');
  res.sendStatus(204);
});

function foodInput(body) {
  const name = clean(body?.name), category = clean(body?.category), price = Number(body?.price);
  return name && category && Number.isInteger(price) && price > 0
    ? [name, category, price, body.available === 0 ? 0 : 1] : null;
}

app.post('/api/foods', adminOnly, (req, res) => {
  const f = foodInput(req.body);
  if (!f) return fail(res, 400, 'Enter name, category and price');
  run('INSERT INTO foods (name, category, price, available) VALUES (?, ?, ?, ?)', ...f);
  res.sendStatus(201);
});

app.put('/api/foods/:id', adminOnly, (req, res) => {
  const f = foodInput(req.body);
  if (!f) return fail(res, 400, 'Enter name, category and price');
  const r = run('UPDATE foods SET name = ?, category = ?, price = ?, available = ? WHERE id = ?',
    ...f, Number(req.params.id) || 0);
  if (!r.changes) return fail(res, 404, 'Food not found');
  res.sendStatus(204);
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log('Open http://localhost:' + port));

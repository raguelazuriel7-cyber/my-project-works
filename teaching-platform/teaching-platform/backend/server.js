const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');

const db = new DatabaseSync(process.env.DB_FILE || path.join(__dirname, '../database/data.db'));
db.exec('PRAGMA foreign_keys = ON');
db.exec(fs.readFileSync(path.join(__dirname, '../database/schema.sql'), 'utf8'));

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

const clean = v => (typeof v === 'string' ? v.trim().slice(0, 300) : '');

app.get('/api/courses', (req, res) => {
  res.json(db.prepare(`SELECT c.*, COUNT(e.id) AS students FROM courses c
    LEFT JOIN enrollments e ON e.course_id = c.id GROUP BY c.id ORDER BY c.id`).all());
});

app.post('/api/courses', (req, res) => {
  const [title, teacher, description] = ['title', 'teacher', 'description'].map(k => clean(req.body?.[k]));
  if (!title || !teacher || !description) return res.status(400).json({ error: 'Fill all fields' });
  const r = db.prepare('INSERT INTO courses (title, teacher, description) VALUES (?, ?, ?)')
    .run(title, teacher, description);
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

app.delete('/api/courses/:id', (req, res) => {
  const r = db.prepare('DELETE FROM courses WHERE id = ?').run(Number(req.params.id) || 0);
  if (!r.changes) return res.status(404).json({ error: 'Course not found' });
  res.sendStatus(204);
});

app.post('/api/courses/:id/enroll', (req, res) => {
  const id = Number(req.params.id) || 0;
  const student = clean(req.body?.student);
  const email = clean(req.body?.email).toLowerCase();
  if (!student || !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Enter name and valid email' });
  if (!db.prepare('SELECT 1 FROM courses WHERE id = ?').get(id)) return res.status(404).json({ error: 'Course not found' });
  try {
    db.prepare('INSERT INTO enrollments (course_id, student, email) VALUES (?, ?, ?)').run(id, student, email);
  } catch {
    return res.status(409).json({ error: 'Already enrolled' });
  }
  res.sendStatus(201);
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log('Open http://localhost:' + port));

const box = document.getElementById('courses');
const msg = document.getElementById('msg');

async function call(url, method = 'GET', body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body)
  });
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (!res.ok) throw new Error(data?.error || 'Request failed');
  return data;
}

// textContent keeps user input from running as HTML
function el(tag, text, props = {}) {
  return Object.assign(document.createElement(tag), { textContent: text }, props);
}

async function run(action, success) {
  try {
    await action();
    await load();
    msg.textContent = success;
  } catch (e) {
    msg.textContent = e.message;
  }
}

async function load() {
  const list = await call('/api/courses');
  box.replaceChildren();
  if (!list.length) box.append(el('p', 'No courses yet. Add one below.'));
  for (const c of list) {
    const card = el('article', '', { className: 'card' });
    const form = el('form', '');
    form.append(
      el('input', '', { name: 'student', placeholder: 'Your name', required: true }),
      el('input', '', { name: 'email', type: 'email', placeholder: 'Email', required: true }),
      el('button', 'Enroll')
    );
    form.onsubmit = e => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(form));
      run(() => call(`/api/courses/${c.id}/enroll`, 'POST', body), 'Enrolled in ' + c.title);
    };
    const del = el('button', 'Delete course', { className: 'del' });
    del.onclick = () => confirm('Delete this course?') &&
      run(() => call('/api/courses/' + c.id, 'DELETE'), 'Course deleted');
    card.append(
      el('h3', c.title),
      el('p', `By ${c.teacher} · ${c.students} student(s)`),
      el('p', c.description),
      form, del
    );
    box.append(card);
  }
}

const addForm = document.getElementById('form');
addForm.onsubmit = e => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(addForm));
  run(async () => { await call('/api/courses', 'POST', body); addForm.reset(); }, 'Course added');
};

load().catch(e => msg.textContent = e.message);

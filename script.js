'use strict';

/* ================= Хранилище ================= */
const KEYS = { tasks: 'todo.tasks', theme: 'todo.theme', profile: 'todo.profile', sidebar: 'todo.sidebarClosed' };

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch (e) {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) { /* хранилище недоступно — работаем только в памяти */ }
}

/* ================= Состояние ================= */
const state = {
  tasks: load(KEYS.tasks, [
    { id: 1, text: 'Сделать презентацию', done: false },
    { id: 2, text: 'Купить продукты', done: true },
    { id: 3, text: 'Позвонить маме', done: false }
  ]),
  filter: 'all',
  editingId: null,
  profile: load(KEYS.profile, { name: 'Iskander', email: 'name@example.com' })
};

/* ================= Элементы ================= */
const $ = (sel) => document.querySelector(sel);
const els = {
  body: document.body,
  sidebar: $('#sidebar'),
  backdrop: $('#backdrop'),
  menuToggle: $('#menuToggle'),
  themeToggle: $('#themeToggle'),
  addForm: $('#addForm'),
  input: $('#taskInput'),
  list: $('#taskList'),
  empty: $('#empty'),
  left: $('#tasksLeft'),
  filters: document.querySelectorAll('.filter'),
  clearDone: $('#clearDone'),
  menuTasks: $('#menuTasks'),
  menuSettings: $('#menuSettings'),
  dialog: $('#settingsDialog'),
  settingsForm: $('#settingsForm'),
  nameInput: $('#nameInput'),
  emailInput: $('#emailInput'),
  settingsCancel: $('#settingsCancel'),
  clearAll: $('#clearAll'),
  avatar: $('#avatar'),
  profileName: $('#profileName'),
  profileEmail: $('#profileEmail')
};

const isMobile = () => window.matchMedia('(max-width: 900px)').matches;

/* ================= SVG-иконки (создаются без innerHTML для текста пользователя) ================= */
const SVG_NS = 'http://www.w3.org/2000/svg';

function icon(paths, extra) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  if (extra) svg.setAttribute('class', extra);
  paths.forEach((p) => {
    const el = document.createElementNS(SVG_NS, p.tag || 'path');
    Object.entries(p.attrs || { d: p }).forEach(([k, v]) => el.setAttribute(k, v));
    svg.appendChild(el);
  });
  return svg;
}

const ICONS = {
  boxEmpty: () => icon([{ tag: 'rect', attrs: { x: 3, y: 3, width: 18, height: 18, rx: 2 } }], 'box-empty'),
  boxDone: () => icon([
    { tag: 'rect', attrs: { x: 3, y: 3, width: 18, height: 18, rx: 2, fill: 'currentColor' } },
    { tag: 'path', attrs: { d: 'm9 12 2 2 4-4' } }
  ], 'box-done'),
  pencil: () => icon([
    { attrs: { d: 'M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z' } },
    { attrs: { d: 'm15 5 4 4' } }
  ]),
  trash: () => icon([
    { attrs: { d: 'M3 6h18' } },
    { attrs: { d: 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6' } },
    { attrs: { d: 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' } }
  ])
};

/* ================= Рендер ================= */
function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}

function visibleTasks() {
  if (state.filter === 'active') return state.tasks.filter((t) => !t.done);
  if (state.filter === 'done') return state.tasks.filter((t) => t.done);
  return state.tasks;
}

function makeButton(className, label, iconEl, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.setAttribute('aria-label', label);
  b.title = label;
  b.appendChild(iconEl);
  b.addEventListener('click', onClick);
  return b;
}

function renderTask(task) {
  const li = document.createElement('li');
  li.className = 'task' + (task.done ? ' is-done' : '');
  li.dataset.id = task.id;

  const check = makeButton('check', task.done ? 'Отметить как невыполненную' : 'Отметить как выполненную', ICONS.boxEmpty(), () => toggle(task.id));
  check.appendChild(ICONS.boxDone());
  check.setAttribute('aria-pressed', String(task.done));
  li.appendChild(check);

  if (state.editingId === task.id) {
    const input = document.createElement('input');
    input.className = 'edit-input';
    input.type = 'text';
    input.maxLength = 120;
    input.value = task.text;
    input.setAttribute('aria-label', 'Изменить задачу');
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') commitEdit(task.id, input.value);
      if (e.key === 'Escape') cancelEdit();
    });
    input.addEventListener('blur', () => commitEdit(task.id, input.value));
    li.appendChild(input);
    requestAnimationFrame(() => { input.focus(); input.select(); });
  } else {
    const text = document.createElement('span');
    text.className = 'task-text';
    text.textContent = task.text;           // textContent — защита от HTML-инъекций
    text.addEventListener('dblclick', () => startEdit(task.id));
    li.appendChild(text);
  }

  const actions = document.createElement('div');
  actions.className = 'actions';
  actions.appendChild(makeButton('edit', 'Редактировать', ICONS.pencil(), () => startEdit(task.id)));
  actions.appendChild(makeButton('delete', 'Удалить', ICONS.trash(), () => remove(task.id)));
  li.appendChild(actions);

  return li;
}

function render() {
  const items = visibleTasks();
  els.list.replaceChildren(...items.map(renderTask));
  els.empty.hidden = items.length > 0;
  els.empty.textContent = state.tasks.length === 0
    ? 'Задач пока нет. Добавьте первую!'
    : 'В этом списке пока ничего нет.';

  const left = state.tasks.filter((t) => !t.done).length;
  els.left.textContent = left + ' ' + plural(left, 'задача осталась', 'задачи осталось', 'задач осталось');

  els.filters.forEach((btn) => {
    const on = btn.dataset.filter === state.filter;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', String(on));
  });

  els.clearDone.hidden = !state.tasks.some((t) => t.done);
}

function persist() { save(KEYS.tasks, state.tasks); }

/* ================= Действия ================= */
function add(text) {
  const clean = text.trim();
  if (!clean) return false;
  const id = state.tasks.reduce((max, t) => Math.max(max, t.id), 0) + 1;
  state.tasks.push({ id, text: clean, done: false });
  persist();
  render();
  return true;
}

function toggle(id) {
  const t = state.tasks.find((x) => x.id === id);
  if (!t) return;
  t.done = !t.done;
  persist();
  render();
}

function remove(id) {
  state.tasks = state.tasks.filter((x) => x.id !== id);
  if (state.editingId === id) state.editingId = null;
  persist();
  render();
}

function startEdit(id) {
  state.editingId = id;
  render();
}

function commitEdit(id, value) {
  if (state.editingId !== id) return;      // уже сохранено (Enter + blur)
  state.editingId = null;
  const t = state.tasks.find((x) => x.id === id);
  const clean = value.trim();
  if (t && clean) t.text = clean;
  persist();
  render();
}

function cancelEdit() {
  state.editingId = null;
  render();
}

/* ================= Форма добавления ================= */
els.addForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (add(els.input.value)) {
    els.input.value = '';
  } else {
    els.input.focus();
  }
});

/* ================= Фильтры и очистка ================= */
els.filters.forEach((btn) => btn.addEventListener('click', () => {
  state.filter = btn.dataset.filter;
  render();
}));

els.clearDone.addEventListener('click', () => {
  state.tasks = state.tasks.filter((t) => !t.done);
  persist();
  render();
});

/* ================= Тема ================= */
function applyTheme(theme) {
  if (theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  else document.documentElement.removeAttribute('data-theme');
}

function initTheme() {
  let theme = load(KEYS.theme, null);
  if (!theme) theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  applyTheme(theme);
}

els.themeToggle.addEventListener('click', () => {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  save(KEYS.theme, next);
});

/* ================= Сайдбар ================= */
function setSidebar(open) {
  els.body.classList.toggle('sidebar-closed', !open);
  els.menuToggle.setAttribute('aria-expanded', String(open));
  els.backdrop.hidden = !(open && isMobile());
  if (!isMobile()) save(KEYS.sidebar, !open);
}

function initSidebar() {
  const closed = isMobile() ? true : load(KEYS.sidebar, false);
  setSidebar(!closed);
}

els.menuToggle.addEventListener('click', () => setSidebar(els.body.classList.contains('sidebar-closed')));
els.backdrop.addEventListener('click', () => setSidebar(false));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && isMobile() && !els.body.classList.contains('sidebar-closed')) setSidebar(false);
});
window.matchMedia('(max-width: 900px)').addEventListener('change', initSidebar);

els.menuTasks.addEventListener('click', () => {
  if (isMobile()) setSidebar(false);
  els.input.focus();
});

/* ================= Профиль и настройки ================= */
function renderProfile() {
  els.profileName.textContent = state.profile.name;
  els.profileEmail.textContent = state.profile.email;
  els.avatar.textContent = (state.profile.name.trim()[0] || '?').toUpperCase();
}

els.menuSettings.addEventListener('click', () => {
  els.nameInput.value = state.profile.name;
  els.emailInput.value = state.profile.email;
  if (isMobile()) setSidebar(false);
  els.dialog.showModal();
});

els.settingsCancel.addEventListener('click', () => els.dialog.close());

els.settingsForm.addEventListener('submit', () => {
  state.profile = {
    name: els.nameInput.value.trim() || 'Пользователь',
    email: els.emailInput.value.trim() || 'name@example.com'
  };
  save(KEYS.profile, state.profile);
  renderProfile();
});

els.clearAll.addEventListener('click', () => {
  if (!state.tasks.length || window.confirm('Удалить все задачи?')) {
    state.tasks = [];
    persist();
    render();
    els.dialog.close();
  }
});

els.dialog.addEventListener('click', (e) => { if (e.target === els.dialog) els.dialog.close(); });

/* ================= Старт ================= */
initTheme();
initSidebar();
renderProfile();
render();

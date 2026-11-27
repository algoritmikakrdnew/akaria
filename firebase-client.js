import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js';
import {
  getFirestore,
  doc,
  setDoc,
  onSnapshot,
} from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js';
import { firebaseConfig, adminEmail } from './firebase-config.js';

const KEY = 'akaria-site-v1';
const initial = {
  words: [
    { ru: 'солнце', ak: 'shara' },
    { ru: 'вода', ak: 'neri' },
    { ru: 'дом', ak: 'tavar' },
    { ru: 'друг', ak: 'mel' },
  ],
  info: {
    intro: 'Небольшая страна между Египтом, Ливией и Суданом. Здесь пески Сахары встречаются с древними караванными путями и берегами внутреннего моря.',
    capital: 'Нур-Хадир',
    population: '1,2 млн',
    area: '48 600 км²',
  },
  fields: [
    { name: 'Официальный язык', value: 'Акарский' },
    { name: 'Денежная единица', value: 'динар' },
    { name: 'День основания', value: '12 день месяца Сахар' },
  ],
  flag: '',
};
const $ = (id) => document.getElementById(id);
let data = initial;
let logged = false;
let db = null;
let auth = null;
let cloud = false;

try {
  data = { ...initial, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
} catch {
  data = initial;
}

function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('on');
  setTimeout(() => $('toast').classList.remove('on'), 3200);
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char]);
}

async function save() {
  localStorage.setItem(KEY, JSON.stringify(data));
  if (!cloud || !logged) return;
  try {
    await setDoc(doc(db, 'public', 'site'), data);
  } catch (error) {
    toast(`Не удалось сохранить в Firebase: ${error.message}`);
  }
}

function renderAdmin() {
  $('adminWords').innerHTML = data.words.map((word, index) => `
    <div class="entry-admin">
      <span>${escapeHtml(word.ru)} — ${escapeHtml(word.ak)}</span>
      <button class="danger" data-del="${index}">Удалить</button>
    </div>
  `).join('') || '<div class="empty">Слов пока нет.</div>';

  $('adminWords').querySelectorAll('[data-del]').forEach((button) => {
    button.onclick = async () => {
      data.words.splice(Number(button.dataset.del), 1);
      await save();
      render();
    };
  });

  $('fIntro').value = data.info.intro;
  $('fCapital').value = data.info.capital;
  $('fPopulation').value = data.info.population;
  $('fArea').value = data.info.area;
  $('customFields').innerHTML = data.fields.map((field, index) => `
    <div class="formgrid" style="margin-bottom:8px">
      <label class="field">Название поля<input data-name="${index}" value="${escapeHtml(field.name)}"></label>
      <label class="field">Значение<input data-value="${index}" value="${escapeHtml(field.value)}"></label>
    </div>
  `).join('');
}

function render() {
  $('intro').textContent = data.info.intro;
  $('capital').textContent = data.info.capital;
  $('population').textContent = data.info.population;
  $('area').textContent = data.info.area;
  $('wordCount').textContent = `${data.words.length} слов`;
  $('flagView').outerHTML = data.flag
    ? `<img class="flag" id="flagView" src="${data.flag}" alt="Флаг Акарии">`
    : '<div id="flagView" class="flag-placeholder">✦</div>';

  const query = $('search').value.toLowerCase();
  const words = data.words.filter((word) => `${word.ru}${word.ak}`.toLowerCase().includes(query));
  $('words').innerHTML = words.length
    ? words.map((word) => `<div class="word"><b>${escapeHtml(word.ru)}</b><span>${escapeHtml(word.ak)}</span></div>`).join('')
    : '<div class="empty">Пока ничего не найдено.</div>';
  $('factGrid').innerHTML = data.fields.map((field) => `
    <div class="fact"><small>${escapeHtml(field.name)}</small><p>${escapeHtml(field.value)}</p></div>
  `).join('');
  if (logged) renderAdmin();
}

$('adminBtn').onclick = () => {
  $('modal').classList.add('show');
  $('loginArea').style.display = logged ? 'none' : 'block';
  $('editor').style.display = logged ? 'block' : 'none';
};
$('close').onclick = () => $('modal').classList.remove('show');
$('modal').onclick = (event) => {
  if (event.target === $('modal')) $('modal').classList.remove('show');
};
$('loginBtn').onclick = async () => {
  if (!cloud) return toast('Сначала настройте Firebase.');
  try {
    const result = await signInWithPopup(auth, new GoogleAuthProvider());
    if (result.user.email?.toLowerCase() !== adminEmail.toLowerCase()) {
      await signOut(auth);
      toast('Этому Google-аккаунту не разрешено редактирование.');
      return;
    }
    toast('Вход выполнен');
  } catch (error) {
    toast(`Не удалось войти: ${error.message}`);
  }
};
$('addWord').onclick = async () => {
  const ru = $('ru').value.trim();
  const ak = $('ak').value.trim();
  if (!ru || !ak) return toast('Заполните оба поля');
  data.words.unshift({ ru, ak });
  $('ru').value = '';
  $('ak').value = '';
  await save();
  render();
  toast('Слово добавлено');
};
$('search').oninput = render;
$('saveInfo').onclick = async () => {
  data.info = {
    intro: $('fIntro').value.trim(),
    capital: $('fCapital').value.trim(),
    population: $('fPopulation').value.trim(),
    area: $('fArea').value.trim(),
  };
  data.fields = [...$('customFields').querySelectorAll('[data-name]')]
    .map((nameInput, index) => ({
      name: nameInput.value.trim(),
      value: $('customFields').querySelector(`[data-value="${index}"]`).value.trim(),
    }))
    .filter((field) => field.name);
  await save();
  render();
  toast('Сведения сохранены');
};
$('addField').onclick = async () => {
  data.fields.push({ name: 'Новое поле', value: 'Заполните значение' });
  await save();
  renderAdmin();
};
$('flagFile').onchange = () => {
  const file = $('flagFile').files[0];
  if (!file) return;
  if (file.size > 500000) return toast('Выберите изображение меньше 500 КБ');
  const reader = new FileReader();
  reader.onload = async () => {
    data.flag = reader.result;
    await save();
    render();
    toast('Флаг загружен');
  };
  reader.readAsDataURL(file);
};
$('removeFlag').onclick = async () => {
  data.flag = '';
  await save();
  render();
};
$('logout').onclick = async () => {
  if (auth) await signOut(auth);
  logged = false;
  $('editor').style.display = 'none';
  $('loginArea').style.display = 'block';
  toast('Вы вышли из панели');
};
$('export').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  link.download = 'akaria-data.json';
  link.click();
  URL.revokeObjectURL(link.href);
};
$('importFile').onchange = async () => {
  const file = $('importFile').files[0];
  if (!file) return;
  try {
    const imported = JSON.parse(await file.text());
    if (!Array.isArray(imported.words) || !imported.info) throw new Error('invalid data');
    data = { ...initial, ...imported };
    await save();
    render();
    toast('Данные загружены');
  } catch {
    toast('Не удалось прочитать файл');
  }
};

if (firebaseConfig.apiKey && firebaseConfig.projectId) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  cloud = true;
  onSnapshot(doc(db, 'public', 'site'), (snapshot) => {
    if (snapshot.exists()) data = { ...initial, ...snapshot.data() };
    render();
  }, (error) => toast(`Ошибка загрузки общих данных: ${error.message}`));
  onAuthStateChanged(auth, (user) => {
    logged = Boolean(user && user.emailVerified && user.email?.toLowerCase() === adminEmail.toLowerCase());
    $('loginArea').style.display = logged ? 'none' : 'block';
    $('editor').style.display = logged ? 'block' : 'none';
    if (logged) renderAdmin();
  });
}
render();

// ---------- state ----------

let quizzes = [];
let currentQuiz = null; // { id, title } of the quiz currently being edited or played

let questions = [];
let editingId = null; // null = adding new question

let quizOrder = [];
let quizIndex = 0;
let quizScore = 0;
let hasAnswered = false;

// ---------- view helpers ----------

const views = {
  home: document.getElementById('view-home'),
  quizForm: document.getElementById('view-quiz-form'),
  edit: document.getElementById('view-edit'),
  form: document.getElementById('view-form'),
  quiz: document.getElementById('view-quiz'),
  noQuestions: document.getElementById('view-no-questions'),
  results: document.getElementById('view-results'),
};

function showView(name) {
  Object.values(views).forEach((v) => v.classList.add('hidden'));
  views[name].classList.remove('hidden');
}

// ---------- API helpers ----------

async function apiGetQuizzes() {
  const res = await fetch('/api/quizzes');
  if (!res.ok) throw new Error('Failed to load quizzes');
  return res.json();
}

async function apiCreateQuiz(title) {
  const res = await fetch('/api/quizzes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  });
  if (!res.ok) throw new Error('Failed to create quiz');
  return res.json();
}

async function apiDeleteQuiz(id) {
  const res = await fetch(`/api/quizzes/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete quiz');
}

async function apiGetQuestions(quizId) {
  const res = await fetch(`/api/quizzes/${quizId}/questions`);
  if (!res.ok) throw new Error('Failed to load questions');
  return res.json();
}

async function apiAddQuestion(quizId, payload) {
  const res = await fetch(`/api/quizzes/${quizId}/questions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Failed to add question');
  return res.json();
}

async function apiEditQuestion(id, payload) {
  const res = await fetch(`/api/questions/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Failed to update question');
  return res.json();
}

async function apiDeleteQuestion(id) {
  const res = await fetch(`/api/questions/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete question');
}

async function apiLogScore(score, total) {
  try {
    await fetch('/api/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        score,
        total,
        quizId: currentQuiz ? currentQuiz.id : null,
        quizTitle: currentQuiz ? currentQuiz.title : null,
      }),
    });
  } catch (err) {
    // Non-critical — quiz still works if score logging fails
    console.warn('Could not log score', err);
  }
}

// ---------- accueil : liste des quiz ----------

async function loadAndRenderQuizList() {
  quizzes = await apiGetQuizzes();
  const list = document.getElementById('quiz-list');
  const emptyMsg = document.getElementById('home-empty-msg');
  list.innerHTML = '';

  if (quizzes.length === 0) {
    emptyMsg.classList.remove('hidden');
    return;
  }
  emptyMsg.classList.add('hidden');

  quizzes.forEach((q) => {
    const li = document.createElement('li');
    li.className = 'quiz-item';

    const info = document.createElement('div');
    info.className = 'quiz-item-info';

    const title = document.createElement('p');
    title.className = 'quiz-item-title';
    title.textContent = q.title;

    const count = document.createElement('p');
    count.className = 'quiz-item-count';
    count.textContent = `${q.questionCount} question${q.questionCount === 1 ? '' : 's'}`;

    info.append(title, count);

    const actions = document.createElement('div');
    actions.className = 'item-actions';

    const playBtn = document.createElement('button');
    playBtn.className = 'icon-btn';
    playBtn.textContent = 'Jouer';
    playBtn.addEventListener('click', () => startQuiz(q));

    const editBtn = document.createElement('button');
    editBtn.className = 'icon-btn';
    editBtn.textContent = 'Modifier';
    editBtn.addEventListener('click', () => openQuizEditor(q));

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'icon-btn danger';
    deleteBtn.textContent = 'Supprimer';
    deleteBtn.addEventListener('click', () => handleDeleteQuiz(q));

    actions.append(playBtn, editBtn, deleteBtn);
    li.append(info, actions);
    list.appendChild(li);
  });
}

async function handleDeleteQuiz(quiz) {
  const confirmed = window.confirm(`Supprimer « ${quiz.title} » et toutes ses questions ? Cette action est irréversible.`);
  if (!confirmed) return;
  await apiDeleteQuiz(quiz.id);
  await loadAndRenderQuizList();
}

document.getElementById('btn-back-home-1').addEventListener('click', async () => {
  await loadAndRenderQuizList();
  showView('home');
});
document.getElementById('btn-back-home-2').addEventListener('click', async () => {
  await loadAndRenderQuizList();
  showView('home');
});
document.getElementById('btn-back-home-3').addEventListener('click', async () => {
  await loadAndRenderQuizList();
  showView('home');
});

// ---------- formulaire nouveau quiz ----------

document.getElementById('btn-new-quiz').addEventListener('click', () => {
  document.getElementById('quiz-form-eyebrow').textContent = 'Nouveau Quiz';
  document.getElementById('quiz-form-title').textContent = 'Nommez votre quiz';
  document.getElementById('field-quiz-title').value = '';
  showView('quizForm');
});

document.getElementById('btn-cancel-quiz-form').addEventListener('click', async () => {
  await loadAndRenderQuizList();
  showView('home');
});

document.getElementById('quiz-name-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = document.getElementById('field-quiz-title').value.trim();
  if (!title) return;

  const quiz = await apiCreateQuiz(title);
  await openQuizEditor(quiz);
});

// ---------- modification des questions (liée à un quiz) ----------

async function openQuizEditor(quiz) {
  currentQuiz = quiz;
  await loadAndRenderQuestionList();
  showView('edit');
}

async function loadAndRenderQuestionList() {
  document.getElementById('edit-quiz-eyebrow').textContent = currentQuiz.title;
  document.getElementById('edit-quiz-heading').textContent = 'Modifier les questions';

  questions = await apiGetQuestions(currentQuiz.id);
  const list = document.getElementById('question-list');
  const emptyMsg = document.getElementById('edit-empty-msg');
  list.innerHTML = '';

  if (questions.length === 0) {
    emptyMsg.classList.remove('hidden');
    return;
  }
  emptyMsg.classList.add('hidden');

  questions.forEach((q) => {
    const li = document.createElement('li');
    li.className = 'question-item';

    const p = document.createElement('p');
    p.textContent = q.question;

    const actions = document.createElement('div');
    actions.className = 'item-actions';

    const editBtn = document.createElement('button');
    editBtn.className = 'icon-btn';
    editBtn.textContent = 'Modifier';
    editBtn.addEventListener('click', () => openForm(q));

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'icon-btn danger';
    deleteBtn.textContent = 'Supprimer';
    deleteBtn.addEventListener('click', () => handleDelete(q.id));

    actions.append(editBtn, deleteBtn);
    li.append(p, actions);
    list.appendChild(li);
  });
}

async function handleDelete(id) {
  const confirmed = window.confirm('Supprimer cette question ? Cette action est irréversible.');
  if (!confirmed) return;
  await apiDeleteQuestion(id);
  await loadAndRenderQuestionList();
}

// ---------- formulaire ajout / modification de question ----------

document.getElementById('btn-add').addEventListener('click', () => openForm(null));
document.getElementById('btn-cancel-form').addEventListener('click', async () => {
  await loadAndRenderQuestionList();
  showView('edit');
});

function openForm(question) {
  editingId = question ? question.id : null;
  document.getElementById('form-eyebrow').textContent = question ? 'Modifier la Question' : 'Nouvelle Question';
  document.getElementById('form-title').textContent = question ? 'Modifier la question' : 'Ajouter une question';
  document.getElementById('field-question').value = question ? question.question : '';

  const wrap = document.getElementById('choices-wrap');
  wrap.innerHTML = '';

  const choices = question ? question.choices : ['', ''];
  const correctIndex = question ? question.correctIndex : 0;

  choices.forEach((choiceText, i) => addChoiceRow(choiceText, i === correctIndex));

  showView('form');
}

document.getElementById('btn-add-choice').addEventListener('click', () => {
  const wrap = document.getElementById('choices-wrap');
  if (wrap.children.length >= 6) return;
  addChoiceRow('', false);
});

function addChoiceRow(value, checked) {
  const wrap = document.getElementById('choices-wrap');
  const row = document.createElement('div');
  row.className = 'choice-row';

  const radio = document.createElement('input');
  radio.type = 'radio';
  radio.name = 'correct-choice';
  radio.checked = checked;

  const text = document.createElement('input');
  text.type = 'text';
  text.placeholder = 'Option de réponse';
  text.value = value;
  text.required = true;

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'remove-choice';
  removeBtn.textContent = '\u00d7';
  removeBtn.title = 'Supprimer cette réponse';
  removeBtn.addEventListener('click', () => {
    if (wrap.children.length <= 2) return; // garder au moins 2 réponses
    const wasChecked = radio.checked;
    row.remove();
    if (wasChecked) {
      const firstRadio = wrap.querySelector('input[type="radio"]');
      if (firstRadio) firstRadio.checked = true;
    }
  });

  row.append(radio, text, removeBtn);
  wrap.appendChild(row);
}

document.getElementById('question-form').addEventListener('submit', async (e) => {
  e.preventDefault();

  const questionText = document.getElementById('field-question').value.trim();
  const rows = Array.from(document.querySelectorAll('.choice-row'));
  const choices = rows.map((r) => r.querySelector('input[type="text"]').value.trim());
  const correctIndex = rows.findIndex((r) => r.querySelector('input[type="radio"]').checked);

  if (!questionText || choices.some((c) => !c) || correctIndex === -1) {
    alert('Merci de remplir la question, toutes les options de réponse, et d\'indiquer la bonne réponse.');
    return;
  }

  const payload = { question: questionText, choices, correctIndex };

  if (editingId) {
    await apiEditQuestion(editingId, payload);
  } else {
    await apiAddQuestion(currentQuiz.id, payload);
  }

  editingId = null;
  await loadAndRenderQuestionList();
  showView('edit');
});

// ---------- quiz (en train de jouer) ----------

async function startQuiz(quiz) {
  currentQuiz = quiz;
  questions = await apiGetQuestions(quiz.id);
  if (questions.length === 0) {
    showView('noQuestions');
    return;
  }

  quizOrder = shuffle([...questions]);
  quizIndex = 0;
  quizScore = 0;
  showView('quiz');
  renderQuizQuestion();
}

document.getElementById('btn-go-edit').addEventListener('click', () => openQuizEditor(currentQuiz));

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function renderQuizQuestion() {
  hasAnswered = false;
  const q = quizOrder[quizIndex];

  document.getElementById('quiz-progress').textContent = `Question ${quizIndex + 1} sur ${quizOrder.length}`;
  document.getElementById('quiz-score').textContent = quizScore;
  document.getElementById('quiz-question').textContent = q.question;

  const choicesWrap = document.getElementById('quiz-choices');
  choicesWrap.innerHTML = '';

  const shuffledChoices = shuffle(
    q.choices.map((text, originalIndex) => ({ text, isCorrect: originalIndex === q.correctIndex }))
  );

  shuffledChoices.forEach((choice, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quiz-choice';
    btn.dataset.correct = choice.isCorrect ? 'true' : 'false';

    const letter = document.createElement('span');
    letter.className = 'letter';
    letter.textContent = String.fromCharCode(65 + i);

    const label = document.createElement('span');
    label.textContent = choice.text;

    btn.append(letter, label);
    btn.addEventListener('click', () => selectChoice(btn));
    choicesWrap.appendChild(btn);
  });

  document.getElementById('btn-confirm').disabled = true;
  document.getElementById('btn-confirm').classList.remove('hidden');
  document.getElementById('btn-next').classList.add('hidden');
}

function selectChoice(btn) {
  if (hasAnswered) return;
  document.querySelectorAll('.quiz-choice').forEach((b) => b.classList.remove('selected'));
  btn.classList.add('selected');
  document.getElementById('btn-confirm').disabled = false;
}

document.getElementById('btn-confirm').addEventListener('click', () => {
  if (hasAnswered) return;
  const selected = document.querySelector('.quiz-choice.selected');
  if (!selected) return;

  hasAnswered = true;
  const correct = selected.dataset.correct === 'true';
  if (correct) quizScore += 1;

  document.querySelectorAll('.quiz-choice').forEach((b) => {
    b.disabled = true;
    if (b.dataset.correct === 'true') b.classList.add('correct');
    else if (b === selected) b.classList.add('incorrect');
  });

  document.getElementById('quiz-score').textContent = quizScore;
  document.getElementById('btn-confirm').classList.add('hidden');
  document.getElementById('btn-next').classList.remove('hidden');
});

document.getElementById('btn-next').addEventListener('click', () => {
  quizIndex += 1;
  if (quizIndex >= quizOrder.length) {
    finishQuiz();
  } else {
    renderQuizQuestion();
  }
});

async function finishQuiz() {
  const total = quizOrder.length;
  await apiLogScore(quizScore, total);
  showResults(quizScore, total);
}

// ---------- résultats ----------

function showResults(score, total) {
  showView('results');

  document.getElementById('results-quiz-title').textContent = currentQuiz ? currentQuiz.title : 'Score Final';
  document.getElementById('results-score').textContent = score;
  document.getElementById('results-total').textContent = total;

  const percent = total > 0 ? (score / total) * 100 : 0;
  const headline = document.getElementById('results-headline');
  const caption = document.getElementById('results-caption');

  if (percent >= 90) {
    headline.textContent = 'Champion du quiz !';
    caption.textContent = 'Presque un sans-faute — bravo !';
  } else if (percent >= 70) {
    headline.textContent = 'Bel effort !';
    caption.textContent = "C'est un très bon score.";
  } else if (percent >= 40) {
    headline.textContent = 'Pas mal du tout !';
    caption.textContent = 'Une belle performance.';
  } else {
    headline.textContent = 'Bien essayé !';
    caption.textContent = 'Rejouez pour voir si vous pouvez faire mieux.';
  }

  animateRing(percent);
}

const RING_CIRCUMFERENCE = 2 * Math.PI * 96; // correspond au r=96 dans le SVG

function animateRing(percent) {
  const ring = document.getElementById('ring-fill');
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = RING_CIRCUMFERENCE * (1 - clamped / 100);

  ring.style.stroke = colorForPercent(clamped);

  // Réinitialise instantanément à l'offset complet, puis anime vers la cible
  ring.style.transition = 'none';
  ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
  // eslint-disable-next-line no-unused-expressions
  ring.getBoundingClientRect(); // force le reflow
  requestAnimationFrame(() => {
    ring.style.transition = '';
    ring.style.strokeDashoffset = String(offset);
  });
}

// Rouge -> ambre -> vert profond, interpolé en douceur sur 0-100%
function colorForPercent(percent) {
  const stops = [
    { pct: 0, color: [255, 75, 75] },   // rouge
    { pct: 50, color: [245, 166, 35] }, // ambre
    { pct: 100, color: [31, 168, 114] }, // vert profond
  ];

  let lower = stops[0];
  let upper = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++) {
    if (percent >= stops[i].pct && percent <= stops[i + 1].pct) {
      lower = stops[i];
      upper = stops[i + 1];
      break;
    }
  }

  const range = upper.pct - lower.pct || 1;
  const t = (percent - lower.pct) / range;

  const rgb = lower.color.map((c, i) => Math.round(c + (upper.color[i] - c) * t));
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

document.getElementById('btn-play-again').addEventListener('click', () => startQuiz(currentQuiz));

// ---------- initialisation ----------

loadAndRenderQuizList().then(() => showView('home'));

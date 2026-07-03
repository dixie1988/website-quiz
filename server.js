require('dotenv').config();

const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { pool, initDb } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- helpers ----------

function isValidQuestionPayload(body) {
  if (!body || typeof body.question !== 'string' || !body.question.trim()) return false;
  if (!Array.isArray(body.choices) || body.choices.length < 2) return false;
  if (body.choices.some((c) => typeof c !== 'string' || !c.trim())) return false;
  if (
    typeof body.correctIndex !== 'number' ||
    body.correctIndex < 0 ||
    body.correctIndex >= body.choices.length
  ) {
    return false;
  }
  return true;
}

function rowToQuestion(row) {
  return {
    id: row.id,
    quizId: row.quiz_id,
    question: row.question,
    choices: row.choices,
    correctIndex: row.correct_index,
  };
}

// Wraps an async route handler so a rejected promise (e.g. a failed query)
// is passed to Express's error handler instead of crashing the process.
function asyncHandler(fn) {
  return (req, res, next) => fn(req, res, next).catch(next);
}

// ---------- quizzes API ----------

// GET all quizzes, with a question count for each
app.get('/api/quizzes', asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`
    SELECT q.id, q.title, q.created_at,
           COUNT(qs.id)::int AS question_count
    FROM quizzes q
    LEFT JOIN questions qs ON qs.quiz_id = q.id
    GROUP BY q.id
    ORDER BY q.created_at ASC
  `);
  res.json(rows.map((r) => ({ id: r.id, title: r.title, questionCount: r.question_count })));
}));

// CREATE a quiz
app.post('/api/quizzes', asyncHandler(async (req, res) => {
  const title = (req.body && req.body.title || '').trim();
  if (!title) return res.status(400).json({ error: 'A quiz title is required.' });

  const id = crypto.randomUUID();
  await pool.query('INSERT INTO quizzes (id, title) VALUES ($1, $2)', [id, title]);
  res.status(201).json({ id, title, questionCount: 0 });
}));

// RENAME a quiz
app.put('/api/quizzes/:id', asyncHandler(async (req, res) => {
  const title = (req.body && req.body.title || '').trim();
  if (!title) return res.status(400).json({ error: 'A quiz title is required.' });

  const result = await pool.query('UPDATE quizzes SET title = $1 WHERE id = $2', [title, req.params.id]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Quiz not found.' });
  res.json({ id: req.params.id, title });
}));

// DELETE a quiz (its questions go with it, via ON DELETE CASCADE)
app.delete('/api/quizzes/:id', asyncHandler(async (req, res) => {
  const result = await pool.query('DELETE FROM quizzes WHERE id = $1', [req.params.id]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Quiz not found.' });
  res.status(204).end();
}));

// ---------- questions API (scoped to a quiz) ----------

// GET all questions for one quiz
app.get('/api/quizzes/:quizId/questions', asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    'SELECT id, quiz_id, question, choices, correct_index FROM questions WHERE quiz_id = $1 ORDER BY created_at ASC',
    [req.params.quizId]
  );
  res.json(rows.map(rowToQuestion));
}));

// ADD a question to a quiz
app.post('/api/quizzes/:quizId/questions', asyncHandler(async (req, res) => {
  if (!isValidQuestionPayload(req.body)) {
    return res.status(400).json({ error: 'A question, at least 2 choices, and a valid correctIndex are required.' });
  }
  const quizCheck = await pool.query('SELECT id FROM quizzes WHERE id = $1', [req.params.quizId]);
  if (quizCheck.rowCount === 0) return res.status(404).json({ error: 'Quiz not found.' });

  const id = crypto.randomUUID();
  const question = req.body.question.trim();
  const choices = req.body.choices.map((c) => c.trim());
  const correctIndex = req.body.correctIndex;

  await pool.query(
    'INSERT INTO questions (id, quiz_id, question, choices, correct_index) VALUES ($1, $2, $3, $4, $5)',
    [id, req.params.quizId, question, JSON.stringify(choices), correctIndex]
  );

  res.status(201).json({ id, quizId: req.params.quizId, question, choices, correctIndex });
}));

// EDIT a question
app.put('/api/questions/:id', asyncHandler(async (req, res) => {
  if (!isValidQuestionPayload(req.body)) {
    return res.status(400).json({ error: 'A question, at least 2 choices, and a valid correctIndex are required.' });
  }
  const { id } = req.params;
  const question = req.body.question.trim();
  const choices = req.body.choices.map((c) => c.trim());
  const correctIndex = req.body.correctIndex;

  const result = await pool.query(
    'UPDATE questions SET question = $1, choices = $2, correct_index = $3 WHERE id = $4',
    [question, JSON.stringify(choices), correctIndex, id]
  );

  if (result.rowCount === 0) return res.status(404).json({ error: 'Question not found.' });

  res.json({ id, question, choices, correctIndex });
}));

// DELETE a question
app.delete('/api/questions/:id', asyncHandler(async (req, res) => {
  const result = await pool.query('DELETE FROM questions WHERE id = $1', [req.params.id]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Question not found.' });
  res.status(204).end();
}));

// ---------- scores API ----------

// GET past scores (most recent first)
app.get('/api/scores', asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    'SELECT id, quiz_id, quiz_title, score, total, played_at AS date FROM scores ORDER BY played_at DESC'
  );
  res.json(rows);
}));

// LOG a completed quiz score
app.post('/api/scores', asyncHandler(async (req, res) => {
  const { score, total, quizId, quizTitle } = req.body || {};
  if (typeof score !== 'number' || typeof total !== 'number' || total <= 0 || score < 0 || score > total) {
    return res.status(400).json({ error: 'score and total must be valid numbers.' });
  }
  const id = crypto.randomUUID();
  await pool.query(
    'INSERT INTO scores (id, quiz_id, quiz_title, score, total) VALUES ($1, $2, $3, $4, $5)',
    [id, quizId || null, quizTitle || null, score, total]
  );
  res.status(201).json({ id, score, total });
}));

// ---------- basic error handling for failed queries ----------

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong talking to the database.' });
});

// ---------- startup ----------

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Quiz night server running on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize the database:', err);
    process.exit(1);
  });

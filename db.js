const { Pool } = require('pg');
const crypto = require('crypto');

if (!process.env.DATABASE_URL) {
  console.error(
    'Missing DATABASE_URL environment variable. Set it to your Neon connection string ' +
    '(see .env.example / README for setup instructions).'
  );
  process.exit(1);
}

// Neon requires SSL. The connection string itself usually includes
// "?sslmode=require", but we set this explicitly too for safety.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function initDb() {
  // Quizzes: a named collection of questions.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS quizzes (
      id UUID PRIMARY KEY,
      title TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  // Questions: created without quiz_id first for compatibility with
  // databases created before multi-quiz support existed.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS questions (
      id UUID PRIMARY KEY,
      question TEXT NOT NULL,
      choices JSONB NOT NULL,
      correct_index INTEGER NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  await pool.query(`
    ALTER TABLE questions
    ADD COLUMN IF NOT EXISTS quiz_id UUID REFERENCES quizzes(id) ON DELETE CASCADE;
  `);

  // If this database predates multi-quiz support, any existing questions
  // won't have a quiz_id yet. Group them into a single quiz so nothing
  // is lost, rather than deleting them.
  const { rows: orphaned } = await pool.query('SELECT id FROM questions WHERE quiz_id IS NULL LIMIT 1');
  if (orphaned.length > 0) {
    const defaultQuizId = crypto.randomUUID();
    await pool.query('INSERT INTO quizzes (id, title) VALUES ($1, $2)', [defaultQuizId, 'My First Quiz']);
    await pool.query('UPDATE questions SET quiz_id = $1 WHERE quiz_id IS NULL', [defaultQuizId]);
  }

  await pool.query(`ALTER TABLE questions ALTER COLUMN quiz_id SET NOT NULL;`);

  // Scores: which quiz was played, and how it went. quiz_title is stored
  // alongside quiz_id so history still reads sensibly if a quiz is deleted later.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS scores (
      id UUID PRIMARY KEY,
      score INTEGER NOT NULL,
      total INTEGER NOT NULL,
      played_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  await pool.query(`ALTER TABLE scores ADD COLUMN IF NOT EXISTS quiz_id UUID REFERENCES quizzes(id) ON DELETE SET NULL;`);
  await pool.query(`ALTER TABLE scores ADD COLUMN IF NOT EXISTS quiz_title TEXT;`);
}

module.exports = { pool, initDb };

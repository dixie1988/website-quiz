# Quiz Night for Thierry

A small family quiz-night web app. Create as many quizzes as you like, each
with its own set of questions — a birthday quiz, a Christmas quiz, whatever
you want. Pick one from the home page to edit or play.

Questions are shuffled each round, and the results screen shows your score
inside a ring that fills from red to amber to deep green depending on how
well you did.

Data (quizzes, questions, and past scores) is stored in a **Neon Postgres**
database, so it survives Render restarts, redeploys, and free-tier
spin-downs — unlike storing it in a JSON file on Render's disk, which gets
wiped every time.

## How it works

- **Home** — welcome banner and a list of your quizzes, each showing its
  question count with Play / Edit / Delete actions, plus a
  "Create new quiz" button.
- **Edit questions** — Add / Edit / Delete questions within one quiz, with a
  Back to home button.
- **Play** — shows each question in the selected quiz, one at a time in
  random order. Pick an answer, confirm it, then move to the next question.
- **Results** — your score out of the total, in a colour-coded ring
  (red → amber → deep green as the percentage climbs).

## Project structure

```
quiz-night/
├── server.js          Express server + REST API
├── db.js              Postgres connection + table setup
├── public/
│   ├── index.html     All app views
│   ├── styles.css      Styling
│   └── app.js           Frontend logic
├── package.json
├── .env.example        Template for your DATABASE_URL
└── .gitignore
```

## 1. Create a free Neon Postgres database

1. Go to https://neon.tech and sign up (no credit card required).
2. Create a new project — any name and region are fine.
3. On the project dashboard, open **Connection Details** and copy the
   connection string. It looks like:
   ```
   postgres://<user>:<password>@<host>/<dbname>?sslmode=require
   ```
4. Copy `.env.example` to `.env` and paste that connection string in as
   `DATABASE_URL`.

Neon's free tier keeps your data indefinitely (unlike Render's own free
Postgres, which auto-deletes after 30 days). Neon does pause its *compute*
after a period of inactivity, but it wakes back up automatically on the next
query — your data isn't affected.

The app creates its own tables (`quizzes`, `questions`, `scores`)
automatically the first time it starts up, so there's no separate migration
step — this also applies if you're upgrading from an earlier single-quiz
version of this app, in which case any existing questions are grouped into
a quiz called "My First Quiz" automatically.

## 2. Running locally

```bash
npm install
npm start
```

Then open http://localhost:3000

## 3. API

| Method | Route                          | Purpose                     |
|--------|---------------------------------|------------------------------|
| GET    | /api/quizzes                     | List all quizzes with question counts |
| POST   | /api/quizzes                     | Create a quiz {title}         |
| PUT    | /api/quizzes/:id                 | Rename a quiz {title}          |
| DELETE | /api/quizzes/:id                 | Delete a quiz and its questions |
| GET    | /api/quizzes/:quizId/questions   | List questions in a quiz        |
| POST   | /api/quizzes/:quizId/questions   | Add a question to a quiz         |
| PUT    | /api/questions/:id               | Edit a question                   |
| DELETE | /api/questions/:id               | Delete a question                  |
| GET    | /api/scores                       | List past quiz results (newest first) |
| POST   | /api/scores                       | Log a completed quiz result      |

Question shape:

```json
{
  "id": "uuid",
  "quizId": "uuid",
  "question": "What year did Thierry learn to swim?",
  "choices": ["2001", "2003", "2005", "2008"],
  "correctIndex": 1
}
```

## 4. Pushing to GitHub

```bash
cd quiz-night
git init
git add .
git commit -m "Initial quiz night app"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

`.env` is already listed in `.gitignore`, so your real connection string
won't be committed.

## 5. Deploying on Render.com (free tier)

1. Push this repo to GitHub (above).
2. In Render, click **New +** → **Web Service**, and connect the repo.
3. Settings:
   - **Environment**: Node
   - **Build command**: `npm install`
   - **Start command**: `npm start`
   - **Instance type**: Free
4. Under **Environment**, add an environment variable:
   - **Key**: `DATABASE_URL`
   - **Value**: the same Neon connection string from step 1
5. Deploy. Render will give you a public URL.

Because the data now lives in Neon rather than on Render's disk, your
quizzes, questions, and scores will still be there after the free web
service spins down from inactivity, restarts, or gets redeployed. The only
thing that resets on the free tier is the *server process itself* — the
data stays put.

# AI Prep Loop

A free practice tool for product manager interviews. Pick a question, ask the interviewer clarifying questions, answer by typing or speaking, and get scored feedback on your actual answer.

**Live app:** [aipreploop.com](https://aipreploop.com)

## Why I built it

Practising alone, you rarely find out whether an answer landed. I wanted specific feedback on my own answers, a way to ask clarifying questions first, and a nudge when an interview was getting close.

## What it does

- **Realistic flow.** Ask clarifying questions before you answer. The AI interviewer replies briefly and sometimes pushes back.
- **Structured scoring.** Each answer is scored from 0 to 100 on Structure, Depth, Insight and Recommendation, with comments, the biggest gap and an outline of a strong answer.
- **Question bank.** 53 built-in questions across Product Sense, Metrics, Execution, Strategy, Design and Behavioural, plus any you add yourself.
- **Voice answers.** Speak your answer in browsers that support speech recognition.
- **Progress tracking.** Sessions are saved so you can review past feedback and scores.
- **Interview countdown.** Add an interview date and get reminder emails as it approaches.
- **No signup needed to start.** You begin as an anonymous user and can create an account later.

## How it works

```mermaid
flowchart LR
  A[Pick a question] --> B[Ask clarifying questions]
  B --> C[Type or speak an answer]
  C --> D[generate-feedback function]
  D --> E[Gemini scores the answer]
  E --> F[Feedback saved to Supabase]
  F --> G[Feedback and History pages]
```

## Tech stack

| Part | Built with |
|---|---|
| App | React, TypeScript, Vite, Tailwind CSS, shadcn/ui |
| Backend | Supabase: Auth, Postgres with row-level security, Edge Functions |
| AI | Gemini 2.5 Flash through the Lovable AI gateway |
| Email | Resend |

## Run it locally

You need [Node.js](https://nodejs.org) with npm, and a [Supabase](https://supabase.com) project.

**1. Clone and install**

```bash
git clone https://github.com/sanket-srivastwa/AIPrepLoop.git
cd AIPrepLoop
npm install
```

**2. Create a `.env` file** in the project root, using the values from your own Supabase project:

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

`.env` is ignored by Git. Never put a service-role key in a `VITE_` variable, because those are shipped to the browser.

**3. Set up the backend** with the [Supabase CLI](https://supabase.com/docs/guides/cli):

```bash
supabase link --project-ref your-project-ref
supabase db push
supabase secrets set LOVABLE_API_KEY=your-key RESEND_API_KEY=your-key
supabase functions deploy
```

Then turn on **anonymous sign-ins** in your project's Supabase Auth settings. The app uses them for visitors without an account.

**4. Start the app**

```bash
npm run dev
```

Open http://localhost:8080.

`LOVABLE_API_KEY` is needed for interviewer replies and feedback. `RESEND_API_KEY` is only needed for emails. Countdown reminders also need `send-countdown-nudges` to be run on a schedule.

## Other commands

| Command | What it does |
|---|---|
| `npm run build` | Production build |
| `npm run lint` | Lint the code |
| `npm test` | Run the test setup (only a placeholder test so far) |

## Project structure

```
src/pages/            Onboarding, Dashboard, Practice, Feedback, History, Auth
src/components/       Shared components and shadcn/ui
src/data/             Built-in question bank
src/hooks/            Auth and speech recognition
supabase/functions/   generate-feedback, send-countdown-nudges, send-welcome-email
supabase/migrations/  Database tables and access rules
```

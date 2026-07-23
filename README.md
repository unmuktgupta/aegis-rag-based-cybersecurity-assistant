# Aegis — RAG-based Cybersecurity Assistant

A cybersecurity assistant that answers questions grounded in a curated set of
policy documents (password policy, MFA, incident response, OWASP Top 10 2021 +
2025), with source file and page cited under every answer.

Beyond Q&A, you can upload your own PDFs and run document-level features on
them: AI-generated summaries, interactive quizzes, and a two-level hardening
gap analysis that compares your document against OWASP/NIST best practices.

**Stack:** Groq (`llama-3.3-70b-versatile` for grounded Q&A · `llama-3.1-8b-instant` for
intent classification, summaries, quizzes) · Chroma + `all-MiniLM-L6-v2` embeddings (local,
free) · FastAPI · React + Vite + Tailwind · Supabase (auth + chat history, optional)

## Layout

```
llm.py                 RAG + intent routing + document features (summarize / quiz / harden)
data_retrieval/        loader (with OCR fallback) -> chunker -> embedder -> retriever + Chroma DB
chat.py                command-line front end
rag_server.py          HTTP API: chat, upload, summarize, quiz, harden, health
UI/Design/acpl-ai/     React web front end (client + nginx/Docker packaging)
```

`chat.py` and `rag_server.py` are two front ends over the same `llm.py` — they
route messages identically, so the web UI and CLI behave the same way.

## Setup

### Prerequisites

- Python 3.10+
- Node.js 18+
- A free [Groq API key](https://console.groq.com)
- **For PDF OCR** (image-only or mixed PDFs): Tesseract and Poppler must be on your PATH.
  - Windows: `choco install tesseract` (elevated); download [poppler-windows](https://github.com/oschwartz10612/poppler-windows/releases) and add its `bin/` to PATH
  - Linux: `apt install tesseract-ocr poppler-utils`
  - macOS: `brew install tesseract poppler`

  OCR is a best-effort fallback — Aegis still works without it, but image-only PDF pages will produce no text.

### Install

```bash
pip install -r requirements.txt
cp .env.example .env        # add your GROQ_API_KEY
```

The first run downloads the embedding model (~80 MB) and reads `data_retrieval/chroma_db`
(already built and committed — 273 chunks across 7 reference documents, including
OCR-recovered pages from the OWASP slide decks).

## Run

**Command line:**

```bash
python chat.py
```

**Web UI** — two processes, both needed:

```bash
# Terminal 1 — API (run from the repo root — llm.py uses relative paths)
uvicorn rag_server:app --port 8300 --reload

# Terminal 2 — web app
cd UI/Design/acpl-ai/client
npm install
npm run dev                 # http://localhost:5173  (proxies /api to :8300)
```

**Docker** (nginx + API, app on http://localhost:8200):

```bash
cd UI/Design/acpl-ai
docker compose up -d --build
docker compose down
```

Supabase is optional — without it, the UI stores accounts and chat history
locally in the browser and everything still works. See `UI/Design/acpl-ai/README.md`
for setup if you want cloud sync.

## API

### Chat

| Route | Body | Response |
|---|---|---|
| `POST /api/chat` | `{messages, mode}` | SSE stream of `{"delta": "..."}` then `[DONE]` |
| `POST /api/title` | `{text}` | `{title}` — short name for the sidebar |
| `GET /api/health` | — | `{ok, ai, chunks}` |

`mode` (`lite`/`medium`/`pro`/`deep`) controls retrieval depth (2/6/8/10 chunks).
Default is `medium` (6). Deeper modes read more of the KB before answering.

### Document features (upload your own PDF first)

| Route | Body | Response |
|---|---|---|
| `POST /api/upload` | `multipart/form-data` PDF | `{doc_id, name, chunks}` |
| `POST /api/summarize` | `{doc_id}` | `{doc_id, name, summary}` |
| `POST /api/quiz` | `{doc_id, num_questions}` | `{doc_id, name, questions: [...]}` |
| `POST /api/harden` | `{doc_id, mode}` | `{doc_id, name, grounded: [...], general: [...]}` |

`/api/upload` returns a `doc_id` that scopes all subsequent calls to that
document. Uploaded files are stored under `data_retrieval/uploads/` (gitignored)
and indexed into their own per-document Chroma store, separate from the curated
reference KB.

`/api/harden` returns a two-level gap analysis:
- **grounded** — per-topic (access control, encryption, auth, incident response,
  patch management) verdict (COVERED / GAP) with citations from the document
- **general** — general best-practice suggestions from the reference KB for any gaps

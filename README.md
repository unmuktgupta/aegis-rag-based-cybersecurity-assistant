# Aegis — RAG-based Cybersecurity Assistant

Answers questions about a set of cybersecurity policy documents (password policy,
MFA, incident response, OWASP Top 10, NIST CSF) strictly from those documents,
with the source file and page shown under every answer.

**Stack:** Groq `llama-3.1-8b-instant` · Chroma + `all-MiniLM-L6-v2` embeddings (local, free) ·
FastAPI · React + Vite + Tailwind (the Aegis web UI) · Supabase (auth + chat history)

## Layout

```
llm.py                 RAG + intent routing (the brain — retrieval, grounding, replies)
data_retrieval/        loader -> chunker -> embedder -> retriever, plus the Chroma DB and PDFs
chat.py                command-line front end
rag_server.py          HTTP front end: serves /api/chat, /api/title, /api/health for the UI
UI/Design/acpl-ai/     the web front end (React client + nginx/Docker packaging)
```

`chat.py` and `rag_server.py` are two front ends over the same `llm.py` — they
route messages identically, so the web UI behaves exactly like the CLI.

## Setup

```bash
pip install -r requirements.txt
cp .env.example .env        # then put your Groq key in it
```

The first run downloads the embedding model (~80MB) and builds the vector store
from `data_retrieval/sample_docs` if `data_retrieval/chroma_db` is empty.

## Run

**Command line:**

```bash
python chat.py
```

**Web UI** — two processes, both needed. On Windows, `./run-dev.ps1` starts both
in separate windows; otherwise:

```bash
# Terminal 1 — API (MUST run from the repo root: llm.py uses relative paths)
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

Optional: cloud accounts and synced chat history need Supabase — see
`UI/Design/acpl-ai/README.md`. Without it the UI stores accounts and chats in
the browser and everything still works.

## API

| Route | Purpose |
|---|---|
| `POST /api/chat` | `{messages, mode}` → SSE stream of `{"delta": "..."}`, then `[DONE]`. Sources are appended as markdown. |
| `POST /api/title` | `{text}` → `{title}` for naming a chat in the sidebar |
| `GET /api/health` | `{ok, ai, chunks}` — `chunks` > 0 means the vector store loaded |

`mode` (`lite`/`medium`/`pro`/`deep`) controls how many document chunks are
retrieved (2/4/6/8). There is one model; deeper modes just read more.

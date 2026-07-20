# ACPL AI — web front end for Aegis

The chat interface for the Aegis cybersecurity assistant: grounded answers from the
policy documents with sources, real authentication, chat history, voice input,
research modes, dark/light themes, English/Hindi UI, and a responsive mobile layout.

**Stack:** React + Vite + Tailwind CSS v4 (frontend) · FastAPI + Groq + Chroma RAG
(backend, at the repo root) · Supabase (auth + database)

The API is **not** in this folder — it's `rag_server.py` at the repo root, which serves
`/api/chat`, `/api/title` and `/api/health` on port 8300 using the same `llm.py`
pipeline as `chat.py`. See the root `README.md`.

## Quick start

```bash
# Terminal 1 — API, from the REPO ROOT (llm.py uses relative paths)
pip install -r requirements.txt
uvicorn rag_server:app --port 8300 --reload

# Terminal 2 — web app
cd client
npm install
npm run dev          # http://localhost:5173, proxies /api to :8300
```

Without a Supabase config the app runs in **fallback mode**: accounts and chats live
in your browser. Answers still come from the real RAG pipeline as long as
`GROQ_API_KEY` is set in the repo-root `.env`.

## Run with Docker

```bash
docker compose up -d --build   # app at http://localhost:8200
docker compose down            # stop
```

Compose builds the API image from the repo root (`Dockerfile.rag`) and serves the
client through nginx, which proxies `/api/` to it. The Chroma index lives in a named
volume, so restarts don't re-embed the PDFs.

Ports **8200** (web) and **8300** (API) are used on purpose — 3000/8000/8080/8100/5432
belong to the network-log-analyzer project, and Docker Desktop itself holds 8000 on
this machine. The API container is deliberately not published on the host; only nginx
needs to reach it.

## Enable real accounts + cloud chat history (Supabase)

1. Create a free project at https://supabase.com
2. **SQL Editor → New query**, paste `supabase-schema.sql`, run it.
3. **Project Settings → API**: copy the Project URL and anon public key.
4. `cd client` → copy `.env.example` to `.env` and fill in both values.
5. Restart `npm run dev`. Signup/login now creates real accounts and chats sync to
   the cloud.
6. *(Optional)* For "Continue with Google": Supabase dashboard →
   **Authentication → Providers → Google**.

## Research modes

There is one model (Groq `llama-3.1-8b-instant`). The mode picker controls how much
of the document set is retrieved before answering.

| Mode | Chunks retrieved | Behaviour |
|------|------------------|-----------|
| Lite | 2 | Fastest, narrowest context |
| Medium | 4 | Balanced (default) |
| Pro | 6 | Wider context, better for multi-part questions |
| Deep Researcher | 8 | Widest context, best for cross-document questions |

Greetings and "what can you do" questions skip retrieval entirely, and anything the
documents don't cover gets "I don't know based on the provided documents." — the same
behaviour as the `chat.py` CLI.

## Project layout

```
client/               React app (components in src/components, data layer in src/lib)
docker-compose.yml    nginx-served client + the RAG API container
supabase-schema.sql   Database tables + row-level security policies
```

"""
rag_server.py
-------------
HTTP layer for the Aegis assistant. Serves the three endpoints the ACPL AI
web UI (UI/Design/acpl-ai) already calls, and answers every one of them with
the existing RAG pipeline in llm.py -- the same routing chat.py does on the
command line.

Run from the REPO ROOT (llm.py builds its paths relative to the cwd):

    uvicorn rag_server:app --port 8300 --reload

Endpoints:
    POST /api/chat    -> SSE stream of {"delta": "..."} then "[DONE]"
    POST /api/title   -> {"title": "..."} for naming a chat in the sidebar
    GET  /api/health  -> {"ok": true, "ai": bool, "chunks": int}
"""

import asyncio
import json
import os
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse

from llm import (
    client,
    NO_MATCH_SCORE_THRESHOLD,
    get_vectorstore,
    classify_intent,
    casual_reply,
    answer_with_sources,
    answer_general_security,
    add_pdf,
    get_upload,
    summarize_document,
    generate_quiz,
    harden_document,
    CAPABILITY_REPLY,
    UNCLEAR_REPLY,
)
# loader is importable because `import llm` above added data_retrieval/ to sys.path.
from loader import OCRDependencyError

# Uploaded PDFs are written here (kept out of the curated reference KB). add_pdf()
# then indexes each into its own store under data_retrieval/uploads/<doc_id>/.
UPLOAD_SAVE_DIR = os.path.join("data_retrieval", "uploads", "files")

# The UI's research modes don't switch models here -- there's one model. They
# control how many chunks we retrieve, so "deeper" modes see more of the
# documents before answering. (The mode picker is currently hidden in the UI,
# so every request effectively uses "medium" / DEFAULT_K.)
#
# medium was 4, which is too shallow for slide-deck-style reference PDFs
# (owasp-top-10.pdf, the 2025 OWASP deck): each "slide" is its own thin chunk,
# and title/agenda/reference slides literally repeat the query phrase, so they
# often out-rank the slide that actually answers it. E.g. "what is owasp top
# 10" -- the chunk that answers it lands at rank 6 (score 0.787), just outside
# a k=4 window, so the model was only shown title/agenda fragments and gave a
# correspondingly thin answer. Raising medium to 6 pulls it in; k=8 tested no
# better, so 6 is enough without diluting the context on easier questions.
MODE_K = {"lite": 2, "medium": 6, "pro": 8, "deep": 10}
DEFAULT_K = 6

# answer_with_sources() returns this exact string when nothing relevant was
# retrieved. No point printing a sources list under it.
NO_MATCH_ANSWER = "I don't know based on the provided documents."

NO_HISTORY_REPLY = "You haven't asked anything yet."

ATTACHMENT_ONLY_REPLY = (
    "I answer from the cybersecurity policy documents loaded into this project, "
    "so I can't read attachments. Ask me a question about them instead."
)

# Filled in on startup, reused by every request -- loading it per request would
# re-open Chroma and re-load the embedding model each time.
vectorstore = None


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global vectorstore
    print("Loading knowledge base...")
    vectorstore = await asyncio.to_thread(get_vectorstore)
    print("Knowledge base ready.")
    yield


app = FastAPI(title="Aegis RAG API", lifespan=lifespan)

# The Vite dev server proxies /api, so this is only needed if the client is
# ever pointed straight at this port.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:8200"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def last_user_text(messages):
    """Text of the newest user message, or '' if there isn't one."""
    for m in reversed(messages):
        if m.get("role") == "user":
            return (m.get("content") or "").strip()
    return ""


def previous_user_text(messages):
    """
    Text of the user message BEFORE the newest one -- what "say that again"
    should re-run. The client sends the whole history every turn, so this
    replaces chat.py's `last_question` variable.
    """
    seen_latest = False
    for m in reversed(messages):
        if m.get("role") != "user":
            continue
        if not seen_latest:
            seen_latest = True
            continue
        text = (m.get("content") or "").strip()
        if text:
            return text
    return None


def format_sources(results):
    """
    Markdown footer listing which document and page each answer came from.
    Rendered by the client's existing markdown renderer, so no UI component
    needs to know about sources.

    Retrieval always returns k chunks, so the tail of the list is often only
    loosely related. Anything past llm.py's relevance threshold is dropped --
    citing it would imply the answer came from a document it didn't.
    """
    seen = []
    for r in results:
        if r["score"] > NO_MATCH_SCORE_THRESHOLD:
            continue
        source = r["source"]
        name = os.path.basename(source) if source else "unknown"
        entry = f"{name} — page {r['page']}"
        if entry not in seen:
            seen.append(entry)
    if not seen:
        return ""
    lines = "\n".join(f"- {e}" for e in seen)
    return f"\n\n---\n**Sources**\n{lines}"


def build_reply(messages, mode):
    """
    Decide what to say, using the same intent routing as chat.py.

    Returns (text, results) where results is the retriever output (empty for
    anything that didn't touch the knowledge base).
    """
    text = last_user_text(messages)
    has_attachments = bool(messages and messages[-1].get("attachments"))

    if not text:
        return (ATTACHMENT_ONLY_REPLY if has_attachments else UNCLEAR_REPLY), []

    intent = classify_intent(text)

    if intent == "GREETING":
        return casual_reply(text), []
    if intent == "CAPABILITY":
        return CAPABILITY_REPLY, []
    if intent == "UNCLEAR":
        return UNCLEAR_REPLY, []
    if intent == "GENERAL_SECURITY":
        # A cybersecurity concept not tied to the loaded documents -- answered
        # from general knowledge, clearly labelled as such (not KB-grounded).
        return answer_general_security(text), []

    if intent == "REPEAT":
        question = previous_user_text(messages)
        if question is None:
            return NO_HISTORY_REPLY, []
    else:  # QUESTION
        question = text

    k = MODE_K.get(mode, DEFAULT_K)
    return answer_with_sources(vectorstore, question, k=k)


def sse(payload):
    return f"data: {json.dumps(payload)}\n\n"


async def stream_text(text):
    """
    Emit an already-complete answer word by word. Groq's response arrives in
    one piece, but the UI is built around a stream, so we pace it out to keep
    the typing effect.
    """
    for word in text.split(" "):
        yield sse({"delta": word + " "})
        await asyncio.sleep(0.012)


@app.post("/api/chat")
async def chat(request: Request):
    body = await request.json()
    messages = body.get("messages") or []
    mode = body.get("mode") or "medium"

    async def events():
        try:
            answer, results = await asyncio.to_thread(build_reply, messages, mode)

            async for chunk in stream_text(answer):
                if await request.is_disconnected():
                    return
                yield chunk

            if results and answer.strip() != NO_MATCH_ANSWER:
                yield sse({"delta": format_sources(results)})
        except Exception as err:
            print("chat error:", err)
            yield sse({"error": str(err)})
        yield "data: [DONE]\n\n"

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.post("/api/title")
async def title(request: Request):
    body = await request.json()
    text = (body.get("text") or "").strip()
    fallback = text[:40] or "New chat"

    def generate():
        response = client.chat.completions.create(
            model="llama-3.1-8b-instant",
            messages=[
                {
                    "role": "user",
                    "content": (
                        "Reply with ONLY a 3-6 word title for a conversation that "
                        "starts with the message below. No quotes, no trailing "
                        f"punctuation.\n\nMessage: {text[:1000]}"
                    ),
                }
            ],
            temperature=0,
            max_tokens=30,
        )
        return response.choices[0].message.content.strip().strip('"')

    try:
        return {"title": (await asyncio.to_thread(generate)) or fallback}
    except Exception as err:
        print("title error:", err)
        return {"title": fallback}


@app.get("/api/health")
async def health():
    try:
        chunks = vectorstore._collection.count() if vectorstore else 0
    except Exception:
        chunks = 0
    return {"ok": vectorstore is not None, "ai": bool(os.getenv("GROQ_API_KEY")), "chunks": chunks}


# --- Uploaded-document endpoints ---------------------------------------------
# Upload a PDF once (/api/upload -> doc_id), then reference that doc_id to
# summarize / quiz / harden it. doc_id is an unguessable handle, so a document
# isn't reachable by anyone who wasn't handed its id.

def _require_upload(doc_id):
    """Return the manifest entry for doc_id, or a JSONResponse 404 to return."""
    entry = get_upload(doc_id) if doc_id else None
    if not entry:
        return None, JSONResponse({"error": "Unknown or expired document id."}, status_code=404)
    return entry, None


@app.post("/api/upload")
async def upload(file: UploadFile = File(...)):
    if not (file.filename or "").lower().endswith(".pdf"):
        return JSONResponse({"error": "Only PDF files are supported."}, status_code=400)

    os.makedirs(UPLOAD_SAVE_DIR, exist_ok=True)
    safe_name = os.path.basename(file.filename)
    saved_path = os.path.join(UPLOAD_SAVE_DIR, f"{uuid.uuid4().hex[:8]}_{safe_name}")

    try:
        contents = await file.read()
        with open(saved_path, "wb") as f:
            f.write(contents)
    except Exception as err:
        print("upload save error:", err)
        return JSONResponse({"error": f"Could not save the file: {err}"}, status_code=500)

    try:
        # add_pdf loads + chunks + embeds into a per-upload store; the OCR
        # fallback (and its clear dependency error) happen inside load_pdf.
        entry = await asyncio.to_thread(add_pdf, saved_path, safe_name)
    except OCRDependencyError as err:
        return JSONResponse({"error": str(err)}, status_code=422)
    except Exception as err:
        print("upload index error:", err)
        return JSONResponse({"error": f"Could not read that PDF: {err}"}, status_code=500)

    return {"doc_id": entry["doc_id"], "name": entry["name"], "chunks": entry["chunks"]}


@app.post("/api/summarize")
async def summarize(request: Request):
    body = await request.json()
    entry, err = _require_upload(body.get("doc_id"))
    if err:
        return err
    try:
        summary = await asyncio.to_thread(summarize_document, entry["path"])
    except Exception as e:
        print("summarize error:", e)
        return JSONResponse({"error": str(e)}, status_code=500)
    return {"doc_id": entry["doc_id"], "name": entry["name"], "summary": summary}


@app.post("/api/quiz")
async def quiz(request: Request):
    body = await request.json()
    entry, err = _require_upload(body.get("doc_id"))
    if err:
        return err
    num_questions = int(body.get("num_questions") or 5)
    try:
        result = await asyncio.to_thread(generate_quiz, entry["path"], num_questions)
    except Exception as e:
        print("quiz error:", e)
        return JSONResponse({"error": str(e)}, status_code=500)
    return {"doc_id": entry["doc_id"], "name": entry["name"], "questions": result["questions"]}


@app.post("/api/harden")
async def harden(request: Request):
    body = await request.json()
    entry, err = _require_upload(body.get("doc_id"))
    if err:
        return err
    k = MODE_K.get(body.get("mode"), DEFAULT_K)
    try:
        report = await asyncio.to_thread(harden_document, vectorstore, entry["path"], k)
    except Exception as e:
        print("harden error:", e)
        return JSONResponse({"error": str(e)}, status_code=500)
    return {
        "doc_id": entry["doc_id"],
        "name": entry["name"],
        "grounded": report.get("grounded", []),
        "general": report.get("general", []),
        "error": report.get("error"),
    }

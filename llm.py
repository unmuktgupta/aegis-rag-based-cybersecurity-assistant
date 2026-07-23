import os
import re
import sys
import json
import time
import uuid
import dotenv
from groq import Groq
from groq import RateLimitError

dotenv.load_dotenv()

# Make the data_retrieval modules importable. Those files import each other as
# flat modules (e.g. "from loader import load_pdf"), so we add the
# data_retrieval folder itself to sys.path, not the repo root.
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "data_retrieval"))

from loader import load_pdf
from chunker import chunk_documents
from embedder import build_vectorstore, build_vectorstore_from_folder, load_existing_vectorstore
from retriever import search, search_within_document

client = Groq(api_key=os.getenv("GROQ_API_KEY"))

# Paths are relative to the repo root, since that's where you'll run
# `python llm.py` from.
DOCS_FOLDER = os.path.join("data_retrieval", "sample_docs")
PERSIST_DIR = os.path.join("data_retrieval", "chroma_db")


# Instead of matching fixed phrase lists (which can't catch things like
# "what" or "bro"), one small Groq call classifies each message into a
# category, then the chatbot routes based on that.
INTENT_LABELS = {"GREETING", "CAPABILITY", "REPEAT", "QUESTION", "UNCLEAR", "GENERAL_SECURITY"}

CAPABILITY_REPLY = (
    "I'm a cybersecurity policy assistant. I can answer questions about the "
    "documents loaded into this project (password policy, MFA, incident "
    "response, OWASP Top 10, NIST CSF). Try asking something like "
    "'what is required for MFA' or 'how often should passwords be rotated'. "
    "I can't answer questions outside those documents."
)

UNCLEAR_REPLY = (
    "I didn't quite catch what you're asking. Could you ask a full question, "
    "e.g. 'what is required for MFA'?"
)


def classify_intent(message):
    """
    Ask the LLM which category this message falls into, rather than
    matching against a fixed list of phrases.

    Categories:
      GREETING   - small talk: hi, thanks, bye, how are you
      CAPABILITY - asking what the bot can do / who it is
      REPEAT     - asking to redo the previous question
      QUESTION   - a question specifically about password policy, MFA, incident response, OWASP Top 10, or NIST CSF (the documents in this project)
      UNCLEAR    - too vague or incomplete to act on (e.g. "what", "bro")
      GENERAL_SECURITY - a cybersecurity concept question NOT specific to those documents (e.g. firewalls, subnetting, CIA triad, proxies, IP addressing)

    Returns one of the strings above. Falls back to "QUESTION" if the
    model returns something unexpected, since that's the safest default
    (worst case it just runs retrieval and says "I don't know").
    """
    prompt = f"""Classify this chat message into EXACTLY ONE of these labels.
Reply with ONLY the label word, nothing else.

GREETING - small talk, greetings, thanks, goodbye
CAPABILITY - asking about the ASSISTANT ITSELF: what you can do, who you are, what this
  bot is for. Use this ONLY when the message is about the assistant. A message that asks
  about a security topic is never CAPABILITY, even if it starts with "what is".
REPEAT - asking to repeat or redo the previous question
QUESTION - a question about password policy, MFA, incident response, OWASP Top 10, or
  NIST CSF (the documents in this project). This includes plain definition questions
  such as "what is MFA".
UNCLEAR - too vague, incomplete, or meaningless on its own (e.g. "what", "bro", "huh")
GENERAL_SECURITY - a cybersecurity concept question NOT specific to those documents
  (e.g. firewalls, subnetting, CIA triad, proxies, IP addressing)

Examples:
"hey there" -> GREETING
"what can you do" -> CAPABILITY
"who are you" -> CAPABILITY
"what is this bot for" -> CAPABILITY
"what is mfa" -> QUESTION
"what is multi-factor authentication" -> QUESTION
"what is the password policy" -> QUESTION
"how often should passwords be rotated" -> QUESTION
"what is incident response" -> QUESTION
"say that again" -> REPEAT
"what is a firewall" -> GENERAL_SECURITY
"explain the cia triad" -> GENERAL_SECURITY
"huh" -> UNCLEAR

Message: "{message}"

Label:"""

    response = client.chat.completions.create(
        model="llama-3.1-8b-instant",
        messages=[{"role": "user", "content": prompt}],
        temperature=0,
        max_tokens=8,
    )
    label = response.choices[0].message.content.strip().upper()

    for valid in INTENT_LABELS:
        if valid in label:
            return valid
    return "QUESTION"


def casual_reply(message):
    """
    Handle small talk without touching the knowledge base at all. Plain
    conversational reply, no retrieval, no document grounding.
    """
    prompt = f"""You are a friendly assistant for a cybersecurity policy chatbot.
Reply briefly and naturally to this casual message. Do not answer any
security or policy question here, just have a normal short conversation.

Message: {message}"""

    response = client.chat.completions.create(
        model="llama-3.1-8b-instant",
        messages=[{"role": "user", "content": prompt}],
        temperature=0.7,
    )
    return response.choices[0].message.content


def format_context(results):
    """
    Turn retriever.search() results (a list of dicts) into one string
    the LLM can read, with source and page attached to each chunk.
    """
    parts = []
    for r in results:
        source = os.path.basename(r["source"]) if r["source"] else "unknown source"
        parts.append(f"[Source: {source}, page {r['page']}]\n{r['chunk_text']}")
    return "\n\n".join(parts)


def ask_grounded_question(context, question):
    """
    llama-3.1-8b-instant handles this badly once retrieval returns several
    chunks: given the right context alone it answers correctly, but mixed in
    with a handful of only-loosely-related chunks (typical once k >= 6) it
    gets overwhelmed and falls back to "I don't know" even though the answer
    is sitting right there in one of the excerpts. llama-3.3-70b-versatile
    handles the exact same noisy context correctly -- still free-tier on the
    same Groq key, so this is a plain quality upgrade, not a cost tradeoff.
    Kept scoped to just this call rather than swapping every model="..." in
    this file, since this is the one path shown to actually fail.
    """
    prompt = f"""Answer the question using ONLY the context below.
Do not use outside knowledge, and do not add facts not present in the context.
Do not comment on whether the context is sufficient, and do not hedge.
Either answer directly from the context, or if the answer truly isn't there,
reply with exactly this sentence and nothing else:
"I don't know based on the provided documents."

Context:
{context}

Question: {question}"""

    response = _groq_chat(
        model="llama-3.3-70b-versatile",
        messages=[{"role": "user", "content": prompt}],
        temperature=0,
    )
    return response.choices[0].message.content


def answer_question(vectorstore, question, k=4):
    """Full RAG step: retrieve relevant chunks, then ask the LLM using them."""
    results = search(vectorstore, question, k=k)
    context = format_context(results)
    return ask_grounded_question(context, question)


# Chroma's score here is a distance (lower = more similar), not a percent.
# From testing: good matches score roughly 0.3-0.8, weak/irrelevant matches
# score 1.2+. Tune this if you see false "I don't know"s or the opposite.
NO_MATCH_SCORE_THRESHOLD = 1.1


def answer_with_sources(vectorstore, question, k=4):
    """
    Same as answer_question(), but also returns which chunks were used,
    so a UI can show "grounded in: filename.pdf p.3" under the answer.

    If nothing retrieved is actually relevant (all scores worse than
    NO_MATCH_SCORE_THRESHOLD), skips the LLM call entirely and says so,
    rather than letting the model force an answer out of unrelated chunks.

    Returns:
        (answer: str, results: list[dict]) -- results is retriever.search()'s
        raw output, each with chunk_text, score, source, page.
    """
    results = search(vectorstore, question, k=k)

    if not results or min(r["score"] for r in results) > NO_MATCH_SCORE_THRESHOLD:
        return "I don't know based on the provided documents.", results

    context = format_context(results)
    answer = ask_grounded_question(context, question)
    return answer, results


def get_vectorstore():
    """
    Load the vectorstore if it's already built, otherwise build it from
    the PDFs in data_retrieval/sample_docs.
    """
    if os.path.isdir(PERSIST_DIR) and os.listdir(PERSIST_DIR):
        print("Loading existing vectorstore...")
        return load_existing_vectorstore(PERSIST_DIR)
    else:
        print("No existing vectorstore found. Building from sample_docs...")
        return build_vectorstore_from_folder(DOCS_FOLDER, PERSIST_DIR)

LABEL = "This is not from your documents, this is general knowledge:\n\n"

def answer_general_security(message):
    """
    Handle general security-related questions that are not specific to the documents.
    """
    prompt = f"""You are a friendly assistant for a cybersecurity policy chatbot.
    Reply briefly with the correct information about the topic.

    Message: {message}"""

    response = client.chat.completions.create(
        model="llama-3.1-8b-instant",
        messages=[{"role": "user", "content": prompt}],
        temperature=0.1,
    )
    return LABEL + response.choices[0].message.content


def _retry_after_seconds(err):
    """Pull the suggested wait out of a Groq 429 message ('try again in 0.83s'),
    or fall back to a small default."""
    match = re.search(r"try again in ([0-9.]+)s", str(err))
    if match:
        return min(float(match.group(1)) + 0.3, 30.0)
    return 2.0


def _groq_chat(**kwargs):
    """
    client.chat.completions.create() with a few retries on rate-limit (429)
    errors. Groq's free tier is 6000 tokens/minute, so a burst of calls (the
    hardening pass makes several) can trip it; we honour the server's suggested
    wait and retry rather than surfacing a raw RateLimitError.
    """
    attempts = 5
    for i in range(attempts):
        try:
            return client.chat.completions.create(**kwargs)
        except RateLimitError as err:
            if i == attempts - 1:
                raise
            time.sleep(_retry_after_seconds(err))


# =============================================================================
# Uploaded-document features: upload/index, summarize, quiz, hardening.
#
# Uploaded PDFs are kept OUT of the curated reference knowledge base (the five
# sample_docs). Each upload gets its OWN Chroma store under UPLOADS_DIR/<doc_id>
# plus an entry in a small JSON manifest mapping doc_id -> file on disk. That
# keeps chat answers and the hardening "reference documents" comparison grounded
# only in the trusted reference set, and gives every upload an unguessable id so
# one user's document doesn't surface in another's summarize/quiz/harden calls.
# =============================================================================

UPLOADS_DIR = os.path.join("data_retrieval", "uploads")
_MANIFEST_PATH = os.path.join(UPLOADS_DIR, "manifest.json")

# Groq's llama-3.1-8b-instant has a large context window, but there's no need to
# feed a whole 200-page PDF for a summary or quiz. Cap the text we send so big
# uploads stay fast and cheap; the leading pages carry the gist for these tasks.
SUMMARY_CHAR_LIMIT = 18000
QUIZ_CHAR_LIMIT = 14000
# Hardening sends the document plus five topics' requirements in one call, so
# this excerpt is kept smaller to stay within the free-tier token budget.
HARDEN_DOC_CHAR_LIMIT = 9000
HARDEN_TOPIC_CONTEXT_LIMIT = 1000


def _load_manifest():
    if os.path.exists(_MANIFEST_PATH):
        try:
            with open(_MANIFEST_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except (json.JSONDecodeError, OSError):
            return {}
    return {}


def _save_manifest(manifest):
    os.makedirs(UPLOADS_DIR, exist_ok=True)
    with open(_MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)


def get_upload(doc_id):
    """Return the manifest entry {doc_id, name, path, persist_dir, chunks} for an
    uploaded document, or None if there's no such id."""
    return _load_manifest().get(doc_id)


def add_pdf(pdf_path, original_name=None):
    """
    Index an uploaded PDF into its OWN vector store (separate from the curated
    reference KB) and register it in the uploads manifest.

    Reuses the same loader -> chunker -> embedder pipeline the reference KB is
    built from, so scanned PDFs go through the OCR fallback automatically.

    Args:
        pdf_path (str): path to the saved .pdf file
        original_name (str): the user-facing filename to remember (defaults to
            the basename of pdf_path)

    Returns:
        dict: {doc_id, name, path, persist_dir, chunks}. doc_id is the handle
        summarize/quiz/harden reference later.
    """
    doc_id = uuid.uuid4().hex[:12]

    pages = load_pdf(pdf_path)  # OCRDependencyError bubbles up with a clear message
    chunks = chunk_documents(pages)

    persist_dir = os.path.join(UPLOADS_DIR, doc_id, "chroma_db")
    os.makedirs(persist_dir, exist_ok=True)
    build_vectorstore(chunks, persist_dir=persist_dir)

    entry = {
        "doc_id": doc_id,
        "name": original_name or os.path.basename(pdf_path),
        "path": pdf_path,
        "persist_dir": persist_dir,
        "chunks": len(chunks),
    }
    manifest = _load_manifest()
    manifest[doc_id] = entry
    _save_manifest(manifest)
    return entry


def _extract_full_text(pdf_path):
    """
    Return the full plain text of a PDF, all pages joined. Uses the same loader
    as the KB, so a scanned/image-only PDF is OCR'd automatically (or raises a
    clear OCRDependencyError if the OCR binaries are missing).
    """
    pages = load_pdf(pdf_path)
    return "\n\n".join(p.page_content for p in pages).strip()


def summarize_document(pdf_path):
    """
    Produce a concise, reader-friendly summary of an uploaded document.

    Args:
        pdf_path (str): path to the .pdf file (from add_pdf()'s manifest entry)

    Returns:
        str: the summary text (markdown), or a short notice if the PDF had no
        readable text.
    """
    text = _extract_full_text(pdf_path)
    if not text:
        return "I couldn't read any text from that document."

    excerpt = text[:SUMMARY_CHAR_LIMIT]
    prompt = f"""Summarize the following document for a security-conscious reader.
Use short paragraphs and bullet points where they help. Cover: the document's
purpose, the key points or requirements it states, and any notable caveats.
Base the summary strictly on the text below — do not invent details.

Document:
{excerpt}"""

    response = _groq_chat(
        model="llama-3.1-8b-instant",
        messages=[{"role": "user", "content": prompt}],
        temperature=0.2,
    )
    return response.choices[0].message.content


# --- Quiz generation ---------------------------------------------------------
# The frontend renders an interactive quiz (pick A/B/C/D, reveal the answer), so
# generate_quiz() returns STRUCTURED data, not a text blob:
#   {"questions": [{"question": str,
#                   "options": {"A": str, "B": str, "C": str, "D": str},
#                   "answer": "A"}]}
# We ask Groq for JSON directly (json_object mode) for reliability, then validate
# it. If a model ever returns the older "Q1. / A. / ... / Answer:" text format
# instead, _parse_quiz_text() recovers it rather than failing.

def _valid_question(q):
    if not isinstance(q, dict):
        return False
    question = q.get("question")
    options = q.get("options")
    answer = q.get("answer")
    if not isinstance(question, str) or not question.strip():
        return False
    if not isinstance(options, dict):
        return False
    if not all(k in options and str(options[k]).strip() for k in ("A", "B", "C", "D")):
        return False
    if answer not in ("A", "B", "C", "D"):
        return False
    return True


def _normalize_quiz(data):
    """Coerce a parsed structure into {"questions": [valid questions...]}."""
    questions = data.get("questions") if isinstance(data, dict) else data
    if not isinstance(questions, list):
        return {"questions": []}
    clean = []
    for q in questions:
        if isinstance(q, dict):
            q = {
                "question": (q.get("question") or "").strip(),
                "options": {k: str(v).strip() for k, v in (q.get("options") or {}).items()},
                "answer": (q.get("answer") or "").strip().upper()[:1],
            }
        if _valid_question(q):
            clean.append(q)
    return {"questions": clean}


def _parse_quiz_text(raw):
    """
    Fallback parser for the "Q1. ... / A. ... / B. ... / C. ... / D. ... /
    Answer: X" text format, in case the model ignores the JSON instruction.
    """
    questions = []
    # Split on question markers like "Q1." / "1." / "Question 1:"
    blocks = re.split(r"\n(?=\s*(?:Q\s*\d+|Question\s*\d+|\d+)[.):])", raw)
    for block in blocks:
        opt_matches = re.findall(r"(?im)^\s*([ABCD])[.)]\s*(.+?)\s*$", block)
        ans_match = re.search(r"(?i)Answer\s*[:\-]?\s*([ABCD])", block)
        if len(opt_matches) < 4 or not ans_match:
            continue
        # Question text = everything before the first option line.
        first_opt = re.search(r"(?im)^\s*[ABCD][.)]", block)
        q_text = block[: first_opt.start()].strip() if first_opt else ""
        q_text = re.sub(r"^\s*(?:Q\s*\d+|Question\s*\d+|\d+)[.):]\s*", "", q_text).strip()
        options = {label: text for label, text in opt_matches[:4]}
        questions.append({"question": q_text, "options": options, "answer": ans_match.group(1).upper()})
    return {"questions": questions}


def _parse_quiz(raw, num_questions):
    """Turn the model's raw output into validated structured quiz data."""
    # Strip a ```json fence if present.
    fenced = re.search(r"```(?:json)?\s*(.+?)\s*```", raw, re.DOTALL)
    candidate = fenced.group(1) if fenced else raw
    try:
        result = _normalize_quiz(json.loads(candidate))
    except (json.JSONDecodeError, TypeError):
        result = {"questions": []}
    if not result["questions"]:
        # JSON came back empty/broken -> try the text-format parser.
        result = _normalize_quiz(_parse_quiz_text(raw))
    result["questions"] = result["questions"][:num_questions]
    return result


def generate_quiz(pdf_path, num_questions=5):
    """
    Build a multiple-choice quiz from an uploaded document.

    Args:
        pdf_path (str): path to the .pdf file (from add_pdf()'s manifest entry)
        num_questions (int): how many questions to generate

    Returns:
        dict: {"questions": [{"question", "options": {A,B,C,D}, "answer"}]}.
        The list may be shorter than num_questions if the model produced fewer
        valid questions, and empty if the PDF had no readable text.
    """
    text = _extract_full_text(pdf_path)
    if not text:
        return {"questions": []}

    excerpt = text[:QUIZ_CHAR_LIMIT]
    prompt = f"""Create a {num_questions}-question multiple-choice quiz that tests
understanding of the document below. Each question has exactly four options
labelled A, B, C, D, with exactly one correct answer.

Return ONLY valid JSON (no markdown, no commentary) in EXACTLY this shape:
{{"questions": [{{"question": "...", "options": {{"A": "...", "B": "...", "C": "...", "D": "..."}}, "answer": "A"}}]}}

Base every question and the correct answer strictly on the document. Do not
invent facts that aren't in the text.

Document:
{excerpt}"""

    response = _groq_chat(
        model="llama-3.1-8b-instant",
        messages=[{"role": "user", "content": prompt}],
        temperature=0.2,
        response_format={"type": "json_object"},
    )
    return _parse_quiz(response.choices[0].message.content, num_questions)


# --- Two-level document hardening / gap analysis -----------------------------
# Level 1 (grounded): for each topic the reference docs cover, retrieve what
#   those docs require, then check whether the uploaded document addresses it.
#   Gaps cite the source document + page.
# Level 2 (general knowledge): for areas the reference docs DON'T cover, fall
#   back to the model's own security knowledge, clearly labelled as general
#   best practice (never presented as grounded in the reference docs).

HARDENING_TOPICS = [
    {"label": "Password policy",
     "query": "password policy requirements length complexity rotation reuse lockout"},
    {"label": "Multi-factor authentication (MFA)",
     "query": "multi-factor authentication MFA requirements for accounts and access"},
    {"label": "Incident response",
     "query": "incident response plan reporting roles containment timelines requirements"},
    {"label": "OWASP Top 10 / secure application development",
     "query": "OWASP Top 10 application security risks required controls injection access control"},
    {"label": "NIST Cybersecurity Framework",
     "query": "NIST Cybersecurity Framework functions identify protect detect respond recover"},
]


def _sources_from_results(results):
    """De-duplicated [{name, page}] for the reference chunks that passed the
    relevance threshold — these are the citations behind a Level-1 gap."""
    seen, out = set(), []
    for r in results:
        if r["score"] > NO_MATCH_SCORE_THRESHOLD:
            continue
        name = os.path.basename(r["source"]) if r["source"] else "unknown"
        key = (name, r["page"])
        if key not in seen:
            seen.add(key)
            out.append({"name": name, "page": r["page"]})
    return out


def _check_topics_batch(topics, document_text):
    """
    Level-1 coverage check for ALL topics in ONE call. Sending the document once
    with every topic's requirement (instead of one call per topic) keeps us well
    under the free-tier token budget and is much faster. Strict, no-hedging style
    like ask_grounded_question().

    Args:
        topics (list[dict]): each {"label": str, "context": str}
        document_text (str): the uploaded document's text

    Returns:
        list[dict]: verdicts in the SAME ORDER as `topics`, each
        {"covered": bool, "detail": str}. Aligned by position (the model is
        asked to answer in order); falls back to matching on the topic label if
        the counts don't line up.
    """
    blocks = [f'Topic {i + 1} — "{t["label"]}":\n{t["context"]}' for i, t in enumerate(topics)]
    requirements = "\n\n".join(blocks)

    prompt = f"""You are auditing whether a document meets several security requirements.
For EACH topic below, decide whether the audited document adequately addresses
the requirement described for that topic.

REQUIREMENTS (from the organisation's reference documents):
{requirements}

DOCUMENT BEING AUDITED (full text):
{document_text}

Reply with ONLY a JSON object of this shape:
{{"results": [{{"topic": "<the exact topic label>", "covered": true or false, "detail": "..."}}]}}
Include exactly one entry per topic, in the same order.
- If covered: detail = one short sentence saying how the document addresses it.
- If NOT covered: detail = one short sentence stating exactly what's missing,
  addressed to the document's owner (e.g. "Your document doesn't mention MFA.").
Do not hedge. Do not add requirements not present in the requirement text above."""

    response = _groq_chat(
        model="llama-3.1-8b-instant",
        messages=[{"role": "user", "content": prompt}],
        temperature=0,
        response_format={"type": "json_object"},
    )
    items = []
    try:
        data = json.loads(response.choices[0].message.content)
        items = [it for it in data.get("results", []) if isinstance(it, dict)]
    except (json.JSONDecodeError, TypeError):
        items = []

    def verdict_of(item):
        return {"covered": bool(item.get("covered")), "detail": (item.get("detail") or "").strip()}

    # Primary alignment: by position (we asked for answers in order).
    if len(items) == len(topics):
        return [verdict_of(it) for it in items]

    # Fallback: match each topic to a returned item by its label.
    by_label = {(it.get("topic") or "").strip().lower(): it for it in items}
    out = []
    for t in topics:
        it = by_label.get(t["label"].strip().lower())
        out.append(verdict_of(it) if it else None)
    return out


def _general_suggestions(document_text, covered_topics):
    """
    Level-2 fallback: general security best practices the document appears to be
    missing, for areas OUTSIDE the reference set. Clearly general knowledge.

    Returns list[str].
    """
    already = ", ".join(covered_topics)
    prompt = f"""You are a cybersecurity expert reviewing the security document below.
Suggest important security controls or requirements it appears to be MISSING,
based on GENERAL security best practices.

Do NOT repeat these already-audited topics: {already}.
Focus on OTHER areas (e.g. encryption at rest/in transit, logging and monitoring,
backups and recovery, least privilege, data classification, third-party/vendor
risk, secure configuration, patch management) — only where the document seems to
lack them.

Return ONLY JSON: {{"suggestions": ["...", "..."]}}. Each suggestion is one
concrete missing best practice in a single sentence. If nothing important is
missing, return an empty list.

Document:
{document_text[:HARDEN_DOC_CHAR_LIMIT]}"""

    response = _groq_chat(
        model="llama-3.1-8b-instant",
        messages=[{"role": "user", "content": prompt}],
        temperature=0.2,
        response_format={"type": "json_object"},
    )
    try:
        data = json.loads(response.choices[0].message.content)
        suggestions = data.get("suggestions") or []
        return [s.strip() for s in suggestions if isinstance(s, str) and s.strip()]
    except (json.JSONDecodeError, TypeError):
        return []


def harden_document(vectorstore, pdf_path, k=4):
    """
    Two-level "what security requirements is this document missing?" analysis.

    Args:
        vectorstore (Chroma): the curated reference KB (the server's loaded one)
        pdf_path (str): path to the uploaded .pdf (from add_pdf()'s manifest)
        k (int): how many reference chunks to retrieve per topic

    Returns:
        dict: {
          "grounded": [   # Level 1 — cite reference doc + page
             {"topic", "covered": bool, "detail", "sources": [{name, page}]}
          ],
          "general": [    # Level 2 — general knowledge, clearly labelled
             {"suggestion": str}
          ]
        }
    """
    document_text = _extract_full_text(pdf_path)
    if not document_text:
        return {"grounded": [], "general": [], "error": "I couldn't read any text from that document."}

    doc_excerpt = document_text[:HARDEN_DOC_CHAR_LIMIT]

    # Retrieval first (embeddings only, no LLM): for each topic the reference
    # docs actually cover, gather the requirement text + its citations.
    topics_for_check = []
    for topic in HARDENING_TOPICS:
        results = search(vectorstore, topic["query"], k=k)
        relevant = [r for r in results if r["score"] <= NO_MATCH_SCORE_THRESHOLD]
        if not relevant:
            # The reference docs don't cover this topic -> leave it to the
            # Level-2 general-knowledge pass rather than inventing a citation.
            continue
        topics_for_check.append({
            "label": topic["label"],
            "context": format_context(relevant)[:HARDEN_TOPIC_CONTEXT_LIMIT],
            "sources": _sources_from_results(relevant),
        })

    # Level 1: one batched call decides coverage for every retrieved topic.
    grounded = []
    if topics_for_check:
        verdicts = _check_topics_batch(topics_for_check, doc_excerpt)
        for t, verdict in zip(topics_for_check, verdicts):
            if verdict is None:
                verdict = {"covered": False,
                           "detail": f"Could not confirm coverage of {t['label']}; review manually."}
            grounded.append({
                "topic": t["label"],
                "covered": verdict["covered"],
                "detail": verdict["detail"],
                "sources": t["sources"],
            })

    # Level 2: general best-practice suggestions for areas outside the reference set.
    covered_topics = [t["label"] for t in topics_for_check]
    general = [{"suggestion": s} for s in _general_suggestions(document_text, covered_topics)]
    return {"grounded": grounded, "general": general}


if __name__ == "__main__":
    test_messages = [
        "what is a firewall",
        "how does subnetting work",
        "explain the cia triad",
        "what is a proxy server",
        "what does ip addressing mean",
    ]
    for msg in test_messages:
        print(f"--- {msg} ---")
        print(answer_general_security(msg))
        print()

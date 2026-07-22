import os
import sys
import dotenv
from groq import Groq

dotenv.load_dotenv()

# Make the data_retrieval modules importable. Those files import each other as
# flat modules (e.g. "from loader import load_pdf"), so we add the
# data_retrieval folder itself to sys.path, not the repo root.
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "data_retrieval"))

from embedder import build_vectorstore_from_folder, load_existing_vectorstore
from retriever import search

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
CAPABILITY - asking what the assistant can do, who it is, or what it's for
REPEAT - asking to repeat or redo the previous question
QUESTION - a question specifically about password policy, MFA, incident response, OWASP Top 10, or NIST CSF (the documents in this project)
UNCLEAR - too vague, incomplete, or meaningless on its own (e.g. "what", "bro", "huh")
GENERAL_SECURITY -  a cybersecurity concept question NOT specific to those documents (e.g. firewalls, subnetting, CIA triad, proxies, IP addressing)



Message: "{message}"

Label:"""

    response = client.chat.completions.create(
        model="llama-3.1-8b-instant",
        messages=[{"role": "user", "content": prompt}],
        temperature=0,
        max_tokens=5,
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
    prompt = f"""Answer the question using ONLY the context below.
Do not use outside knowledge, and do not add facts not present in the context.
Do not comment on whether the context is sufficient, and do not hedge.
Either answer directly from the context, or if the answer truly isn't there,
reply with exactly this sentence and nothing else:
"I don't know based on the provided documents."

Context:
{context}

Question: {question}"""

    response = client.chat.completions.create(
        model="llama-3.1-8b-instant",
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

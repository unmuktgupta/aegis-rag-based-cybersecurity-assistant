"""
chat.py
-------
Command-line chatbot for the cybersecurity assistant.

Run with:  python chat.py
(from the repo root, same folder this file is in)

Run tests instead (no real input needed):
  python chat.py --test

Type your question and press Enter. Type 'exit' or 'quit' to stop.

Each message is classified (via one small Groq call) into one of:
  GREETING   -> casual reply, no document lookup
  CAPABILITY -> canned "what I can do" reply, no document lookup
  REPEAT     -> re-runs your last real question
  QUESTION   -> answered from the policy documents
  UNCLEAR    -> asks you to rephrase, doesn't guess
  GENERAL_SECURITY -> answered from general security knowledge OUTSIDE of documents
"""

import sys

from llm import (
    get_vectorstore,
    answer_with_sources,
    classify_intent,
    casual_reply,
    CAPABILITY_REPLY,
    UNCLEAR_REPLY,
    answer_general_security,
)


def main():
    print("Loading knowledge base...")
    vectorstore = get_vectorstore()

    print("\nAegis Cybersecurity Assistant")
    print("Ask a question about the policy documents, or just say hi. Type 'exit' or 'quit' to stop.\n")

    last_question = None

    while True:
        user_input = input("You: ").strip()

        if not user_input:
            continue

        if user_input.lower() in ("exit", "quit"):
            print("Goodbye.")
            break

        intent = classify_intent(user_input)

        if intent == "REPEAT":
            if last_question is None:
                print("\nBot: You haven't asked anything yet.\n")
                continue
            question = last_question

        elif intent == "GREETING":
            print(f"\nBot: {casual_reply(user_input)}\n")
            continue

        elif intent == "CAPABILITY":
            print(f"\nBot: {CAPABILITY_REPLY}\n")
            continue

        elif intent == "UNCLEAR":
            print(f"\nBot: {UNCLEAR_REPLY}\n")
            continue

        elif intent == "GENERAL_SECURITY":
            question = user_input
            answer = answer_general_security(question)
            print(f"\nBot: {answer}\n")
            last_question = question
            continue

        else:  # QUESTION
            question = user_input
            last_question = question

        answer, results = answer_with_sources(vectorstore, question)

        print(f"\nBot: {answer}\n")

        if results:
            print("Sources:")
            for r in results:
                source = r["source"].split("/")[-1].split("\\")[-1] if r["source"] else "unknown"
                print(f"  - {source}, page {r['page']} (score {r['score']:.3f})")
            print()


def run_scripted_test():
    """
    Feeds a fixed list of messages into main() as if typed by hand, so
    you can watch the whole conversation flow without touching main()
    at all. Works by temporarily replacing input() with a function that
    pulls the next message off a list instead of reading the keyboard.
    """
    import builtins

    test_messages = [
        "hi",
        "what can you do",
        "what",
        "what is required for MFA",
        "again",
        "what is a firewall",
        "again",
        "how does subnetting work",
        "explain the cia triad",
        "bro",
        "exit",
    ]
    messages = iter(test_messages)

    def fake_input(prompt=""):
        msg = next(messages)
        print(prompt + msg)
        return msg

    real_input = builtins.input
    builtins.input = fake_input
    try:
        main()
    finally:
        builtins.input = real_input


if __name__ == "__main__":
    if "--test" in sys.argv:
        run_scripted_test()
    else:
        main()

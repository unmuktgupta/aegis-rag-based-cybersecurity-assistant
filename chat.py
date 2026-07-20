"""
chat.py
-------
Command-line chatbot for the cybersecurity assistant.

Run with:  python chat.py
(from the repo root, same folder this file is in)

Type your question and press Enter. Type 'exit' or 'quit' to stop.

Each message is classified (via one small Groq call) into one of:
  GREETING   -> casual reply, no document lookup
  CAPABILITY -> canned "what I can do" reply, no document lookup
  REPEAT     -> re-runs your last real question
  QUESTION   -> answered from the policy documents
  UNCLEAR    -> asks you to rephrase, doesn't guess
"""

from llm import (
    get_vectorstore,
    answer_with_sources,
    classify_intent,
    casual_reply,
    CAPABILITY_REPLY,
    UNCLEAR_REPLY,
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


if __name__ == "__main__":
    main()

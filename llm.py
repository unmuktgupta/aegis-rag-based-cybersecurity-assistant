from groq import Groq
import os
import dotenv

dotenv.load_dotenv()
client = Groq(api_key=os.getenv("GROQ_API_KEY"))


def ask_grounded_question(context, question):
    prompt = f"""Answer the question using ONLY the context below.
If the answer isn't in the context, say "I don't know based on the provided documents."

Context:
{context}

Question: {question}"""

    response = client.chat.completions.create(
        model="llama-3.1-8b-instant", messages=[{"role": "user", "content": prompt}]
    )
    return response.choices[0].message.content


# test it with a fake chunk for now (Person 1 will hand you real ones later)
fake_context = "Company policy requires all passwords to be rotated every 90 days and must be at least 12 characters long."
question = "How often should passwords be changed?"

print(ask_grounded_question(fake_context, question))

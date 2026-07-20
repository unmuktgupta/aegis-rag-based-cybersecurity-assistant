"""
test_pipeline.py
----------------
Job: Run the whole Person 1 pipeline end-to-end against the real sample
documents (OWASP Top 10 2025, NIST CSF Policy Guide, Incident Policy,
MFA Access Policy) and print out search results so you can sanity-check
that everything works and that matches are actually relevant.

Run with:  python test_pipeline.py
"""

from embedder import build_vectorstore_from_folder
from retriever import search

# ---------------------------------------------------------------------
# Step 1: Build (or rebuild) the vectorstore from every PDF in sample_docs/
# ---------------------------------------------------------------------
print("=" * 60)
print("BUILDING VECTORSTORE FROM sample_docs/")
print("=" * 60)
vectorstore = build_vectorstore_from_folder("sample_docs")

# ---------------------------------------------------------------------
# Step 2: Try a few test queries relevant to the actual documents
# ---------------------------------------------------------------------
queries = [
    "what is broken access control",
    "what are the functions of the nist cybersecurity framework",
    "what should be done when an incident is declared",
    "what is required for multi-factor authentication",
    "what is the OWASP top 10 injection vulnerability",
]

for query in queries:
    print("\n" + "=" * 60)
    print(f"QUERY: {query}")
    print("=" * 60)
    results = search(vectorstore, query, k=3)
    for r in results:
        print(f"[{r['score']:.3f}] {r['source']} (page {r['page']})")
        print(r["chunk_text"][:250].replace("\n", " "))
        print("-" * 40)

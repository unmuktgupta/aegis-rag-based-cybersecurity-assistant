"""
retriever.py
------------
Job: Take a question, search the vector database for the most relevant
chunks, and return them in a clean, predictable format.

This is the function Person 2 plugs directly into their answer-generation
logic (RAG: retrieve chunks -> feed them + the question to the LLM).
"""


def search(vectorstore, query, k=4):
    """
    Search the vectorstore for the k most relevant chunks to a query.

    Args:
        vectorstore (Chroma): a built or reloaded vectorstore
        query (str): the user's question
        k (int): how many chunks to return

    Returns:
        list[dict]: each dict has:
            - chunk_text (str): the actual chunk content
            - score (float): similarity distance (LOWER = more similar,
              since Chroma's default is a distance metric, not a
              similarity percentage)
            - source (str): which PDF this chunk came from
            - page (int): which page of that PDF
    """
    results = vectorstore.similarity_search_with_score(query, k=k)

    formatted = []
    for doc, score in results:
        formatted.append({
            "chunk_text": doc.page_content,
            "score": score,
            "source": doc.metadata.get("source"),
            "page": doc.metadata.get("page"),
        })
    return formatted


def search_within_document(vectorstore, query, source_filename, k=4):
    """
    Same as search(), but filtered to chunks from ONE specific document.
    Useful when the UI lets a user pick "search only this file".

    Args:
        vectorstore (Chroma): a built or reloaded vectorstore
        query (str): the user's question
        source_filename (str): must match the 'source' metadata exactly
        k (int): how many chunks to return

    Returns:
        list[dict]: same shape as search()
    """
    results = vectorstore.similarity_search_with_score(
        query, k=k, filter={"source": source_filename}
    )

    formatted = []
    for doc, score in results:
        formatted.append({
            "chunk_text": doc.page_content,
            "score": score,
            "source": doc.metadata.get("source"),
            "page": doc.metadata.get("page"),
        })
    return formatted


if __name__ == "__main__":
    # Quick manual test: python retriever.py
    from embedder import build_vectorstore_from_folder

    vs = build_vectorstore_from_folder("sample_docs")
    results = search(vs, "what is broken access control")
    for r in results:
        print(f"[{r['score']:.3f}] {r['source']} p.{r['page']}")
        print(r["chunk_text"][:200])
        print()

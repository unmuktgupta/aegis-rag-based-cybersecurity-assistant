"""
embedder.py
-----------
Job: Turn text chunks into embeddings (lists of numbers representing
meaning) and store them in a Chroma vector database on disk.

Also handles building a vectorstore from an ENTIRE FOLDER of PDFs at
once (this is what you'll use for your real project with multiple
documents like OWASP Top 10, NIST CSF, incident policy, MFA policy).

Uses a free, local embedding model (all-MiniLM-L6-v2) — no API key,
no per-call cost. First run downloads the model (~80MB), then it's
cached locally.
"""

import os
from langchain_community.embeddings import HuggingFaceEmbeddings
from langchain_community.vectorstores import Chroma

from loader import load_pdf
from chunker import chunk_documents


def get_embedding_model():
    """Return the shared local embedding model."""
    return HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")


def build_vectorstore(chunks, persist_dir="./chroma_db"):
    """
    Embed a list of chunks and store them in a persistent Chroma DB.

    Args:
        chunks (list[Document]): output of chunker.chunk_documents()
        persist_dir (str): folder where the vector DB is saved to disk

    Returns:
        Chroma: the vectorstore object, ready to search
    """
    embeddings = get_embedding_model()
    vectorstore = Chroma.from_documents(
        documents=chunks,
        embedding=embeddings,
        persist_directory=persist_dir,
    )
    return vectorstore


def build_vectorstore_from_folder(folder_path, persist_dir="./chroma_db"):
    """
    Load, chunk, and embed every PDF in a folder into ONE shared vectorstore.
    This is the main entry point Person 2 and Person 3 will call.

    Args:
        folder_path (str): path to a folder containing .pdf files
        persist_dir (str): folder where the vector DB is saved to disk

    Returns:
        Chroma: the vectorstore object, containing chunks from every PDF
    """
    all_chunks = []

    pdf_files = [f for f in os.listdir(folder_path) if f.lower().endswith(".pdf")]
    if not pdf_files:
        raise FileNotFoundError(f"No PDF files found in {folder_path}")

    for filename in sorted(pdf_files):
        path = os.path.join(folder_path, filename)
        print(f"Loading {filename}...")
        pages = load_pdf(path)
        chunks = chunk_documents(pages)
        all_chunks.extend(chunks)
        print(f"  -> {len(chunks)} chunks")

    print(f"Total chunks across all documents: {len(all_chunks)}")

    return build_vectorstore(all_chunks, persist_dir=persist_dir)


def load_existing_vectorstore(persist_dir="./chroma_db"):
    """
    Reload a previously-built vectorstore from disk without re-embedding
    everything from scratch. Use this once your DB is already built and
    you just want to run more searches (e.g. from the Streamlit app).

    Args:
        persist_dir (str): folder where the vector DB was saved

    Returns:
        Chroma: the reloaded vectorstore object
    """
    embeddings = get_embedding_model()
    return Chroma(persist_directory=persist_dir, embedding_function=embeddings)


if __name__ == "__main__":
    # Quick manual test: python embedder.py
    vs = build_vectorstore_from_folder("sample_docs")
    print("Vectorstore built with", vs._collection.count(), "chunks stored")

"""
chunker.py
----------
Job: Take the pages produced by loader.py and cut them into smaller,
overlapping pieces of text ("chunks"). Chunks are what actually get
embedded and searched — a whole document is too big to hand to an LLM
or embed as a single unit.

Overlap matters: if a sentence gets cut exactly at a chunk boundary,
the overlap ensures it also appears (fully) in the neighboring chunk.
"""

try:
    # Newer langchain versions (1.x) split this into its own package
    from langchain_text_splitters import RecursiveCharacterTextSplitter
except ImportError:
    # Older langchain versions keep it here
    from langchain.text_splitter import RecursiveCharacterTextSplitter


def chunk_documents(pages, chunk_size=800, chunk_overlap=150):
    """
    Split page-level Documents into smaller chunk Documents.

    Args:
        pages (list[Document]): output of loader.load_pdf()
        chunk_size (int): target size of each chunk, in characters
        chunk_overlap (int): how many characters neighboring chunks share

    Returns:
        list[Document]: chunked Documents, each keeps the source metadata
                         (filename, page number) from its parent page
    """
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
    )
    chunks = splitter.split_documents(pages)
    return chunks


if __name__ == "__main__":
    # Quick manual test: python chunker.py
    from loader import load_pdf

    pages = load_pdf("sample_docs/owasp_top_10_2025.pdf")
    chunks = chunk_documents(pages)
    print(f"Produced {len(chunks)} chunks from {len(pages)} pages")
    print("--- First chunk preview ---")
    print(chunks[0].page_content)
    print("--- First chunk metadata ---")
    print(chunks[0].metadata)

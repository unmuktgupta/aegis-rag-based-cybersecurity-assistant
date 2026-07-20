"""
loader.py
---------
Job: Open a PDF file and pull the raw text out of it, page by page.

Uses PyPDFLoader from LangChain, which wraps pypdf and returns a list
of Document objects — one per page — each with .page_content (the text)
and .metadata (source filename, page number).

SCANNED / IMAGE-BASED PDFS:
Some PDFs (e.g. exported from a scanner, or "print to PDF" of a screenshot)
have no actual text layer — pypdf will read them and get back empty
strings for every page. To handle this automatically, load_pdf() checks
how much text came back; if it's basically nothing, it falls back to
OCR (Optical Character Recognition) using pytesseract, which renders
each page as an image and reads the text out of the pixels.

Requires two system packages (already handled if you followed the setup
steps): tesseract-ocr and poppler-utils (for pdftoppm/pdf2image).
"""

from langchain_community.document_loaders import PyPDFLoader
from langchain_core.documents import Document

# If a PDF's total extracted text is shorter than this, treat it as
# "probably scanned" and fall back to OCR.
MIN_TEXT_LENGTH_BEFORE_OCR = 20


def _ocr_pdf(pdf_path):
    # OCR fallback dependencies — only imported/used if a PDF has no text layer
    from pdf2image import convert_from_path
    import pytesseract

    """
    Fallback loader for scanned/image-only PDFs: render each page as an
    image, then run OCR to extract text from it.

    Args:
        pdf_path (str): path to the .pdf file

    Returns:
        list[Document]: one Document per page, with OCR'd text
    """
    print(f"  [OCR] No text layer found in {pdf_path} -- running OCR instead...")
    images = convert_from_path(pdf_path)

    pages = []
    for i, image in enumerate(images):
        text = pytesseract.image_to_string(image)
        pages.append(
            Document(
                page_content=text,
                metadata={"source": pdf_path, "page": i, "total_pages": len(images), "ocr": True},
            )
        )
    return pages


def load_pdf(pdf_path):
    """
    Load a single PDF and return a list of page-level Document objects.
    Automatically falls back to OCR if the PDF has no extractable text
    layer (i.e. it's a scanned document or an image saved as PDF).

    Args:
        pdf_path (str): path to the .pdf file

    Returns:
        list[Document]: one Document per page
    """
    loader = PyPDFLoader(pdf_path)
    pages = loader.load()

    total_text = sum(len(p.page_content.strip()) for p in pages)

    if total_text < MIN_TEXT_LENGTH_BEFORE_OCR:
        pages = _ocr_pdf(pdf_path)

    return pages


if __name__ == "__main__":
    # Quick manual test: run `python loader.py` to sanity check on its own
    import sys
    test_path = sys.argv[1] if len(sys.argv) > 1 else "sample_docs/owasp_top_10_2025.pdf"
    pages = load_pdf(test_path)
    print(f"Loaded {len(pages)} pages from {test_path}")
    print("--- First page preview ---")
    print(pages[0].page_content[:300])

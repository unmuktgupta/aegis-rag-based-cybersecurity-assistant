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

import os

from langchain_community.document_loaders import PyPDFLoader
from langchain_core.documents import Document

# If a PDF's total extracted text is shorter than this, treat it as
# "probably scanned" and fall back to OCR for the whole document.
MIN_TEXT_LENGTH_BEFORE_OCR = 20

# A single page with less text than this is treated as having no text layer
# (a scanned page inside an otherwise-normal PDF) and is OCR'd on its own.
MIN_PAGE_TEXT_BEFORE_OCR = 20


class OCRDependencyError(RuntimeError):
    """
    Raised when the OCR fallback can't run because a required piece isn't
    installed. Carries a clear, actionable message (which tool is missing and
    how to install it) instead of letting a raw pdf2image/pytesseract traceback
    surface to the user.
    """


# OCR needs TWO system binaries on PATH, on top of the pip packages. pdf2image
# and pytesseract are just thin wrappers that shell out to these — installing
# the pip packages alone is not enough.
_POPPLER_HINT = (
    "Poppler is not installed or not on PATH. pdf2image needs Poppler's "
    "'pdftoppm'/'pdfinfo' binaries to turn PDF pages into images.\n"
    "  Windows : choco install poppler   (or download from "
    "https://github.com/oschwartz10612/poppler-windows/releases and add its "
    "bin\\ folder to PATH)\n"
    "  macOS   : brew install poppler\n"
    "  Linux   : sudo apt-get install poppler-utils\n"
    "Then restart your shell so the new PATH takes effect."
)
_TESSERACT_HINT = (
    "Tesseract OCR is not installed or not on PATH. pytesseract needs the "
    "'tesseract' binary to read text out of page images.\n"
    "  Windows : choco install tesseract   (or install the UB-Mannheim build "
    "from https://github.com/UB-Mannheim/tesseract/wiki and add it to PATH)\n"
    "  macOS   : brew install tesseract\n"
    "  Linux   : sudo apt-get install tesseract-ocr\n"
    "Then restart your shell so the new PATH takes effect."
)


def _looks_like_missing_poppler(err):
    """pdf2image raises PDFInfoNotInstalledError, but across versions/platforms
    a missing Poppler can also surface as a generic FileNotFoundError mentioning
    pdftoppm/pdfinfo. Match on both."""
    name = type(err).__name__
    text = str(err).lower()
    return (
        "PDFInfoNotInstalled" in name
        or "PDFPageCount" in name
        or "poppler" in text
        or "pdftoppm" in text
        or "pdfinfo" in text
    )


def _looks_like_missing_tesseract(err):
    name = type(err).__name__
    text = str(err).lower()
    return "TesseractNotFound" in name or "tesseract" in text


def _ocr_pdf(pdf_path):
    """
    Fallback loader for scanned/image-only PDFs: render each page as an
    image, then run OCR to extract text from it.

    Args:
        pdf_path (str): path to the .pdf file

    Returns:
        list[Document]: one Document per page, with OCR'd text

    Raises:
        OCRDependencyError: with a clear, actionable message if pdf2image /
            pytesseract or their system binaries (Poppler / Tesseract) are
            missing — rather than a raw, confusing traceback.
    """
    # OCR fallback dependencies — only imported/used if a PDF has no text layer.
    try:
        from pdf2image import convert_from_path
        import pytesseract
    except ImportError as err:
        raise OCRDependencyError(
            "This PDF has no text layer, so it needs OCR — but the Python OCR "
            "packages aren't installed.\n"
            "  pip install pdf2image pytesseract\n"
            "You'll also need the Poppler and Tesseract system binaries.\n\n"
            f"(original error: {err})"
        ) from err

    print(f"  [OCR] No text layer found in {pdf_path} -- running OCR instead...")

    # Step 1: PDF -> images (needs Poppler).
    try:
        images = convert_from_path(pdf_path)
    except Exception as err:
        if _looks_like_missing_poppler(err):
            raise OCRDependencyError(
                f"Could not OCR '{os.path.basename(pdf_path)}'.\n{_POPPLER_HINT}\n\n"
                f"(original error: {type(err).__name__}: {err})"
            ) from err
        raise OCRDependencyError(
            f"Could not render '{os.path.basename(pdf_path)}' to images for OCR.\n"
            f"(original error: {type(err).__name__}: {err})"
        ) from err

    # Step 2: images -> text (needs Tesseract).
    pages = []
    for i, image in enumerate(images):
        try:
            text = pytesseract.image_to_string(image)
        except Exception as err:
            if _looks_like_missing_tesseract(err):
                raise OCRDependencyError(
                    f"Could not OCR '{os.path.basename(pdf_path)}'.\n{_TESSERACT_HINT}\n\n"
                    f"(original error: {type(err).__name__}: {err})"
                ) from err
            raise OCRDependencyError(
                f"OCR failed on page {i + 1} of '{os.path.basename(pdf_path)}'.\n"
                f"(original error: {type(err).__name__}: {err})"
            ) from err
        pages.append(
            Document(
                page_content=text,
                metadata={"source": pdf_path, "page": i, "total_pages": len(images), "ocr": True},
            )
        )
    return pages


def _ocr_page(pdf_path, page_index):
    """Render and OCR a single 0-based page, returning its text."""
    from pdf2image import convert_from_path
    import pytesseract

    images = convert_from_path(pdf_path, first_page=page_index + 1, last_page=page_index + 1)
    if not images:
        return ""
    return pytesseract.image_to_string(images[0])


def _ocr_empty_pages(pdf_path, pages):
    """
    Top up a document that mostly HAS a text layer but contains a few
    scanned/image-only pages. Whole-document OCR never fires for these (the
    document as a whole is well above the threshold), so without this those
    pages contribute nothing at all and their content is silently lost.

    Best-effort by design: unlike whole-document OCR this never raises, because
    a mostly-readable document should still load when the OCR binaries are
    missing — we just keep whatever text was already extracted.
    """
    empty = [
        i for i, p in enumerate(pages)
        if len(p.page_content.strip()) < MIN_PAGE_TEXT_BEFORE_OCR
    ]
    if not empty:
        return pages

    name = os.path.basename(pdf_path)
    print(f"  [OCR] {name}: {len(empty)} page(s) have no text layer -- OCR'ing just those...")

    recovered = 0
    for i in empty:
        try:
            text = _ocr_page(pdf_path, i)
        except Exception as err:
            # Whatever stopped page one stops the rest too — say so once.
            print(f"  [OCR] could not OCR page {i + 1} of {name} "
                  f"({type(err).__name__}: {err}); leaving remaining pages as-is.")
            break
        if text.strip():
            pages[i].page_content = text
            pages[i].metadata["ocr"] = True
            recovered += 1

    print(f"  [OCR] recovered text on {recovered}/{len(empty)} page(s) of {name}")
    return pages


def load_pdf(pdf_path):
    """
    Load a single PDF and return a list of page-level Document objects.

    Two levels of OCR fallback:
      1. If the WHOLE document has essentially no text layer (a scan, or an
         image saved as PDF), OCR every page.
      2. Otherwise, OCR any individual pages that came back empty, so scanned
         pages inside an otherwise-normal document aren't silently dropped.

    Args:
        pdf_path (str): path to the .pdf file

    Returns:
        list[Document]: one Document per page
    """
    loader = PyPDFLoader(pdf_path)
    pages = loader.load()

    total_text = sum(len(p.page_content.strip()) for p in pages)

    if total_text < MIN_TEXT_LENGTH_BEFORE_OCR:
        return _ocr_pdf(pdf_path)

    return _ocr_empty_pages(pdf_path, pages)


if __name__ == "__main__":
    # Quick manual test: run `python loader.py` to sanity check on its own
    import sys
    test_path = sys.argv[1] if len(sys.argv) > 1 else "sample_docs/owasp_top_10_2025.pdf"
    pages = load_pdf(test_path)
    print(f"Loaded {len(pages)} pages from {test_path}")
    print("--- First page preview ---")
    print(pages[0].page_content[:300])

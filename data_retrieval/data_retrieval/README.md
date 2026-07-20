# Data & Retrieval — Person 1

RAG document-retrieval pipeline: load PDFs → chunk → embed → search.

## Folder structure

```
data_retrieval/
├── sample_docs/          ← your 4 real PDFs go here (already included)
├── chroma_db/             ← vector database, auto-created on first run
├── loader.py              ← PDF -> text (with OCR fallback for scans)
├── chunker.py              ← text -> overlapping chunks
├── embedder.py             ← chunks -> embeddings -> Chroma vector DB
├── retriever.py             ← question -> relevant chunks
├── test_pipeline.py          ← runs everything end-to-end, prints results
├── requirements.txt
└── README.md
```

## Setup (do this once)

### 1. Python packages
```bash
pip install -r requirements.txt --break-system-packages
```

### 2. OCR system packages
Two of your PDFs (`incident_policy.pdf` and `mfa_access_policy.pdf`) are
**scanned/image-based** — they have no real text layer, so `pypdf` alone
reads them as empty. `loader.py` automatically detects this and falls
back to OCR, but OCR needs two system tools installed (not just pip
packages):

**Windows:**
- Install Tesseract: https://github.com/UB-Mannheim/tesseract/wiki (download the installer, add it to PATH)
- Install poppler: download from https://github.com/oschwartz10612/poppler-windows/releases, unzip, add the `bin` folder to PATH

**Mac:**
```bash
brew install tesseract poppler
```

**Linux:**
```bash
sudo apt-get install tesseract-ocr poppler-utils
```

Without these, `loader.py` will error out specifically on the two scanned
PDFs — the OWASP and NIST PDFs (which have real text) will work fine
either way.

## Running it

```bash
python test_pipeline.py
```

First run downloads the embedding model (`all-MiniLM-L6-v2`, ~80MB) —
this needs an internet connection once, then it's cached locally.

Expected output: for each test query, the top 3 matching chunks with
their source PDF, page number, and a similarity score (lower = closer
match, since Chroma uses distance, not percentage).

## What each real document looks like to the pipeline

| File | Pages | Has text layer? | Notes |
|---|---|---|---|
| `owasp_top_10_2025.pdf` | 32 | Yes | Slide deck, ~31 chunks |
| `nist_csf_policy_guide.pdf` | 28 | Yes | Dense reference doc, ~56 chunks |
| `incident_policy.pdf` | 2 | No — OCR used | Scanned policy doc |
| `mfa_access_policy.pdf` | 2 | No — OCR used | Scanned policy doc |

## Interface for Person 2 / Person 3

Two functions, one shared result format:

```python
from embedder import build_vectorstore_from_folder
from retriever import search

vectorstore = build_vectorstore_from_folder("sample_docs")
results = search(vectorstore, "your question here", k=4)
```

`results` is a list of dicts:
```python
{
    "chunk_text": "...",     # the actual retrieved text
    "score": 0.42,            # lower = more similar
    "source": "sample_docs/owasp_top_10_2025.pdf",
    "page": 8,
}
```

Once built, reload the same vectorstore later without re-embedding:
```python
from embedder import load_existing_vectorstore
vectorstore = load_existing_vectorstore()
```

## Tuning

If search results feel off, adjust in `chunker.py`:
- `chunk_size` (default 800) — smaller for the OWASP slide-style content,
  larger for the dense NIST document
- `chunk_overlap` (default 150) — increase if answers feel like they're
  missing surrounding context

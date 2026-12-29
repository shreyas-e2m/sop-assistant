import re
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

import fitz  # PyMuPDF

from app.config import settings


@dataclass
class ParsedChunk:
    section_heading: str
    chunk_index: int
    content: str
    page_number: Optional[int] = None


_MD_HEADING_RE = re.compile(r"^(#{1,6})\s+(.*)$")
_PDF_HEADING_RE = re.compile(r"^(\d+(?:\.\d+)*\.?)\s+[A-Z].{1,80}$")


def _split_long_text(text: str, max_chars: int, overlap: int) -> list[str]:
    """Split a long section into overlapping chunks on paragraph/sentence boundaries."""
    cleaned = text.strip()
    if len(cleaned) <= max_chars:
        return [cleaned] if cleaned else []

    chunks: list[str] = []
    start = 0
    length = len(cleaned)

    while start < length:
        end = min(start + max_chars, length)
        if end < length:
            # Prefer breaking at a paragraph or sentence boundary
            break_pos = max(
                cleaned.rfind("\n\n", start, end),
                cleaned.rfind(". ", start, end),
                cleaned.rfind("\n", start, end),
            )
            if break_pos > start + max_chars // 3:
                end = break_pos + (1 if cleaned[break_pos] == "." else 0)

        piece = cleaned[start:end].strip()
        if piece:
            chunks.append(piece)

        if end >= length:
            break
        start = max(end - overlap, start + 1)

    return chunks


def parse_markdown(file_path: Path) -> list[ParsedChunk]:
    """Extract heading-based sections from a Markdown file and chunk long sections."""
    text = file_path.read_text(encoding="utf-8")
    lines = text.splitlines()

    sections: list[tuple[str, list[str]]] = []
    current_heading = "Introduction"
    current_lines: list[str] = []

    for line in lines:
        match = _MD_HEADING_RE.match(line.strip())
        if match:
            body = "\n".join(current_lines).strip()
            if body:
                sections.append((current_heading, current_lines))
            current_heading = match.group(2).strip()
            current_lines = []
        else:
            current_lines.append(line)

    if "\n".join(current_lines).strip():
        sections.append((current_heading, current_lines))

    chunks: list[ParsedChunk] = []
    idx = 0
    for heading, body_lines in sections:
        body = "\n".join(body_lines).strip()
        for piece in _split_long_text(
            body, settings.max_chunk_chars, settings.chunk_overlap_chars
        ):
            chunks.append(
                ParsedChunk(
                    section_heading=heading,
                    chunk_index=idx,
                    content=piece,
                    page_number=None,
                )
            )
            idx += 1

    return chunks


def parse_pdf(file_path: Path) -> list[ParsedChunk]:
    """Extract text and simple headings from a PDF using PyMuPDF, preserving page numbers."""
    doc = fitz.open(file_path)
    sections: list[tuple[str, int, list[str]]] = []
    current_heading = "Introduction"
    current_page = 1
    current_lines: list[str] = []

    try:
        for page_idx, page in enumerate(doc, start=1):
            page_text = page.get_text("text") or ""
            for raw_line in page_text.splitlines():
                line = raw_line.strip()
                if not line:
                    current_lines.append("")
                    continue

                if _PDF_HEADING_RE.match(line):
                    body = "\n".join(current_lines).strip()
                    if body:
                        sections.append((current_heading, current_page, current_lines))
                    current_heading = line
                    current_page = page_idx
                    current_lines = []
                else:
                    if not current_lines:
                        current_page = page_idx
                    current_lines.append(line)

            # Flush at page boundary so page numbers remain accurate
            body = "\n".join(current_lines).strip()
            if body:
                sections.append((current_heading, page_idx, current_lines))
                current_lines = []
    finally:
        doc.close()

    chunks: list[ParsedChunk] = []
    idx = 0
    for heading, page_num, body_lines in sections:
        body = "\n".join(body_lines).strip()
        for piece in _split_long_text(
            body, settings.max_chunk_chars, settings.chunk_overlap_chars
        ):
            chunks.append(
                ParsedChunk(
                    section_heading=heading,
                    chunk_index=idx,
                    content=piece,
                    page_number=page_num,
                )
            )
            idx += 1

    return chunks


def parse_document(file_path: Path, file_type: str) -> list[ParsedChunk]:
    if file_type == "Markdown":
        return parse_markdown(file_path)
    if file_type == "PDF":
        return parse_pdf(file_path)
    raise ValueError(f"Unsupported file_type: {file_type}")

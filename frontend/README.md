# SOP Assistant with Citations — Frontend POC

A polished, interactive **frontend-only** proof of concept built with **Next.js**, **TypeScript**, and **Tailwind CSS**.

> **Note:** This is a demonstration POC using dummy data and browser-side React state. It does **not** include FastAPI, PostgreSQL, pgvector, real embeddings, or Gemini API calls.

## Pages

- **`/`** — Overview landing page linking to each section.
- **`/admin`** — Admin Dashboard:
  - Upload dummy PDF or Markdown SOP files.
  - Watch simulated 4-step processing: Text extraction → Heading-based chunking → Embedding generation → Indexing completed.
  - Re-index existing documents.
  - Version management demo (uploading a newer version marks the previous version as `Superseded` and the new one as `Current`).
  - View dummy passages for any SOP document.
- **`/chat`** — Employee Chat Interface:
  - Conversational UI with predefined demo scenarios:
    1. **Answer found:** *"What is the process for onboarding a new client?"*
    2. **Answer not found:** *"What is the company's work-from-home reimbursement policy?"*
    3. **Overlapping SOPs:** *"What approvals are required before launching a campaign?"*
    4. **Version management:** *"When should the kickoff meeting happen?"*
  - Clickable citation chips (SOP name, version, section heading) that open the Source Passage panel.
  - Thumbs-up / thumbs-down feedback buttons with confirmation.
- **`/architecture`** — Planned production architecture diagram showing Frontend, Backend (FastAPI), Database (PostgreSQL + pgvector), External Services (Google Gemini API & Cloud Object Storage), plus both the Document Ingestion and Question Answering flows.

## Getting Started

```bash
cd "SOP assistant POC"
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000) in your browser.

On Windows PowerShell, if `npm.ps1` is blocked by execution policy, use `npm.cmd`:

```powershell
cd "SOP assistant POC"
npm.cmd install
npm.cmd run dev
```

## Production Build

```bash
npm run build
npm start
```

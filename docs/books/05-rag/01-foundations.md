# Why Retrieval-Augmented Generation

Large language models know a great deal, but not *your* data: internal runbooks, last week's incident, a customer's
contract, today's prices. Their knowledge is frozen at training time, compressed and unverifiable. **Retrieval-Augmented
Generation (RAG)** fixes this by retrieving relevant information at question time and putting it into the prompt,
so the model answers from evidence it can cite.

## What RAG gives you

| Problem with a bare LLM | How RAG addresses it |
|---|---|
| No access to private or recent data | Retrieve it at query time |
| Hallucinations | Ground answers in retrieved text; abstain when nothing relevant is found |
| No sources | Cite the chunks used |
| Permissions | Retrieve only documents the user may see |
| Cost of fine-tuning to "teach" facts | Update the index instead of the model |
| Stale knowledge | Re-index changed documents continuously |

## RAG vs long context vs fine-tuning

Modern models accept up to 1M tokens. Why not paste the whole knowledge base?

- **Cost and latency:** you pay for every input token on every request. A 500k-token prompt is expensive and slow,
  even with caching.
- **Scale:** most corpora are far bigger than any context window.
- **Focus:** a short, relevant context usually produces better answers than a huge noisy one.
- **Permissions and freshness** are easier to enforce per query.

Long context and RAG are complementary: retrieve generously (more and bigger chunks than in the 4k-context era), and
use prompt caching for stable shared context. Fine-tuning changes *behaviour and style*, not reliably facts (Book 02).

## The minimal RAG loop

```mermaid
flowchart LR
  Q[User question] --> R[Retrieve relevant chunks]
  KB[(Indexed knowledge base)] --> R
  R --> P[Build prompt:<br/>instructions + chunks + question]
  P --> L[LLM]
  L --> A[Answer with citations]
```

Twenty lines of code produce a demo. Making it *reliable* takes engineering in every box: ingestion quality,
chunking, retrieval recall, reranking precision, prompt design, verification and evaluation. That is what this book
is about.

# RAG Architecture

## Two pipelines

```mermaid
flowchart TB
  subgraph Offline[Indexing pipeline - batch / streaming]
    S[Sources: docs, wikis, tickets, PDFs, DBs] --> X[Extract & clean]
    X --> M[Enrich metadata<br/>owner, ACL, dates]
    M --> C[Chunk]
    C --> E[Embed]
    C --> L[Lexical index]
    E --> V[(Vector index)]
  end
  subgraph Online[Query pipeline - per request]
    U[Question + user context] --> QT[Query transformation]
    QT --> HR[Hybrid retrieval<br/>with ACL filters]
    V --> HR
    L --> HR
    HR --> RR[Rerank]
    RR --> CA[Context assembly<br/>token budget]
    CA --> G[Generate with citations]
    G --> VF[Verify grounding]
    VF --> OUT[Answer + sources]
  end
```

## Components and their failure modes

| Component | Typical failure | Symptom |
|---|---|---|
| Extraction | Tables mangled, headers lost, PDF columns interleaved | Retrieval finds garbage text |
| Chunking | Answer split across chunks; chunks without context | Partial or wrong answers |
| Embedding | Model weak on domain jargon | Relevant chunks not retrieved |
| Retrieval | Exact IDs missed (vector only) or paraphrases missed (BM25 only) | Low recall |
| Reranking | None, or poor | Right chunk retrieved but ranked 15th and cut off |
| Context assembly | Too many irrelevant chunks; budget overflow | Diluted answers, higher cost |
| Generation | Ignores context; mixes in training knowledge | Hallucinated details |
| Verification | Missing | Bad answers reach users unflagged |

A useful debugging rule: **first check retrieval, then generation.** If the right chunk isn't in the context, no
prompt will fix the answer.

## Reference implementation in this series

Project `08-rag-applications` implements every box above in TypeScript. `RagPipeline` is framework-agnostic, with
NestJS as the delivery layer. Capstone C1 extends it with PDF ingestion, persistent vector storage, streaming chat and
a web UI.

# Ingestion and Parsing

Garbage in, garbage out applies doubly to RAG: the model can only cite what extraction preserved.

## Source types

| Source | Extraction approach | Watch out for |
|---|---|---|
| Markdown / HTML | Parse structure (headings, lists, code blocks) | Navigation chrome, duplicated boilerplate |
| PDF (digital) | Text extraction with layout (pdf.js / pdf-parse) | Multi-column order, headers/footers, hyphenation |
| PDF (scanned) | OCR | Accuracy; tables |
| Office documents | docx/pptx parsers | Embedded images and charts |
| Tickets, chat | API export, thread reconstruction | Noise, PII |
| Databases | SQL → text templates, or tool calls instead of RAG | Freshness; often better served by tools (Book 09) |

Claude can also read PDFs and images directly (Book 03). For small document sets, sending the PDF itself with
citations enabled can beat a text-extraction pipeline.

## Cleaning and normalisation

- Remove boilerplate (menus, cookie banners, repeated footers).
- Normalise whitespace and Unicode; fix hyphenation across line breaks.
- Preserve structure: headings, lists, tables (as Markdown), code blocks.
- De-duplicate near-identical documents (versions, copies), which otherwise flood the results.

## Metadata is half the value

Store with every chunk: `doc_id`, title, section path, source URL, owner, created/updated dates, document type,
language, **access control list** and version. Metadata enables filtering ("only runbooks", "only my team"),
freshness boosting, citations with links, permission enforcement, and deletion.

```ts
interface ChunkMetadata {
  docId: string; title: string; section: string; url: string;
  owner: string; updatedAt: string; docType: "runbook" | "adr" | "postmortem";
  acl: string[]; // groups allowed to read
}
```

## Incremental indexing

Hash document content. Re-chunk and re-embed only what changed, delete chunks of removed documents, and run on a
schedule or from change events (webhooks). Book 06's pipeline chapter has the TypeScript pattern.

# Chunking Strategies

Chunking determines the unit of retrieval and citation. Chunks that are too small lose context; chunks that are too
large dilute relevance and waste tokens.

## Strategies

| Strategy | How | Pros | Cons |
|---|---|---|---|
| Fixed-size with overlap | Every N tokens, overlapping by M | Simple, predictable | Cuts sentences and sections |
| Recursive | Split by paragraph → sentence → word until under N | Respects natural boundaries | Ignores document semantics |
| Structure-aware (Markdown/HTML) | One chunk per section, split if too long | Topic-aligned; citations name sections | Needs structured input |
| Semantic | Split where embedding similarity between sentences drops | Topic shifts without headings | Extra compute; tuning |
| Parent–child (small-to-big) | Retrieve small chunks, return their parent section | Precise retrieval + full context | More storage and logic |
| Contextual chunks | Prepend document/section context to each chunk before embedding | Chunks understandable alone | Slightly larger index |

Project 08 implements fixed, recursive and Markdown strategies:

```ts
export function markdownChunks(doc: SourceDocument, opts: ChunkOptions): Chunk[] {
  // walk lines; on each heading, flush the previous section as a chunk (split further if > opts.size)
  // and keep a heading path such as "Deployment Guide > Rolling back" for citations and embedding context
}
export const embeddingText = (c: Chunk) => `${c.section}\n${c.text}`;
```

## Contextual retrieval

Anthropic's *Contextual Retrieval* technique asks an LLM to write a short, chunk-specific context (where the chunk sits
in the document) and prepends it before embedding and before BM25 indexing. Combined with reranking, Anthropic
reported large reductions in retrieval failures
(https://www.anthropic.com/news/contextual-retrieval). Prompt caching makes generating these contexts affordable,
because the full document is a cached prefix across all its chunks. Project 08's `embeddingText` is the cheap,
heading-path version of the same idea.

## Choosing size

- Start with **structure-aware chunks of ~200–500 tokens** for prose documentation, plus heading context.
- FAQ / Q&A content: one Q&A per chunk.
- Code: chunk by function or class, with file path and signature context.
- Tables: keep a table with its caption and header row; consider one row per chunk for large tables.
- Then **measure**: try 2–3 configurations on your eval set (project 08's `npm run eval`).

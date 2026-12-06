# Book Outlines (authoring plan)

Each book lives in `docs/books/NN-slug/` with a `book.json` and chapter files `NN-*.md`
(one H1 per chapter). Every book ends with: Interview Questions & Answers, Exercises & Solutions, References.
Claude-specific facts must come from `docs/references/claude-verified-facts.md`.

| Book | Folder | Chapters (H1) | Projects |
|---|---|---|---|
| 01 AI & ML Fundamentals | 01-ai-fundamentals | What AI Is · Math Toolkit · Linear Regression & Gradient Descent · Classification & Metrics · Unsupervised Learning · Neural Networks & Backprop · Training in Practice · From Deep Learning to LLMs · Interview · Exercises · References | 01 |
| 02 LLMs, Transformers, Tokenization & Prompting | 02-llms-and-prompt-engineering | Language Modeling · Tokenization · Embeddings & Positions · Attention & Transformer · Training LLMs · Inference & Reasoning · Prompt Engineering Fundamentals · Advanced Prompting & Structured Output · Context Engineering · Prompt Evaluation · Interview · Exercises · References | 02, 05 |
| 03 Claude Ecosystem | 03-claude-ecosystem | Claude Overview · Claude.ai Web · Claude Desktop · Models & Selection · Messages API in TS · Streaming · Tool Use · Structured Outputs, Vision, PDFs, Citations · Caching, Batches, Tokens & Cost · Errors & Reliability · Cloud Platforms · Interview · Exercises · References | 03 |
| 04 Claude Code CLI | 04-claude-code-cli | Introduction & Install · Interactive Workflow · Memory · Settings & Permissions · Commands & Skills · MCP in Claude Code · Hooks Overview · Headless & CI · Engineering Workflows · Parallel Development · Context & Cost Management · Interview · Exercises · References | 04 |
| 05 RAG | 05-rag | Why RAG · Architecture · Ingestion · Chunking · Retrieval · Reranking & Query Transformation · Generation & Citations · Advanced RAG · Evaluating RAG · Production RAG · Interview · Exercises · References | 08, C1 |
| 06 Embeddings, Semantic Search & Vector DBs | 06-embeddings-vector-db | Vector Representations · Embedding Models · Similarity Metrics · Lexical Search · Semantic Search · Hybrid Search · ANN Indexes · Vector DB Landscape · pgvector · Search Evaluation · Interview · Exercises · References | 05, 06, 07 |
| 07 LangChain & LangGraph | 07-langchain-langgraph | LangChain Overview · Models & Prompts · LCEL · Structured Output · Retrieval Chains · Tools · LangGraph Concepts · State & Reducers · Routing & Loops · Persistence · Human-in-the-Loop · Multi-Agent Graphs · Frameworks vs Plain Code · Interview · Exercises · References | 09, 10, C3 |
| 08 MCP | 08-mcp | Why MCP · Architecture · Protocol · Transports · Tools · Resources · Prompts · Building Servers in TS · Clients & Testing · MCP with Claude · Security · Interview · Exercises · References | 11, C2 |
| 09 AI Agents | 09-ai-agents | What Is an Agent · Workflow Patterns · The Agent Loop · Tool Design · Memory · Planning & Reflection · Guardrails · Claude Agent SDK & Managed Agents · Evaluating Agents · Interview · Exercises · References | 12 |
| 10 Skills, Subagents, Hooks & Plugins | 10-claude-extensibility | Extensibility Model · Skills · Advanced Skills · Subagents · Hooks · Plugins · Design Patterns · Interview · Exercises · References | 13, 14 |
| 11 Production AI Engineering | 11-production-ai | LLM App Architecture · Reliability · Cost · Latency · Security · Observability · Evals in CI · Deployment · Governance · Interview · Exercises · References | 16 |
| 12 Advanced Architecture & Multi-Agent | 12-ai-architecture | Reference Architectures · Multi-Agent Patterns · Communication & State · Orchestration with LangGraph · Human Approval · Evaluating MAS · Failure Modes · Case Study · Interview · Exercises · References | 15, C3 |

# Glossary

Concise definitions with the book where the concept is covered in depth.

| Term | Definition | Book |
|---|---|---|
| Activation function | Non-linear function applied to a neuron's output (ReLU, sigmoid, tanh, GELU). Without it, stacked layers collapse into one linear map. | 01 |
| Agent | A system where an LLM decides which actions (tool calls) to take in a loop until a goal is met. | 09 |
| Agentic workflow | A predefined sequence of LLM calls and tools orchestrated by code; less autonomous than an agent. | 09 |
| ANN (Approximate Nearest Neighbour) | Search that trades a little recall for large speed-ups over exact k-NN (HNSW, IVF, PQ). | 06 |
| Attention | Mechanism that lets each token weigh every other token: softmax(QKᵀ/√d)·V. | 02 |
| Backpropagation | Chain-rule algorithm that computes gradients of the loss w.r.t. every weight. | 01 |
| Batch API | Asynchronous API that processes many requests at ~50% cost with relaxed latency. | 03, 11 |
| Bias–variance trade-off | Simple models underfit (high bias); complex models overfit (high variance). | 01 |
| BM25 | Lexical ranking function using term frequency, inverse document frequency and length normalisation. | 06 |
| BPE (Byte-Pair Encoding) | Tokenization that iteratively merges the most frequent adjacent symbol pairs. | 02 |
| Checkpointer | LangGraph component that persists graph state after each step, enabling resume, time-travel and human-in-the-loop. | 07 |
| Chunking | Splitting documents into retrievable pieces (fixed, recursive, semantic, structure-aware). | 05 |
| Circuit breaker | Pattern that stops calling a failing dependency for a cool-down period. | 11 |
| Citation | Reference from a generated claim back to the source chunk that supports it. | 05 |
| CLAUDE.md | Markdown file Claude Code loads as persistent project/user instructions. | 04 |
| Context engineering | Deliberately choosing what goes into the context window: instructions, retrieved data, tools, memory, history. | 02, 10 |
| Context window | Maximum tokens (input + output) a model can attend to in one request. | 02 |
| Cosine similarity | Dot product of two vectors divided by the product of their norms; angle-based similarity. | 06 |
| Cross-encoder | Model that scores a (query, document) pair jointly; accurate, used for reranking. | 05, 06 |
| Data residency | Control over where data is stored and processed. On the Claude API and Claude Platform on AWS, `inference_geo` restricts where inference runs; partner platforms rely on region choice. | 13 |
| Decoder-only transformer | Architecture of GPT/Claude-style LLMs: causal self-attention predicting the next token. | 02 |
| Effort | Claude API parameter (`output_config.effort`) trading depth of reasoning against tokens/latency. | 03 |
| Egress guard | A check at the network boundary that refuses to send a request if it still contains sensitive data (e.g. PII patterns) after redaction. | 13 |
| Embedding | Dense vector representation of text (or images) where semantic similarity ≈ geometric closeness. | 06 |
| Epoch | One full pass over the training data. | 01 |
| Evaluation (eval) | Repeatable test set + scoring method measuring LLM system quality. | 02, 11 |
| Few-shot prompting | Including worked examples in the prompt to steer format and behaviour. | 02 |
| Fine-tuning | Further training of a pre-trained model on task-specific data. | 02 |
| Forward Deployed Engineer (FDE) | An engineer who builds and ships systems inside a customer's environment and owns the outcome: discovery, scoping, build, evals, pilot and handoff. | 13 |
| Function calling | See *Tool use*. | 03 |
| Gradient descent | Iteratively moving parameters against the gradient of the loss. | 01 |
| Grounding | Constraining answers to provided sources; detecting unsupported claims. | 05 |
| Guardrails | Input/output checks: PII redaction, prompt-injection detection, schema validation, policy filters. | 11 |
| Hallucination | Fluent but unsupported or false model output. | 02, 05 |
| HNSW | Hierarchical Navigable Small World graph — the most common ANN index. | 06 |
| Holdout split | Golden-set questions never used while tuning prompts or retrieval; a gap between dev and holdout scores signals overfitting. | 13 |
| Hook (Claude Code) | User-defined command/HTTP/prompt handler that runs at lifecycle events such as `PreToolUse`. | 10 |
| Human-in-the-loop (HITL) | Pausing automation for a human approval or edit. | 07, 12 |
| Hybrid search | Combining lexical (BM25) and vector results, e.g. with Reciprocal Rank Fusion. | 06 |
| IDF | Inverse document frequency: log-scaled rarity of a term across a corpus. | 06 |
| Inference | Running a trained model to produce outputs. | 01 |
| JSON Schema | Vocabulary for describing JSON structure; used for tool inputs and structured outputs. | 03 |
| k-means | Clustering algorithm alternating assignment and centroid update. | 01 |
| KV cache | Cached attention keys/values that make autoregressive generation fast. | 02 |
| LangChain | Framework of composable LLM components (prompts, models, parsers, retrievers). | 07 |
| LangGraph | Library for stateful, cyclic, multi-actor LLM graphs with persistence. | 07 |
| LCEL | LangChain Expression Language: `prompt.pipe(model).pipe(parser)` composition. | 07 |
| Learning rate | Step size in gradient descent. | 01 |
| LLM | Large Language Model: a transformer trained to predict the next token on massive text corpora. | 02 |
| Logits | Unnormalised scores before softmax. | 01, 02 |
| Loss function | Quantity minimised during training (MSE, cross-entropy). | 01 |
| MCP | Model Context Protocol: open JSON-RPC protocol for connecting AI apps to tools, resources and prompts. | 08 |
| MCP resource | Read-only, URI-addressable data exposed by an MCP server. | 08 |
| MCP tool | Callable function with a JSON Schema input exposed by an MCP server. | 08 |
| Memory (agent) | Short-term (conversation), long-term (persisted facts), episodic (past runs) state. | 09 |
| MRR | Mean Reciprocal Rank: average of 1/rank of the first relevant result. | 06 |
| Multi-agent system | Several specialised agents coordinated by a supervisor, pipeline, or shared state. | 12 |
| nDCG | Normalised Discounted Cumulative Gain: graded ranking quality metric. | 06 |
| Overfitting | Model memorises training data and generalises poorly. | 01 |
| pgvector | PostgreSQL extension providing a vector type and ANN indexes (HNSW, IVFFlat). | 06 |
| Pilot | A time-boxed deployment to a small group of real users in their real workflow, with go/no-go criteria agreed beforehand. | 13 |
| Plugin (Claude Code) | Package of skills, commands, agents, hooks and MCP servers with a `plugin.json` manifest. | 10 |
| Positional encoding | Information about token order injected into transformer inputs (sinusoidal, RoPE). | 02 |
| Precision / Recall | Precision = TP/(TP+FP); recall = TP/(TP+FN). | 01 |
| Prompt caching | Reusing processed prompt prefixes across requests to cut cost and latency. | 03, 11 |
| Prompt injection | Untrusted input that tries to override the system's instructions. | 11 |
| Quantization | Storing weights or vectors at lower precision (int8, binary) to save memory. | 06 |
| RAG | Retrieval-Augmented Generation: retrieve relevant context, then generate an answer grounded in it. | 05 |
| ReAct | Agent pattern interleaving reasoning and acting (tool calls) with observations. | 09 |
| Recall@k | Fraction of relevant documents that appear in the top-k results. | 06 |
| Reranking | Second-stage reordering of retrieved candidates with a stronger scorer. | 05 |
| RRF | Reciprocal Rank Fusion: score = Σ 1/(k + rankᵢ) across result lists. | 06 |
| Self-attention | Attention where queries, keys and values all come from the same sequence. | 02 |
| Semantic cache | Cache keyed by embedding similarity of prompts rather than exact text. | 11 |
| Skill (Claude) | Folder with `SKILL.md` instructions (+ optional scripts/resources) that Claude loads on demand. | 10 |
| Softmax | Turns logits into a probability distribution. | 01, 02 |
| Stop reason | Why generation ended: `end_turn`, `max_tokens`, `tool_use`, `refusal`, ... | 03 |
| Streaming | Receiving tokens incrementally via server-sent events. | 03 |
| Structured outputs | Constraining model output to a JSON Schema. | 03 |
| Subagent | Specialised assistant with its own context window, prompt and tool set that the main agent delegates to. | 10 |
| Success criteria | Metric, threshold, measurement method and owner agreed with the customer before building; the contract an engagement is judged by. | 13 |
| Supervised learning | Learning from labelled input/output pairs. | 01 |
| System prompt | Highest-priority instructions that frame model behaviour. | 02 |
| Temperature | Sampling randomness; not accepted by the newest Claude models (use effort/prompting). | 02, 03 |
| TF-IDF | Term frequency × inverse document frequency weighting. | 06 |
| Token | Unit of text a model processes (sub-word piece); ~4 characters of English on average. | 02 |
| Tool use | Model emits a structured request to call a developer-defined function; the app executes it and returns the result. | 03, 09 |
| Transformer | Neural architecture built from attention + feed-forward blocks with residual connections. | 02 |
| Unsupervised learning | Finding structure in unlabelled data (clustering, dimensionality reduction). | 01 |
| Use-case scoring | Ranking candidate AI use cases on value, feasibility, verifiability, error tolerance and time to value, with vetoes for infeasible or unverifiable ones. | 13 |
| Vector database | Database optimised for storing embeddings and similarity search with metadata filters. | 06 |
| Worktree | Git feature for multiple working directories on separate branches; used for parallel Claude Code sessions. | 04 |
| Zero-shot prompting | Asking the model to perform a task with instructions only, no examples. | 02 |

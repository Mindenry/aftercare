# ADR-0008: AI provider abstraction with read-only tools

Status: Accepted. Date: 2026-11-30. Owner: ORACLE. Reviewers: AEGIS, NOVA.

## Context

The AI assistant is a convenience for staff: summarize a case, suggest a checklist, find a knowledge article, explain an SLA. It is not part of the warranty decision, stock, money or state machine. Customers may use it to understand their case, but it must not expose another customer's data.

The product must work with no AI configured, and an organization may forbid AI entirely. Providers change; the code should not.

## Decision

Define an `AiProvider` port with adapters for OpenAI-compatible chat completions, Anthropic and a generic "other" shape.

- `ai_providers` stores name, kind, base URL and `credential_ref`, which is the name of an environment variable, never the secret.
- `ai_models` stores model name, token limit and cost per 1k tokens; one default per organization.
- `POST /ai/chat` resolves the model, builds a bounded prompt from allowed context, calls the provider with a 60-second timeout, records an `ai_execution` and returns the message plus tool calls.
- Tools are a fixed registry of reads: case summary, work-order summary, product and warranty lookup, inventory availability, knowledge search, SLA status. No tool writes, sends, decides warranty, changes stock or closes work.
- Context ids are resolved through the normal tenant-scoped services. A case id from another organization is `404`.
- With no active provider, or with `organizations.settings.aiEnabled = false`, the endpoint returns `503 SERVICE_UNAVAILABLE` with a friendly, non-retryable message. Every other feature works.
- Prompts and responses are stored as 2,000-character excerpts for quality review; full content is not persisted.
- Token and cost usage is recorded per execution. Cost is an estimate from the configured rates.
- `ai:admin` configures providers and models; `ai:use` talks to the assistant. Both are audited.

## Consequences

Positive:

- The product is fully usable without AI, which keeps the demo and the enterprise deployment honest.
- A provider can be replaced without touching case, warranty or inventory code.
- Read-only tools make prompt injection unable to change business state. The worst case is a misleading summary, which is labeled as AI output.
- Per-organization disable and per-execution cost tracking are available.

Negative and limits:

- The assistant cannot perform actions, so "create a work order for me" is out of scope. That is deliberate.
- Provider APIs differ; the adapter normalizes the common chat shape and falls back to plain text for tool calls it does not understand.
- Cost tracking is approximate and depends on correct rates in `ai_models`.
- Prompt injection can still leak data the user is allowed to see, or produce a wrong summary. Outputs are advisory and never written into a decision.
- No streaming in v1; a long answer waits for the full response or times out.

## Alternatives considered

- **Call one vendor SDK directly.** Rejected: vendor lock-in and a second credential model.
- **Agent with write tools.** Rejected: warranty and stock need deterministic, auditable paths. A model must not mutate them.
- **No AI at all.** Rejected: the product brief asks for an optional assistant, and the abstraction keeps the risk contained.
- **Vector database and RAG service.** Rejected for v1: knowledge search uses MySQL full-text over articles, which is enough for the seeded corpus.

## References

- `docs/ARCHITECTURE.md` sections 7.1 and 14.
- `docs/architecture/API_CONTRACT.md` section 4.18.
- `docs/architecture/DATA_MODEL_CONTRACT.md` AI tables.

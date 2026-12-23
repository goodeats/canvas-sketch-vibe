# Should triangle-mcp publish workflow skills?

[PAT-135](https://linear.app/patndev/issue/PAT-135) · 2026-12-23 · [dev at 7da51b26](https://github.com/goodeats/canvas-sketch-vibe/tree/7da51b26c7084b33f9db0154271ea67a489dbf63)

**Keep the existing make-art prompt. Defer the Skills extension.** A user can already request the workflow when needed. Publishing the same steps again would add another copy to maintain without a verified way for our clients to discover it automatically.

## What changed since November

Three revisit triggers have fired since [the 11-tool snapshot](https://github.com/goodeats/canvas-sketch-vibe/blob/f9300237d300f78586490b91240af25d7a1eab42/packages/triangle-mcp/src/create-server.ts).

- **Growth.** The [tool assembler](../../packages/triangle-mcp/src/tools/register-tools.ts) calls 22 registration functions for 23 tools. [Batch](../../packages/triangle-mcp/src/tools/batch.ts) registers two. Palettes, sequences and batches broaden the work an agent can do.
- **Resources and prompts.** The [server](../../packages/triangle-mcp/src/create-server.ts) now serves guides and roll assets, returns resource links and registers one prompt. The [PAT-88](https://linear.app/patndev/issue/PAT-88) prerequisites are present. There is no monolithic instruction block to shrink or Skills catalog to migrate.
- **Repeatable workflow.** With an optional idea and preset, make-art guides the user through small recipe edits, previewing several rolls, choosing a keeper, starring and exporting. It points to `triangle://docs/first-image`. The [stdio tests](../../packages/triangle-mcp/test/server.e2e.test.ts) exercise prompt listing, retrieval with an idea and resource reads. The [repo skill](../../.cursor/skills/make-art/SKILL.md) also covers local work.

## What the extension would add

[SEP-2640](https://modelcontextprotocol.io/seps/2640-skills-extension) is Final. Under the [published extension](https://modelcontextprotocol.io/extensions/skills/overview), the server advertises resources and `io.modelcontextprotocol/skills` in `server/discover`. A host can select a relevant workflow from metadata in `skills/list`, optionally refresh it with `skills/get`, then fetch SKILL.md and supporting files via `resources/read`. The host verifies file sizes and digests. This could help an agent choose between several playbooks. It does not reduce the tool list.

[GitHub v2.2.0](https://github.com/github/github-mcp-server/releases/tag/v2.2.0) introduced 18 workflows. Today's [server setup](https://github.com/github/github-mcp-server/blob/main/pkg/github/server.go) supports a configurable catalog. The [flag documentation](https://github.com/github/github-mcp-server/blob/main/docs/feature-flags.md) describes an important compatibility cost. Enabling Skills suppresses instructions even for unaware clients. GitHub filters by required tools on each connection and enforces the same restrictions on direct reads. Loading grants no permissions. Any future trial here should preserve the prompt and tool descriptions, enforce those filters and treat even verified content as untrusted.

## Client evidence and next check

The [MCP extension matrix](https://modelcontextprotocol.io/extensions/client-matrix) lists partial ChatGPT support. Cursor and Claude (web, Desktop and Code) have blank Skills cells. Grok Bot has no entry. **Support is unknown for all three target families.** A blank cell cannot establish incompatibility. Local SKILL.md support and ordinary MCP resource reads cannot establish extension support either. No target client was tested in this review.

Revisit when a second recurring workflow, such as comparing palette batches, causes observed selection errors or repeated manual guidance. First record the exact host version and transport and confirm it discovers, selects and reads a skill on a known supporting server. Compare the same task with an explicit prompt. Pilot opt-in Skills only if discovery saves user steps or prevents errors while prompt-only clients retain the current workflow.

## Local evidence

On Node 24, loading createServer in process with `node --import tsx` confirmed 23 registered tools and one prompt. Calling its handler with “navy with two pinks” returned the requested idea and default green-field preset. This checks the server in isolation. The build, local links, structure (via the Node loader), lint and typecheck passed. Full verification remains open because the sandbox denied IPC and loopback listeners and all three test suites reported failures.

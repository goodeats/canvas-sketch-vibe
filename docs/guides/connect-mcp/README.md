# Connect the triangle MCP server

The **triangle** MCP server lets Cursor work with the same engine and library as
the hosted app. Ask for presets, recipes, rolls, stars, and exports in chat, and
the agent calls the tools for you.

This guide is the short setup. The full tool list, protocol details, and error
codes live in the [MCP server reference](/docs/mcp); keep that page open while
you connect.

## Before you start

- Cursor installed.
- Access to the hosted app at [traingles.com](https://traingles.com), or a local
  clone if you want the stdio server.
- The server's **Bearer token**, if the owner has enabled auth on the hosted
  endpoint. Ask the owner for it directly. Never put the token in a recipe, a
  commit, or this repository.

## Connect the hosted server

The hosted endpoint is:

```text
https://traingles.com/mcp
```

1. In Cursor, open **Settings → Customize → MCP**.
2. Add a server named `triangle-hosted` with that URL.
3. Add one header: `Authorization: Bearer <your token>`.
4. Enable the server. Cursor should list the triangle tools.
5. Ask: "Show me the triangle presets." If the tools answer, you are connected.

The endpoint is POST-only and stateless, and it shares the hosted library. Rolls
saved through it appear on [Rolls](/rolls) straight away.

Staging uses `https://staging.traingles.com/mcp` with the same setup.

If the connection fails, check the challenge: `503` means the server has no
token configured, and `401` means the token is missing or wrong. The
[MCP server reference](/docs/mcp) has the full behaviour.

## Alternate: local stdio server

If you cloned the repository, `.cursor/mcp.json` already configures a local
`triangle` server. Enable it under **Customize → MCP** and it uses your local
`data/art.sqlite` instead of the hosted library. That path is handy while
editing recipes on disk; it is not needed to make a first piece.

## Make something

Once connected, ask in plain language:

- "Roll green-field four times and save the rolls."
- "Make it navy and pink with fewer, bigger triangles."
- "Star the second roll."
- "Give me my starred roll at 4000 px."

The server accepts inline recipes, stored recipe names, and a saved roll as a
starting point. The exact arguments are on the [MCP server reference](/docs/mcp).

## Where next

- [Make your first image in Lab](/guides/first-image) — the app path, no clone
  needed.
- [MCP server reference](/docs/mcp) — every tool and its input.
- [Recipe reference](/docs/recipes) — the JSON the agent edits.
- [Glossary](/docs/glossary) — recipe, roll, seed, revision, and pin.

# Guides

Walkthroughs for making art with the triangle engine, starting in the hosted
app. Image guides are real engine output from a committed recipe and seed
(`npm run guide:render`), checked by `packages/triangle-core/test/guides.test.ts`.

| Guide | You end with |
| ----- | ------------ |
| [Make your first image in Lab](first-image/README.md) | One saved recipe, four rolls, a starred keeper, and a 1080 px + print-size PNG |
| [Connect the MCP server](connect-mcp/README.md) | The triangle server enabled in Cursor, ready to roll and star from chat |
| [Export and print](export-and-print/README.md) | A 1080 px share and a print-size PNG from the same saved roll |

The same articles render in the app at `/guides`. Publishing is waiting on
Studio and is out of scope for now.

Reference: [`docs/recipes.md`](../recipes.md). Writing a new guide: the
`write-guide` skill.

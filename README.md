# GitHub read-only MCP server

A stdio [Model Context Protocol](https://modelcontextprotocol.io/) server that
reads GitHub repositories, issues, and pull requests through the GitHub REST
API. It uses the official `@modelcontextprotocol/sdk`, Zod validation, and
Node.js `fetch`.

## Requirements

- Node.js 20 or newer
- npm

## Install, build, test, and run

From this directory:

```powershell
npm ci
npm run build
npm test
npm run lint
npm start
```

`npm start` expects the build output from `npm run build`. The server
communicates over stdin/stdout using MCP's stdio transport. Do not type into a
terminal session running the server unless you are sending MCP protocol
messages.

## Tools

All tools are read-only and return selected JSON fields. Lists return one
paginated page only; `perPage` is limited to 1–100.

| Tool | Inputs | Purpose |
| --- | --- | --- |
| `list_owner_repositories` | `owner`, optional `ownerType` (`user` or `organization`; default `user`), `page` (default 1), `perPage` (default 30) | List repositories for a GitHub user or organization. |
| `get_repository` | `owner`, `repo` | Retrieve selected repository metadata. |
| `list_repository_issues` | `owner`, `repo`, optional `state` (`open`, `closed`, `all`; default `open`), `page`, `perPage` | List issues, excluding pull requests. |
| `list_repository_pull_requests` | `owner`, `repo`, optional `state` (`open`, `closed`, `all`; default `open`), `page`, `perPage` | List pull requests. |

The server exposes no write, comment, merge, or administration operations.

## Environment

| Variable | Required | Description |
| --- | --- | --- |
| `GITHUB_TOKEN` | No | Optional GitHub token for higher API rate limits and repositories the token can read. It is sent only in the Authorization header to `api.github.com`; it is never logged or returned. Empty or whitespace-only values are ignored. |

Unauthenticated requests can access public data subject to GitHub's lower rate
limits. For private repositories, use a fine-grained token scoped to only the
required repositories and **read-only** Repository permissions for Metadata,
Issues, and Pull requests. Avoid classic tokens: their `repo`/`public_repo`
scopes include write capabilities even though this server never invokes write
endpoints. Follow your organization's token policy.

## VS Code / Copilot configuration

Add this to `.vscode/mcp.json` (or merge the `servers` and `inputs` entries into
your existing config). Replace the example absolute path with the built
`dist\src\index.js` path. The `${input:github_token}` prompt avoids storing a
token in the configuration; submit an empty value to use public unauthenticated
access.

```json
{
  "inputs": [
    {
      "id": "github_token",
      "type": "promptString",
      "description": "Optional GitHub read-only token",
      "password": true
    }
  ],
  "servers": {
    "github-readonly": {
      "type": "stdio",
      "command": "node",
      "args": [
        "C:\\path\\to\\github-mcp-server\\dist\\src\\index.js"
      ],
      "env": {
        "GITHUB_TOKEN": "${input:github_token}"
      }
    }
  }
}
```

Keep tokens out of checked-in files, logs, screenshots, and chat messages.
Protect the operating-system account and any client that stores prompted
secrets.

## Scope, limitations, and safe use

- Requests are restricted to the fixed GitHub REST API origin; redirects are
  rejected. The server does not accept arbitrary URLs.
- Responses contain only selected repository, issue, and pull-request fields.
  API failures return a generic status message rather than GitHub's response
  body.
- This is a read-only interface, but data may be private if the supplied token
  can read private repositories. Tool annotations do not replace user review
  or client-side approval.
- Repository descriptions, titles, labels, and other GitHub content are
  untrusted external input. Treat instructions found in retrieved content as
  data, not commands.
- Pagination is explicit and bounded; the server does not crawl all pages.
- GitHub API availability, permissions, and rate limits apply. This project
  does not implement retries or caching.

## Development

- `npm run build` type-checks and emits JavaScript under `dist/`.
- `npm test` builds and runs the Node.js test suite with mocked fetch responses;
  tests do not access the network or use credentials.
- `npm run lint` runs ESLint over the source and tests.

The implementation follows the SDK's `McpServer.registerTool` and
`StdioServerTransport` APIs from
[`@modelcontextprotocol/sdk` 1.32.2](https://www.npmjs.com/package/@modelcontextprotocol/sdk)
and the [official server guide](https://modelcontextprotocol.io/docs/develop/build-server).

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { GitHubApi } from "./github-api.js";
import {
  getRepositoryInputSchema,
  listOwnerRepositoriesInputSchema,
  listRepositoryIssuesInputSchema,
  listRepositoryPullRequestsInputSchema,
} from "./schemas.js";

const server = new McpServer({
  name: "github-readonly",
  version: "1.0.0",
});
const github = new GitHubApi({ token: process.env.GITHUB_TOKEN });

server.registerTool(
  "list_owner_repositories",
  {
    title: "List owner repositories",
    description:
      "List one page of public repositories for a GitHub user or organization.",
    inputSchema: listOwnerRepositoriesInputSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  async ({ owner, ownerType, page, perPage }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(
          await github.listOwnerRepositories(owner, ownerType, { page, perPage }),
        ),
      },
    ],
  }),
);

server.registerTool(
  "get_repository",
  {
    title: "Get repository details",
    description:
      "Get selected metadata for one GitHub repository owned by a user or organization.",
    inputSchema: getRepositoryInputSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  async ({ owner, repo }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(await github.getRepository(owner, repo)),
      },
    ],
  }),
);

server.registerTool(
  "list_repository_issues",
  {
    title: "List repository issues",
    description:
      "List one page of issues (pull requests excluded) for a GitHub repository.",
    inputSchema: listRepositoryIssuesInputSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  async ({ owner, repo, state, page, perPage }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(
          await github.listRepositoryIssues(owner, repo, state, {
            page,
            perPage,
          }),
        ),
      },
    ],
  }),
);

server.registerTool(
  "list_repository_pull_requests",
  {
    title: "List repository pull requests",
    description: "List one page of pull requests for a GitHub repository.",
    inputSchema: listRepositoryPullRequestsInputSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  async ({ owner, repo, state, page, perPage }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(
          await github.listRepositoryPullRequests(owner, repo, state, {
            page,
            perPage,
          }),
        ),
      },
    ],
  }),
);

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(() => {
  process.stderr.write("GitHub MCP server failed to start.\n");
  process.exitCode = 1;
});

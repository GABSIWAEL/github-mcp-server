import { z } from "zod/v4";

const ownerSchema = z
  .string()
  .min(1)
  .max(39)
  .regex(/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/);
const repoSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9._-]+$/)
  .refine((value) => value !== "." && value !== "..");
const paginationSchema = {
  page: z.number().int().min(1).max(10_000).default(1),
  perPage: z.number().int().min(1).max(100).default(30),
};
const stateSchema = z.enum(["open", "closed", "all"]).default("open");

export const listOwnerRepositoriesInputSchema = z
  .object({
    owner: ownerSchema.describe("GitHub user or organization login"),
    ownerType: z.enum(["user", "organization"]).default("user"),
    ...paginationSchema,
  })
  .strict();

export const getRepositoryInputSchema = z
  .object({
    owner: ownerSchema.describe("GitHub user or organization login"),
    repo: repoSchema.describe("Repository name"),
  })
  .strict();

export const listRepositoryIssuesInputSchema = z
  .object({
    owner: ownerSchema.describe("GitHub user or organization login"),
    repo: repoSchema.describe("Repository name"),
    state: stateSchema.describe("Issue state filter"),
    ...paginationSchema,
  })
  .strict();

export const listRepositoryPullRequestsInputSchema = z
  .object({
    owner: ownerSchema.describe("GitHub user or organization login"),
    repo: repoSchema.describe("Repository name"),
    state: stateSchema.describe("Pull request state filter"),
    ...paginationSchema,
  })
  .strict();

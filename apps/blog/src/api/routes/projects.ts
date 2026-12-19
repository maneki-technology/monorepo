/**
 * Projects routes: list, create and reorder here, the rest shared with posts in content.ts.
 * All routes are protected by CF Access auth middleware (applied at app level).
 */

import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import type { Env } from "../index.js";
import type { Row } from "@libsql/client";
import { toJson, toBool } from "../db/helpers.js";
import { safeJsonParse } from "../db/utils.js";
import { freeSlug } from "../db/slugs.js";
import { slugify } from "../../lib/slug.js";
import { contentRoutes, slugSchema } from "./content.js";

const createProjectSchema = z.object({
  title: z.string().min(1),
  slug: slugSchema,
  description: z.string().default(""),
  body_md: z.string().default(""),
  tech: z.array(z.string()).default([]),
  url: z.string().nullable().default(null),
  repo: z.string().nullable().default(null),
  image: z.string().nullable().default(null),
  pinned: z.boolean().default(false),
  sort_order: z.number().default(0),
  status: z.enum(["draft", "published"]).default("draft"),
});

const updateProjectSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  body_md: z.string().optional(),
  tech: z.array(z.string()).optional(),
  url: z.string().nullable().optional(),
  repo: z.string().nullable().optional(),
  image: z.string().nullable().optional(),
  pinned: z.boolean().optional(),
  sort_order: z.number().optional(),
  status: z.enum(["draft", "published"]).optional(),
  new_slug: slugSchema.optional(),
});

const toProject = (row: Row) => ({
  ...row,
  tech: safeJsonParse<string[]>(row.tech as string, []),
  pinned: !!row.pinned,
});

export const projects = new Hono<Env>()
  // List projects (optionally filter by status)
  .get("/", async (c) => {
    const status = c.req.query("status");
    const db = c.get("db");

    const sql = status
      ? "SELECT * FROM projects WHERE status = ? ORDER BY sort_order ASC, created_at DESC"
      : "SELECT * FROM projects WHERE status != 'deleted' ORDER BY sort_order ASC, created_at DESC";
    const args = status ? [status] : [];

    const result = await db.execute({ sql, args });
    return c.json({ projects: result.rows.map(toProject) });
  })

  // Create project
  .post("/", zValidator("json", createProjectSchema), async (c) => {
    const {
      title,
      slug: requestedSlug,
      description,
      body_md,
      tech,
      url,
      repo,
      image,
      pinned,
      sort_order,
      status,
    } = c.req.valid("json");
    const db = c.get("db");
    const slug = await freeSlug(db, "project", requestedSlug);

    await db.execute({
      sql: `INSERT INTO projects (title, slug, description, body_md, tech, url, repo, image, pinned, sort_order, status, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
      args: [
        title,
        slug,
        description,
        body_md,
        JSON.stringify(tech),
        url,
        repo,
        image,
        pinned ? 1 : 0,
        sort_order,
        status,
      ],
    });
    const result = await db.execute({
      sql: "SELECT * FROM projects WHERE slug = ?",
      args: [slug],
    });
    return c.json({ ok: true, slug, project: toProject(result.rows[0]) }, 201);
  })

  // Reorder projects (must come before the shared /:slug routes so "reorder" is not read as a slug)
  .put("/reorder", zValidator("json", z.object({ slugs: z.array(z.string()) })), async (c) => {
    const db = c.get("db");
    const { slugs } = c.req.valid("json");
    if (slugs.length) {
      await db.batch(
        slugs.map((slug, i) => ({
          sql: "UPDATE projects SET sort_order = ?, updated_at = datetime('now') WHERE slug = ?",
          args: [i, slug],
        })),
        "write",
      );
    }
    return c.json({ ok: true });
  })

  .route(
    "/",
    contentRoutes({
      kind: "project",
      table: "projects",
      updateSchema: updateProjectSchema,
      columns: {
        title: "title",
        description: "description",
        body_md: "body_md",
        tech: { column: "tech", transform: toJson },
        url: "url",
        repo: "repo",
        image: "image",
        pinned: { column: "pinned", transform: toBool },
        sort_order: "sort_order",
        status: "status",
      },
      tempSlugPrefix: "project-",
      publishedSlug: (updates) => (updates.title ? slugify(updates.title) || null : null),
      snapshotColumns: "'title', title, 'body_md', body_md, 'description', description, 'tech', tech",
      toItem: toProject,
    }),
  );

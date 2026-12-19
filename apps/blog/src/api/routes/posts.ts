/**
 * Posts routes: list and create here, the rest shared with projects in content.ts.
 * All routes are protected by CF Access auth middleware (applied at app level).
 */

import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import type { Env } from "../index.js";
import type { Row } from "@libsql/client";
import { toJson } from "../db/helpers.js";
import { safeJsonParse } from "../db/utils.js";
import { slugify } from "../../lib/slug.js";
import { freeSlug } from "../db/slugs.js";
import { contentRoutes, slugSchema } from "./content.js";

const createPostSchema = z.object({
  title: z.string().min(1),
  slug: slugSchema,
  body_md: z.string(),
  excerpt: z.string().default(""),
  tags: z.array(z.string()).default([]),
  status: z.enum(["draft", "published"]).default("draft"),
  date: z.string().optional(),
});

const updatePostSchema = z.object({
  title: z.string().min(1).optional(),
  body_md: z.string().optional(),
  excerpt: z.string().optional(),
  tags: z.array(z.string()).optional(),
  status: z.enum(["draft", "published"]).optional(),
  date: z.string().optional(),
  new_slug: slugSchema.optional(),
});

const toPost = (row: Row) => ({ ...row, tags: safeJsonParse<string[]>(row.tags as string, []) });

export const posts = new Hono<Env>()
  // List posts (optionally filter by status)
  .get("/", async (c) => {
    const status = c.req.query("status");
    const limit = c.req.query("limit") ? Math.min(Number(c.req.query("limit")), 200) : undefined;
    const offset = c.req.query("offset") ? Number(c.req.query("offset")) : 0;
    const db = c.get("db");

    const where = status ? "WHERE status = ?" : "WHERE status != 'deleted'";
    const args: (string | number)[] = status ? [status] : [];

    // Get total count
    const countResult = await db.execute({ sql: `SELECT COUNT(*) as count FROM posts ${where}`, args });
    const total = countResult.rows[0].count as number;

    let sql = `SELECT * FROM posts ${where} ORDER BY updated_at DESC`;
    if (limit !== undefined) {
      sql += " LIMIT ? OFFSET ?";
      args.push(limit, offset);
    }

    const result = await db.execute({ sql, args });
    const rows = result.rows.map(toPost);
    const response: Record<string, unknown> = { posts: rows, total };
    if (limit !== undefined) {
      response.hasMore = offset + rows.length < total;
    }
    return c.json(response);
  })

  // Create post
  .post("/", zValidator("json", createPostSchema), async (c) => {
    const { title, slug: requestedSlug, body_md, excerpt, tags, status, date } = c.req.valid("json");
    const db = c.get("db");
    const slug = await freeSlug(db, "post", requestedSlug);

    const createdAt = date || new Date().toISOString();
    await db.execute({
      sql: `INSERT INTO posts (title, slug, body_md, excerpt, tags, status, created_at, updated_at, preview_token)
            VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), lower(hex(randomblob(16))))`,
      args: [title, slug, body_md, excerpt, JSON.stringify(tags), status, createdAt],
    });
    const result = await db.execute({
      sql: "SELECT * FROM posts WHERE slug = ?",
      args: [slug],
    });
    return c.json({ ok: true, slug, post: toPost(result.rows[0]) }, 201);
  })

  .route(
    "/",
    contentRoutes({
      kind: "post",
      table: "posts",
      updateSchema: updatePostSchema,
      columns: {
        title: "title",
        body_md: "body_md",
        excerpt: "excerpt",
        tags: { column: "tags", transform: toJson },
        status: "status",
        date: { column: "created_at" },
      },
      tempSlugPrefix: "draft-",
      publishedSlug: (updates) => {
        const base = updates.title ? slugify(updates.title) : "";
        if (!base) return null;
        return updates.date ? `${updates.date}-${base}` : base;
      },
      snapshotColumns: "'title', title, 'body_md', body_md, 'excerpt', excerpt, 'tags', tags, 'date', created_at",
      toItem: toPost,
    }),
  );

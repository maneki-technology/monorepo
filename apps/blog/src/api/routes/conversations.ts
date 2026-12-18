/**
 * Saved AI chat per post/project, shared by review and brainstorm.
 * GET    /:type/:slug        — load messages + settings (defaults when none saved)
 * PUT    /:type/:slug        — upsert messages + settings
 * DELETE /:type/:slug        — delete
 * PATCH  /:type/:slug/rename — move to a new slug
 */

import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import type { Env } from "../index.js";
import { chatMessageSchema, type ChatMessage } from "../ai-stream.js";

type ConversationTable = "review_conversations" | "brainstorm_conversations";

/** settings: column name → schema with a default, e.g. { audience: audienceSchema }. */
export function conversationRoutes(table: ConversationTable, settings: Record<string, z.ZodTypeAny>) {
  const columns = Object.keys(settings);
  const defaults = Object.fromEntries(columns.map((col) => [col, settings[col].parse(undefined) as string]));
  const upsertSchema = z.object({ ...settings, messages: z.array(chatMessageSchema) });

  return new Hono<Env>()
    .get("/:type/:slug", async (c) => {
      const db = c.get("db");
      const type = c.req.param("type");
      const slug = c.req.param("slug");

      const result = await db.execute({
        sql: `SELECT messages, ${columns.join(", ")} FROM ${table} WHERE slug = ? AND type = ?`,
        args: [slug, type],
      });

      if (!result.rows.length) {
        return c.json({ messages: [], ...defaults });
      }

      const row = result.rows[0];
      return c.json({
        messages: JSON.parse(row.messages as string),
        ...Object.fromEntries(columns.map((col) => [col, (row[col] as string) || defaults[col]])),
      });
    })

    .put("/:type/:slug", zValidator("json", upsertSchema), async (c) => {
      const db = c.get("db");
      const type = c.req.param("type");
      const slug = c.req.param("slug");
      const body = c.req.valid("json") as Record<string, unknown> & { messages: ChatMessage[] };

      await db.execute({
        sql: `INSERT INTO ${table} (slug, type, ${columns.join(", ")}, messages, updated_at)
              VALUES (?, ?, ${columns.map(() => "?").join(", ")}, ?, datetime('now'))
              ON CONFLICT (slug, type)
              DO UPDATE SET messages = excluded.messages, ${columns.map((col) => `${col} = excluded.${col}`).join(", ")}, updated_at = excluded.updated_at`,
        args: [slug, type, ...columns.map((col) => body[col] as string), JSON.stringify(body.messages)],
      });

      return c.json({ ok: true });
    })

    .delete("/:type/:slug", async (c) => {
      const db = c.get("db");
      const type = c.req.param("type");
      const slug = c.req.param("slug");

      await db.execute({
        sql: `DELETE FROM ${table} WHERE slug = ? AND type = ?`,
        args: [slug, type],
      });

      return c.json({ ok: true });
    })

    .patch("/:type/:slug/rename", zValidator("json", z.object({ newSlug: z.string().min(1) })), async (c) => {
      const db = c.get("db");
      const type = c.req.param("type");
      const slug = c.req.param("slug");
      const { newSlug } = c.req.valid("json");

      await db.execute({
        sql: `UPDATE ${table} SET slug = ?, updated_at = datetime('now') WHERE slug = ? AND type = ?`,
        args: [newSlug, slug, type],
      });

      return c.json({ ok: true });
    });
}

/**
 * Routes that posts and projects share: get, update, delete, publish, unpublish and the batch actions.
 * Each type passes what differs (kind, columns, temporary slug, snapshot); its own file keeps list,
 * create and anything only it has.
 */

import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import type { Client, Row } from "@libsql/client";
import type { Env } from "../index.js";
import { buildSetClauses, type FieldSpec } from "../db/helpers.js";
import { deletedSlug, freeSlug, moveConversations, TABLES, type SlugKind } from "../db/slugs.js";

export const slugSchema = z
  .string()
  .min(1)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase kebab-case");

const slugListSchema = z.object({ slugs: z.array(z.string()) });

/** Fields every update body may carry, whatever the type. */
interface BaseUpdate {
  title?: string;
  new_slug?: string;
}

export interface ContentType<K extends SlugKind, S extends z.ZodType<BaseUpdate>, Item> {
  /** Also picks the table and the response key (`post` / `project`) */
  kind: K;
  /** Body of PUT /:slug and PUT /:slug/publish */
  updateSchema: S;
  /** Body field to column, for both update and publish (publish ignores `status`) */
  columns: Record<string, FieldSpec>;
  /** Slugs given to new items before they have a title, renamed on first publish */
  tempSlugPrefix: string;
  /** Slug to give a temporary item on publish, from the title in the body; null keeps the slug */
  publishedSlug: (updates: z.output<S>) => string | null;
  /** `json_object` arguments for published_snapshot, read back by the editor to spot unpublished edits */
  snapshotColumns: string;
  /** A database row as the API returns it */
  toItem: (row: Row) => Item;
}

export function contentRoutes<K extends SlugKind, S extends z.ZodType<BaseUpdate>, Item>(
  type: ContentType<K, S, Item>,
) {
  const { kind, columns } = type;
  const table = TABLES[kind];
  const publishColumns = Object.fromEntries(Object.entries(columns).filter(([key]) => key !== "status"));
  const snapshotSql = (where: string) =>
    `UPDATE ${table} SET published_snapshot = json_object(${type.snapshotColumns}) WHERE ${where}`;

  async function readItem(db: Client, slug: string): Promise<Item | null> {
    const result = await db.execute({ sql: `SELECT * FROM ${table} WHERE slug = ?`, args: [slug] });
    return result.rows.length ? type.toItem(result.rows[0]) : null;
  }

  async function exists(db: Client, slug: string): Promise<boolean> {
    const result = await db.execute({ sql: `SELECT 1 FROM ${table} WHERE slug = ?`, args: [slug] });
    return result.rows.length > 0;
  }

  const wrap = (item: Item) => ({ [kind]: item }) as { [P in K]: Item };

  return (
    new Hono<Env>()
      .get("/:slug", async (c) => {
        const item = await readItem(c.get("db"), c.req.param("slug"));
        if (!item) return c.json({ error: "not found" }, 404);
        return c.json(wrap(item));
      })

      .put("/:slug", zValidator("json", type.updateSchema), async (c) => {
        const slug = c.req.param("slug");
        const updates: BaseUpdate = c.req.valid("json");
        const db = c.get("db");

        const { clauses: setClauses, args } = buildSetClauses(updates as Record<string, unknown>, columns);
        const renaming = updates.new_slug !== undefined && updates.new_slug !== slug;
        if (setClauses.length === 0 && !renaming) {
          return c.json({ error: "no fields to update" }, 400);
        }
        if (!(await exists(db, slug))) return c.json({ error: "not found" }, 404);

        let newSlug = slug;
        if (renaming) {
          newSlug = await freeSlug(db, kind, updates.new_slug!, slug);
          if (newSlug !== slug) {
            setClauses.push("slug = ?");
            args.push(newSlug);
          }
        }
        setClauses.push("updated_at = datetime('now')");
        args.push(slug);

        await db.batch(
          [
            { sql: `UPDATE ${table} SET ${setClauses.join(", ")} WHERE slug = ?`, args },
            ...(newSlug !== slug ? moveConversations(kind, slug, newSlug) : []),
          ],
          "write",
        );

        const item = (await readItem(db, newSlug))!;
        return c.json({ ok: true, slug: newSlug, ...wrap(item) });
      })

      // Soft delete: park the row under a free slug so the old one can be used again
      .delete("/:slug", async (c) => {
        const db = c.get("db");
        const slug = c.req.param("slug");
        const parked = deletedSlug(slug);
        await db.batch(
          [
            {
              sql: `UPDATE ${table} SET slug = ?, status = 'deleted', updated_at = datetime('now') WHERE slug = ?`,
              args: [parked, slug],
            },
            ...moveConversations(kind, slug, parked),
          ],
          "write",
        );
        return c.json({ ok: true });
      })

      // Publish: save the content sent, mark published and snapshot what was published
      .put("/:slug/publish", zValidator("json", type.updateSchema), async (c) => {
        const db = c.get("db");
        const slug = c.req.param("slug");
        const updates = c.req.valid("json");

        const { clauses: extraClauses, args } = buildSetClauses(updates as Record<string, unknown>, publishColumns);
        const setClauses = [
          "status = 'published'",
          "updated_at = datetime('now')",
          "published_at = datetime('now')",
          ...extraClauses,
        ];
        if (!(await exists(db, slug))) return c.json({ error: "not found" }, 404);

        let newSlug = slug;
        if (slug.startsWith(type.tempSlugPrefix)) {
          const base = type.publishedSlug(updates);
          if (base) newSlug = await freeSlug(db, kind, base, slug);
          if (newSlug !== slug) {
            setClauses.push("slug = ?");
            args.push(newSlug);
          }
        }

        args.push(slug);
        await db.batch(
          [
            { sql: `UPDATE ${table} SET ${setClauses.join(", ")} WHERE slug = ?`, args },
            ...(newSlug !== slug ? moveConversations(kind, slug, newSlug) : []),
            { sql: snapshotSql("slug = ?"), args: [newSlug] },
          ],
          "write",
        );
        return c.json({ ok: true, slug: newSlug });
      })

      .put("/:slug/unpublish", async (c) => {
        await c.get("db").execute({
          sql: `UPDATE ${table} SET status = 'draft', updated_at = datetime('now'), published_snapshot = NULL WHERE slug = ?`,
          args: [c.req.param("slug")],
        });
        return c.json({ ok: true });
      })

      // ─── Batch actions ────────────────────────────────────────────────────

      .post("/batch/delete", zValidator("json", slugListSchema), async (c) => {
        const { slugs } = c.req.valid("json");
        if (!slugs.length) return c.json({ ok: true, count: 0 });
        const now = Date.now();
        await c.get("db").batch(
          slugs.flatMap((slug) => {
            const parked = deletedSlug(slug, now);
            return [
              {
                sql: `UPDATE ${table} SET slug = ?, status = 'deleted', updated_at = datetime('now') WHERE slug = ?`,
                args: [parked, slug],
              },
              ...moveConversations(kind, slug, parked),
            ];
          }),
          "write",
        );
        return c.json({ ok: true, count: slugs.length });
      })

      .post("/batch/publish", zValidator("json", slugListSchema), async (c) => {
        const { slugs } = c.req.valid("json");
        if (!slugs.length) return c.json({ ok: true, count: 0 });
        const inList = `slug IN (${slugs.map(() => "?").join(", ")})`;
        await c.get("db").batch(
          [
            {
              sql: `UPDATE ${table} SET status = 'published', updated_at = datetime('now'), published_at = datetime('now') WHERE ${inList}`,
              args: slugs,
            },
            { sql: snapshotSql(inList), args: slugs },
          ],
          "write",
        );
        return c.json({ ok: true, count: slugs.length });
      })

      .post("/batch/unpublish", zValidator("json", slugListSchema), async (c) => {
        const { slugs } = c.req.valid("json");
        if (!slugs.length) return c.json({ ok: true, count: 0 });
        const inList = `slug IN (${slugs.map(() => "?").join(", ")})`;
        await c.get("db").execute({
          sql: `UPDATE ${table} SET status = 'draft', updated_at = datetime('now'), published_snapshot = NULL WHERE ${inList}`,
          args: slugs,
        });
        return c.json({ ok: true, count: slugs.length });
      })
  );
}

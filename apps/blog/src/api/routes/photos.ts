/**
 * Photos CRUD routes.
 * All routes are protected by CF Access auth middleware (applied at app level).
 */

import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import type { Env } from "../index.js";
import { buildSetClauses, toBool } from "../db/helpers.js";
import { safeJsonParse } from "../db/utils.js";
import { putThumbnail, thumbnailKeys, safeStem } from "../thumbnails.js";
import { ALLOWED_TYPES } from "./images.js";
import { schedulePurge, trashStatements } from "../r2-trash.js";

const createPhotoSchema = z.object({
  r2_key: z.string().min(1),
  url: z.string().min(1),
  title: z.string().default(""),
  caption: z.string().default(""),
  album_id: z.number().nullable().default(null),
  category: z.string().default(""),
  location: z.string().default(""),
  latitude: z.number().nullable().default(null),
  longitude: z.number().nullable().default(null),
  width: z.number().default(0),
  height: z.number().default(0),
  thumbhash: z.string().default(""),
  thumbnail_url: z.string().default(""),
  exif_json: z.string().default("{}"),
  sort_order: z.number().default(0),
  featured: z.boolean().default(false),
  status: z.enum(["draft", "published"]).default("draft"),
  tag_ids: z.array(z.number()).default([]),
});

const updatePhotoSchema = z.object({
  title: z.string().optional(),
  caption: z.string().optional(),
  album_id: z.number().nullable().optional(),
  category: z.string().optional(),
  location: z.string().optional(),
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  thumbhash: z.string().optional(),
  thumbnail_url: z.string().optional(),
  exif_json: z.string().optional(),
  sort_order: z.number().optional(),
  featured: z.boolean().optional(),
  status: z.enum(["draft", "published"]).optional(),
  tag_ids: z.array(z.number()).optional(),
});

export const photos = new Hono<Env>()
  // List published photos (public-facing, supports ?album=slug and ?category=name)
  .get("/", async (c) => {
    const status = c.req.query("status");
    const albumSlug = c.req.query("album");
    const category = c.req.query("category");
    const tagSlug = c.req.query("tag");
    const limit = c.req.query("limit") ? Math.min(Number(c.req.query("limit")), 200) : undefined;
    const offset = c.req.query("offset") ? Number(c.req.query("offset")) : 0;
    const db = c.get("db");

    let sql: string;
    let countSql: string;
    const args: (string | number)[] = [];

    if (tagSlug) {
      const from = "FROM photos p JOIN photo_tags pt ON p.id = pt.photo_id JOIN tags t ON pt.tag_id = t.id";
      const where = status ? "WHERE t.slug = ? AND p.status = ?" : "WHERE t.slug = ? AND p.status != 'deleted'";
      sql = `SELECT DISTINCT p.* ${from} ${where} ORDER BY p.sort_order ASC, p.created_at DESC`;
      countSql = `SELECT COUNT(DISTINCT p.id) as count ${from} ${where}`;
      args.push(tagSlug);
      if (status) args.push(status);
    } else if (albumSlug) {
      const from = "FROM photos p JOIN albums a ON p.album_id = a.id";
      const where = status ? "WHERE a.slug = ? AND p.status = ?" : "WHERE a.slug = ? AND p.status != 'deleted'";
      sql = `SELECT p.* ${from} ${where} ORDER BY p.sort_order ASC, p.created_at DESC`;
      countSql = `SELECT COUNT(*) as count ${from} ${where}`;
      args.push(albumSlug);
      if (status) args.push(status);
    } else if (category) {
      const where = status ? "WHERE category = ? AND status = ?" : "WHERE category = ? AND status != 'deleted'";
      sql = `SELECT * FROM photos ${where} ORDER BY sort_order ASC, created_at DESC`;
      countSql = `SELECT COUNT(*) as count FROM photos ${where}`;
      args.push(category);
      if (status) args.push(status);
    } else {
      const where = status ? "WHERE status = ?" : "WHERE status != 'deleted'";
      sql = `SELECT * FROM photos ${where} ORDER BY sort_order ASC, created_at DESC`;
      countSql = `SELECT COUNT(*) as count FROM photos ${where}`;
      if (status) args.push(status);
    }

    // Get total count
    const countResult = await db.execute({ sql: countSql, args });
    const total = countResult.rows[0].count as number;

    // Apply pagination when limit is provided
    if (limit !== undefined) {
      sql += " LIMIT ? OFFSET ?";
      args.push(limit, offset);
    }

    const result = await db.execute({ sql, args });
    const rows = result.rows.map((r) => ({
      ...r,
      id: r.id as number,
      featured: !!r.featured,
      exif_json: safeJsonParse<Record<string, unknown>>(r.exif_json as string, {}),
      tags: [] as Array<{ id: number; name: string; slug: string }>,
    }));
    // Attach tags to each photo
    if (rows.length > 0) {
      const ids = rows.map((r) => r.id);
      const tagResult = await db.execute({
        sql: `SELECT pt.photo_id, t.id, t.name, t.slug FROM photo_tags pt JOIN tags t ON pt.tag_id = t.id WHERE pt.photo_id IN (${ids.map(() => "?").join(",")})`,
        args: ids,
      });
      const tagMap = new Map<number, Array<{ id: number; name: string; slug: string }>>();
      for (const tr of tagResult.rows) {
        const pid = tr.photo_id as number;
        if (!tagMap.has(pid)) tagMap.set(pid, []);
        tagMap.get(pid)!.push({ id: tr.id as number, name: tr.name as string, slug: tr.slug as string });
      }
      for (const row of rows) {
        row.tags = tagMap.get(row.id) ?? [];
      }
    }
    const response: Record<string, unknown> = { photos: rows, total };
    if (limit !== undefined) {
      response.hasMore = offset + rows.length < total;
    }
    return c.json(response);
  })

  // Get single photo by id
  .get("/:id", async (c) => {
    const db = c.get("db");
    const result = await db.execute({
      sql: "SELECT * FROM photos WHERE id = ?",
      args: [Number(c.req.param("id"))],
    });
    if (!result.rows.length) {
      return c.json({ error: "not found" }, 404);
    }
    const photo = {
      ...result.rows[0],
      featured: !!result.rows[0].featured,
      exif_json: safeJsonParse<Record<string, unknown>>(result.rows[0].exif_json as string, {}),
      tags: [] as Array<{ id: number; name: string; slug: string }>,
    };
    // Attach tags
    const tagResult = await db.execute({
      sql: "SELECT t.id, t.name, t.slug FROM photo_tags pt JOIN tags t ON pt.tag_id = t.id WHERE pt.photo_id = ?",
      args: [Number(c.req.param("id"))],
    });
    photo.tags = tagResult.rows.map((t) => ({ id: t.id as number, name: t.name as string, slug: t.slug as string }));
    return c.json({ photo });
  })

  // Create photo
  .post("/", zValidator("json", createPhotoSchema), async (c) => {
    const data = c.req.valid("json");
    const db = c.get("db");

    await db.batch(
      [
        {
          sql: `INSERT INTO photos (r2_key, url, thumbnail_url, title, caption, album_id, category, location, latitude, longitude, width, height, thumbhash, exif_json, sort_order, featured, status, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
          args: [
            data.r2_key,
            data.url,
            data.thumbnail_url,
            data.title,
            data.caption,
            data.album_id,
            data.category,
            data.location,
            data.latitude,
            data.longitude,
            data.width,
            data.height,
            data.thumbhash,
            data.exif_json,
            data.sort_order,
            data.featured ? 1 : 0,
            data.status,
          ],
        },
        ...(data.tag_ids.length > 0
          ? [
              {
                // MATERIALIZED reads the photo's id once, before the first tag row changes last_insert_rowid().
                sql: `WITH new_photo(id) AS MATERIALIZED (SELECT last_insert_rowid())
                      INSERT OR IGNORE INTO photo_tags (photo_id, tag_id)
                      SELECT new_photo.id, value FROM new_photo, json_each(?)`,
                args: [JSON.stringify(data.tag_ids)],
              },
            ]
          : []),
      ],
      "write",
    );
    return c.json({ ok: true }, 201);
  })

  // Update photo by id
  .put("/:id", zValidator("json", updatePhotoSchema), async (c) => {
    const id = Number(c.req.param("id"));
    const updates = c.req.valid("json");
    const db = c.get("db");

    const { clauses: setClauses, args } = buildSetClauses(updates, {
      title: "title",
      caption: "caption",
      album_id: "album_id",
      category: "category",
      location: "location",
      latitude: "latitude",
      longitude: "longitude",
      width: "width",
      height: "height",
      thumbhash: "thumbhash",
      thumbnail_url: "thumbnail_url",
      exif_json: "exif_json",
      sort_order: "sort_order",
      featured: { column: "featured", transform: toBool },
      status: "status",
    });

    if (setClauses.length === 0) {
      return c.json({ error: "no fields to update" }, 400);
    }

    setClauses.push("updated_at = datetime('now')");
    args.push(id);

    await db.batch(
      [
        { sql: `UPDATE photos SET ${setClauses.join(", ")} WHERE id = ?`, args },
        // Replace tag associations if provided
        ...(updates.tag_ids !== undefined
          ? [
              { sql: "DELETE FROM photo_tags WHERE photo_id = ?", args: [id] },
              {
                sql: "INSERT OR IGNORE INTO photo_tags (photo_id, tag_id) SELECT ?, value FROM json_each(?)",
                args: [id, JSON.stringify(updates.tag_ids)],
              },
            ]
          : []),
      ],
      "write",
    );
    return c.json({ ok: true });
  })

  // Reupload photo: store the new files and point the row at them. The old files stay
  // in R2 (queued in r2_trash) until a deploy no longer uses them.
  .post("/:id/reupload", async (c) => {
    const id = Number(c.req.param("id"));
    const db = c.get("db");
    const bucket = c.env.IMAGES_BUCKET;

    const existing = await db.execute({ sql: "SELECT r2_key, thumbnail_url FROM photos WHERE id = ?", args: [id] });
    if (existing.rows.length === 0) return c.json({ error: "not found" }, 404);
    const oldKeys = [existing.rows[0].r2_key as string, ...thumbnailKeys(existing.rows[0].thumbnail_url as string)];

    const body = await c.req.parseBody();
    const file = body.file;
    const thumbnail = body.thumbnail;
    if (!(file instanceof File)) return c.json({ error: "no file provided" }, 400);
    for (const part of [file, thumbnail, body.thumbnail_small, body.thumbnail_medium, body.thumbnail_display]) {
      if (part instanceof File && !ALLOWED_TYPES.has(part.type)) {
        return c.json({ error: `unsupported type: ${part.type}` }, 400);
      }
    }
    const thumbhash = typeof body.thumbhash === "string" ? body.thumbhash : "";
    // Sent only when the new file has EXIF; otherwise the photo keeps what it had.
    const exifJson = typeof body.exif_json === "string" ? body.exif_json : null;
    if (exifJson !== null) {
      const parsed = safeJsonParse<unknown>(exifJson, null);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return c.json({ error: "exif_json must be a JSON object" }, 400);
      }
    }
    const width = Number(body.width) || 0;
    const height = Number(body.height) || 0;

    const baseUrl = c.env.IMAGES_BASE_URL || "/api/images";
    const name = (file.name || "photo").replace(/[^\w.-]/g, "_");
    const stamp = Date.now().toString(36);
    const newKey = `photos/${stamp}-${name}`;
    const newUrl = `${baseUrl}/${newKey}`;
    const written: string[] = [];
    let newThumbUrl = "";
    let rowWriteStarted = false;

    try {
      await bucket.put(newKey, await file.arrayBuffer(), {
        httpMetadata: { contentType: file.type, cacheControl: "public, max-age=31536000, immutable" },
      });
      written.push(newKey);

      if (thumbnail instanceof File) {
        const stored = await putThumbnail(
          bucket,
          baseUrl,
          `${stamp}-thumb-${safeStem(file.name || "photo")}`,
          `${stamp}-thumb-${name}`,
          thumbnail,
          body.thumbnail_small,
          body.thumbnail_medium,
          body.thumbnail_display,
        );
        newThumbUrl = stored.url;
        written.push(...thumbnailKeys(newThumbUrl));
      }

      const sets = ["r2_key = ?", "url = ?", "thumbnail_url = ?", "thumbhash = ?", "width = ?", "height = ?"];
      const args: (string | number)[] = [newKey, newUrl, newThumbUrl, thumbhash, width, height];
      if (exifJson !== null) {
        sets.push("exif_json = ?");
        args.push(exifJson);
      }
      rowWriteStarted = true;
      await db.batch(
        [
          {
            sql: `UPDATE photos SET ${sets.join(", ")}, updated_at = datetime('now') WHERE id = ?`,
            args: [...args, id],
          },
          ...trashStatements(oldKeys),
        ],
        "write",
      );
    } catch (err) {
      // Before the row write, nothing points at the new files yet. After it started, a
      // lost reply may hide a commit, so they stay (an unused file beats a missing one).
      if (!rowWriteStarted) await Promise.all(written.map((key) => bucket.delete(key).catch(() => undefined)));
      console.error("photo reupload failed", err);
      const error = rowWriteStarted
        ? "could not confirm the save; reload the gallery to see which image the photo uses"
        : "could not store the new image; the photo is unchanged";
      return c.json({ error }, 500);
    }

    schedulePurge(c);
    return c.json({
      ok: true,
      url: newUrl,
      thumbnail_url: newThumbUrl,
      r2_key: newKey,
      thumbhash,
      width,
      height,
      ...(exifJson !== null ? { exif_json: exifJson } : {}),
    });
  })

  // Soft delete photo by id
  .delete("/:id", async (c) => {
    const db = c.get("db");
    await db.execute({
      sql: "UPDATE photos SET status = 'deleted', updated_at = datetime('now') WHERE id = ?",
      args: [Number(c.req.param("id"))],
    });
    return c.json({ ok: true });
  });

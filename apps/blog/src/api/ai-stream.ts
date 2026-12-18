/**
 * Streams a Claude reply through Cloudflare AI Gateway and relays it to the
 * client as NDJSON: {type:"content",data} chunks, then {type:"done"}, or
 * {type:"error",message}. See docs/AI_STREAMING_LESSONS.md.
 */

import type { Context } from "hono";
import { streamText } from "hono/streaming";
import { z } from "zod";
import type { Env } from "./index.js";

export const AI_MODEL = "claude-sonnet-4-6";
const MAX_TOKENS = 4096;

export const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string(),
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;

export const audienceSchema = z.enum(["developers", "photographers", "lifestyle", "general"]).default("general");

export function streamClaude(
  c: Context<Env>,
  opts: { apiKey: string; system: string; messages: ChatMessage[]; fallbackError: string },
) {
  c.header("content-type", "text/event-stream");
  c.header("cache-control", "no-cache");

  return streamText(c, async (stream) => {
    const send = (event: Record<string, unknown>) => stream.writeln(JSON.stringify(event));
    try {
      const res = await fetch(`${c.env.AI_GATEWAY_URL}/anthropic/v1/messages`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": opts.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: AI_MODEL,
          max_tokens: MAX_TOKENS,
          stream: true,
          system: opts.system,
          messages: opts.messages,
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        await send({ type: "error", message: `${res.status} ${errText}` });
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) {
        await send({ type: "error", message: "No stream" });
        return;
      }
      const decoder = new TextDecoder();
      let buf = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() || "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const data = line.slice(6);
          if (data === "[DONE]") continue;
          try {
            const event = JSON.parse(data);
            if (event.type === "content_block_delta" && event.delta?.text) {
              await send({ type: "content", data: event.delta.text });
            }
          } catch {
            /* skip */
          }
        }
      }

      await send({ type: "done" });
    } catch (error) {
      try {
        await send({ type: "error", message: error instanceof Error ? error.message : opts.fallbackError });
      } catch {
        /* stream disconnected */
      }
    }
  });
}

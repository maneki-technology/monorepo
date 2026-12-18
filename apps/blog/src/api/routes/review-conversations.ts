/** Saved review chat per post/project (messages + audience). */

import { audienceSchema } from "../ai-stream.js";
import { conversationRoutes } from "./conversations.js";

export const reviewConversations = conversationRoutes("review_conversations", { audience: audienceSchema });

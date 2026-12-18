/** Saved brainstorm chat per post/project (messages + focus + audience). */

import { audienceSchema } from "../ai-stream.js";
import { brainstormFocusSchema } from "./brainstorm.js";
import { conversationRoutes } from "./conversations.js";

export const brainstormConversations = conversationRoutes("brainstorm_conversations", {
  focus: brainstormFocusSchema,
  audience: audienceSchema,
});

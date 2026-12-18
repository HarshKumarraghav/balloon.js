import path from "node:path";
import { addDependencies, exists, readText, writeText } from "../fs-utils.js";
import type { LayerContext } from "./index.js";

export const AI_CHAT_MODEL = "anthropic/claude-sonnet-5.5";

/**
 * Streaming chat starter built on the Vercel AI SDK: `POST /api/chat` route
 * handler + `/chat` page using `useChat`. Uses the AI Gateway (one key, any
 * provider); swap the model string or provider package to change it.
 */
export function aiChatLayer({ root }: LayerContext): void {
  addDependencies(root, ["ai", "@ai-sdk/react", "zod"]);

  writeText(
    path.join(root, "src/app/api/chat/route.ts"),
    `import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";

// Allow streaming responses up to 30 seconds.
export const maxDuration = 30;

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();

  const result = streamText({
    // Any AI Gateway model id works here, e.g. "openai/gpt-5" or "google/gemini-3-pro".
    model: process.env.AI_MODEL ?? ${JSON.stringify(AI_CHAT_MODEL)},
    system: "You are a helpful assistant.",
    messages: await convertToModelMessages(messages),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
`,
  );

  writeText(
    path.join(root, "src/app/chat/page.tsx"),
    `"use client";

import { useChat } from "@ai-sdk/react";
import { useState } from "react";

export default function ChatPage() {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status } = useChat();

  return (
    <main style={{ maxWidth: 640, margin: "0 auto", padding: "48px 16px 120px", fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ fontSize: 24, marginBottom: 24 }}>Chat</h1>
      {messages.map((message) => (
        <div key={message.id} style={{ whiteSpace: "pre-wrap", marginBottom: 16 }}>
          <strong>{message.role === "user" ? "You" : "AI"}: </strong>
          {message.parts.map((part, i) =>
            part.type === "text" ? <span key={\`\${message.id}-\${i}\`}>{part.text}</span> : null,
          )}
        </div>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!input.trim()) return;
          sendMessage({ text: input });
          setInput("");
        }}
        style={{ position: "fixed", bottom: 24, left: 0, right: 0, display: "flex", justifyContent: "center" }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.currentTarget.value)}
          placeholder={status === "streaming" ? "Thinking…" : "Say something…"}
          style={{ width: "min(640px, calc(100% - 32px))", padding: 12, borderRadius: 8, border: "1px solid #ccc", fontSize: 16 }}
        />
      </form>
    </main>
  );
}
`,
  );

  writeText(
    path.join(root, ".env.example"),
    `# Vercel AI Gateway key: https://vercel.com/ai-gateway (copy this file to .env.local)
AI_GATEWAY_API_KEY=
# Optional: override the model used by src/app/api/chat/route.ts
# AI_MODEL=${AI_CHAT_MODEL}
`,
  );

  // create-next-app's .gitignore ignores `.env*`; keep the example committed.
  const gitignore = path.join(root, ".gitignore");
  if (exists(gitignore)) {
    const source = readText(gitignore);
    if (/^\.env\*$/m.test(source) && !source.includes("!.env.example")) {
      writeText(gitignore, source.replace(/^\.env\*$/m, ".env*\n!.env.example"));
    }
  }
}

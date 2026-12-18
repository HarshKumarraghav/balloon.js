import type { ResolvedOptions } from "../options.js";
import { getFramework, type FrameworkDef } from "../registry.js";
import { agentsLayer } from "./agents.js";
import { aiChatLayer } from "./ai-chat.js";
import { tailwindLayer } from "./tailwind.js";
import { antdLayer, chakraLayer, muiLayer } from "./ui-libraries.js";

export type LayerId = "tailwind" | "mui" | "chakra" | "antd" | "ai-chat" | "agents";

export interface LayerContext {
  root: string;
  options: ResolvedOptions;
  framework: FrameworkDef;
  isTs: boolean;
  /** Component file extension: tsx/jsx for Vite, tsx/js for Next.js. */
  componentExt: string;
}

export type Layer = (ctx: LayerContext) => void;

export const LAYERS: Record<LayerId, Layer> = {
  tailwind: tailwindLayer,
  mui: muiLayer,
  chakra: chakraLayer,
  antd: antdLayer,
  "ai-chat": aiChatLayer,
  agents: agentsLayer,
};

export function layerContext(options: ResolvedOptions): LayerContext {
  const framework = getFramework(options.framework) as FrameworkDef;
  const isTs = options.lang === "ts";
  const componentExt = isTs ? "tsx" : framework.family === "next" ? "js" : "jsx";
  return { root: options.root, options, framework, isTs, componentExt };
}

export function applyLayer(id: LayerId, options: ResolvedOptions): void {
  LAYERS[id](layerContext(options));
}

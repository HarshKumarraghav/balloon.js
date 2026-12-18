import path from "node:path";
import { addDependencies, readJson, removeFile, writeText } from "../fs-utils.js";
import type { VersionedPackage } from "../versions.js";
import type { LayerContext } from "./index.js";

/**
 * Material UI, Chakra UI and Ant Design for React (Vite) and Next.js.
 * Each library is described once (deps, provider, demo) and rendered into the
 * project shape of the framework.
 */
interface UiLibrary {
  title: string;
  deps: VersionedPackage[];
  nextDeps?: VersionedPackage[];
  /** Imports + JSX of the demo body; `file` is the path shown to the user. */
  demo: (file: string) => { imports: string; body: string };
  /** Client-side provider (theme etc.). Omit when none is needed. */
  provider?: { imports: string; open: string; close: string; preamble?: string };
  /** Next.js only: server-side wrapper used in layout (SSR style registry). */
  nextLayoutWrapper?: (ctx: LayerContext) => { imports: string; open: string; close: string };
  suppressHydrationWarning?: boolean;
}

const MUI: UiLibrary = {
  title: "Material UI",
  deps: ["@mui/material", "@emotion/react", "@emotion/styled"],
  nextDeps: ["@mui/material-nextjs", "@emotion/cache"],
  demo: (file) => ({
    imports: `import { Button, Container, Stack, Typography } from "@mui/material";`,
    body: `<Container maxWidth="sm">
      <Stack spacing={3} sx={{ minHeight: "100vh", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
        <Typography variant="h3" component="h1">
          TITLE
        </Typography>
        <Typography color="text.secondary">
          Edit <code>${file}</code> and save to reload.
        </Typography>
        <Button variant="contained" onClick={() => setCount((c) => c + 1)}>
          Count is {count}
        </Button>
      </Stack>
    </Container>`,
  }),
  provider: {
    imports: `import { CssBaseline, ThemeProvider, createTheme } from "@mui/material";`,
    preamble: `const theme = createTheme({ cssVariables: true, colorSchemes: { light: true, dark: true } });\n`,
    open: `<ThemeProvider theme={theme}>\n      <CssBaseline />\n      `,
    close: `\n    </ThemeProvider>`,
  },
  nextLayoutWrapper: (ctx) => ({
    imports: `import { AppRouterCacheProvider } from "@mui/material-nextjs/${muiRouterEntry(ctx)}";`,
    open: "<AppRouterCacheProvider>",
    close: "</AppRouterCacheProvider>",
  }),
};

const CHAKRA: UiLibrary = {
  title: "Chakra UI",
  deps: ["@chakra-ui/react", "@emotion/react"],
  demo: (file) => ({
    imports: `import { Button, Code, Heading, Text, VStack } from "@chakra-ui/react";`,
    body: `<VStack minH="100vh" justify="center" gap="6" px="6" textAlign="center">
      <Heading as="h1" size="4xl">
        TITLE
      </Heading>
      <Text color="fg.muted">
        Edit <Code>${file}</Code> and save to reload.
      </Text>
      <Button onClick={() => setCount((c) => c + 1)}>Count is {count}</Button>
    </VStack>`,
  }),
  provider: {
    imports: `import { ChakraProvider, defaultSystem } from "@chakra-ui/react";`,
    open: `<ChakraProvider value={defaultSystem}>\n      `,
    close: `\n    </ChakraProvider>`,
  },
  suppressHydrationWarning: true,
};

const ANTD: UiLibrary = {
  title: "Ant Design",
  deps: ["antd"],
  nextDeps: ["@ant-design/nextjs-registry"],
  demo: (file) => ({
    imports: `import { Button, Typography } from "antd";`,
    body: `<main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
        padding: 24,
        textAlign: "center",
      }}
    >
      <Typography.Title>TITLE</Typography.Title>
      <Typography.Text type="secondary">
        Edit <Typography.Text code>${file}</Typography.Text> and save to reload.
      </Typography.Text>
      <Button type="primary" onClick={() => setCount((c) => c + 1)}>
        Count is {count}
      </Button>
    </main>`,
  }),
  // AntdRegistry calls Math.random() while rendering, which Next.js (with
  // cacheComponents, the create-next-app default) only allows inside <Suspense>.
  nextLayoutWrapper: () => ({
    imports: `import { Suspense } from "react";\nimport { AntdRegistry } from "@ant-design/nextjs-registry";`,
    open: "<Suspense><AntdRegistry>",
    close: "</AntdRegistry></Suspense>",
  }),
};

export const muiLayer = (ctx: LayerContext) => applyUiLibrary(ctx, MUI);
export const chakraLayer = (ctx: LayerContext) => applyUiLibrary(ctx, CHAKRA);
export const antdLayer = (ctx: LayerContext) => applyUiLibrary(ctx, ANTD);

const KNOWN_MUI_NEXT_MAJORS = [13, 14, 15, 16];

/** `@mui/material-nextjs` ships one entry per Next.js major (e.g. `v16-appRouter`). */
function muiRouterEntry({ root }: LayerContext): string {
  const pkg = readJson<{ dependencies?: Record<string, string> }>(path.join(root, "package.json"));
  const major = Number.parseInt((pkg.dependencies?.next ?? "").replace(/^[^\d]*/, ""), 10);
  const latest = KNOWN_MUI_NEXT_MAJORS.at(-1) as number;
  const chosen = KNOWN_MUI_NEXT_MAJORS.includes(major) ? major : latest;
  return `v${chosen}-appRouter`;
}

function applyUiLibrary(ctx: LayerContext, lib: UiLibrary): void {
  const isNext = ctx.framework.family === "next";
  addDependencies(ctx.root, [...lib.deps, ...(isNext ? (lib.nextDeps ?? []) : [])]);
  if (isNext) applyToNext(ctx, lib);
  else applyToVite(ctx, lib);
}

function demoComponent(ctx: LayerContext, lib: UiLibrary, file: string, client: boolean): string {
  const { imports, body } = lib.demo(file);
  const title = `${ctx.framework.label} + ${lib.title}`;
  return `${client ? `"use client";\n\n` : ""}import { useState } from "react";
${imports}

export default function Demo() {
  const [count, setCount] = useState(0);

  return (
    ${body.replace("TITLE", title)}
  );
}
`;
}

function applyToVite(ctx: LayerContext, lib: UiLibrary): void {
  const { root, componentExt: ext } = ctx;
  writeText(path.join(root, `src/Demo.${ext}`), demoComponent(ctx, lib, `src/Demo.${ext}`, false));
  const p = lib.provider;
  writeText(
    path.join(root, `src/App.${ext}`),
    `${p ? `${p.imports}\n` : ""}import Demo from "./Demo";

${p?.preamble ?? ""}${p?.preamble ? "\n" : ""}export default function App() {
  return ${p ? `(\n    ${p.open}<Demo />${p.close}\n  )` : "<Demo />"};
}
`,
  );
  removeFile(path.join(root, "src/App.css"));
  writeText(path.join(root, "src/index.css"), `body {\n  margin: 0;\n}\n`);
}

function applyToNext(ctx: LayerContext, lib: UiLibrary): void {
  const { root, componentExt: ext, isTs, options } = ctx;
  const app = path.join(root, "src/app");

  writeText(
    path.join(root, `src/components/demo.${ext}`),
    demoComponent(ctx, lib, `src/components/demo.${ext}`, true),
  );
  writeText(
    path.join(app, `page.${ext}`),
    `import Demo from "@/components/demo";\n\nexport default function Home() {\n  return <Demo />;\n}\n`,
  );
  removeFile(path.join(app, "page.module.css"));
  writeText(path.join(app, "globals.css"), `body {\n  margin: 0;\n}\n`);

  const p = lib.provider;
  if (p) {
    const childrenType = isTs ? ": { children: ReactNode }" : "";
    writeText(
      path.join(root, `src/components/providers.${ext}`),
      `"use client";

${isTs ? `import type { ReactNode } from "react";\n` : ""}${p.imports}

${p.preamble ?? ""}${p.preamble ? "\n" : ""}export default function Providers({ children }${childrenType}) {
  return (
    ${p.open}{children}${p.close}
  );
}
`,
    );
  }

  const wrapper = lib.nextLayoutWrapper?.(ctx);
  let inner = "{children}";
  if (p) inner = `<Providers>${inner}</Providers>`;
  if (wrapper) inner = `${wrapper.open}${inner}${wrapper.close}`;

  const imports = [
    isTs ? `import type { Metadata } from "next";` : "",
    isTs ? `import type { ReactNode } from "react";` : "",
    wrapper?.imports ?? "",
    p ? `import Providers from "@/components/providers";` : "",
    `import "./globals.css";`,
  ].filter(Boolean);

  writeText(
    path.join(app, `layout.${ext}`),
    `${imports.join("\n")}

export const metadata${isTs ? ": Metadata" : ""} = {
  title: ${JSON.stringify(options.projectName)},
  description: "Generated by create-balloon",
};

export default function RootLayout({ children }${isTs ? ": { children: ReactNode }" : ""}) {
  return (
    <html lang="en"${lib.suppressHydrationWarning ? " suppressHydrationWarning" : ""}>
      <body>${inner}</body>
    </html>
  );
}
`,
  );
}

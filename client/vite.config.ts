import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const monacoPkgPath = path.resolve(__dirname, "node_modules/monaco-editor/package.json");
const monacoVersion: string = JSON.parse(fs.readFileSync(monacoPkgPath, "utf-8")).version;
const monacoVsDir = path.resolve(__dirname, "node_modules/monaco-editor/min/vs");
const monacoVsPublicPath = `/monaco/${monacoVersion}/vs`;

const MIME_TYPES: Record<string, string> = {
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
};

function monacoLocalPlugin(): Plugin {
  let outDir = path.resolve(__dirname, "dist");
  const prefix = `${monacoVsPublicPath}/`;

  return {
    name: "monaco-local-assets",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url?.split("?")[0];
        if (!rawUrl || !rawUrl.startsWith(prefix)) {
          next();
          return;
        }
        const relPath = decodeURIComponent(rawUrl.slice(prefix.length));
        const filePath = path.resolve(monacoVsDir, relPath);
        if (!filePath.startsWith(monacoVsDir + path.sep) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
          next();
          return;
        }
        const ext = path.extname(filePath).toLowerCase();
        if (MIME_TYPES[ext]) {
          res.setHeader("Content-Type", MIME_TYPES[ext]);
        }
        res.setHeader("Cache-Control", "public, max-age=86400");
        fs.createReadStream(filePath).pipe(res);
      });
    },
    closeBundle() {
      const targetDir = path.resolve(outDir, "monaco", monacoVersion, "vs");
      fs.mkdirSync(path.dirname(targetDir), { recursive: true });
      fs.cpSync(monacoVsDir, targetDir, { recursive: true });
    },
  };
}

export default defineConfig({
  plugins: [react(), monacoLocalPlugin()],
  define: {
    __MONACO_VS_PATH__: JSON.stringify(monacoVsPublicPath),
  },
  optimizeDeps: {
    include: ["@marsidev/react-turnstile"],
  },
  server: {
    host: true,
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },
      "/ws": {
        target: "ws://localhost:3000",
        ws: true,
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/@monaco-editor")) return "monaco-editor";
          if (id.includes("node_modules/monaco-editor")) return "monaco-editor";
          if (id.includes("node_modules/echarts") || id.includes("node_modules/echarts-for-react") || id.includes("node_modules/echarts-wordcloud"))
            return "echarts";
          if (id.includes("node_modules/@arco-design")) return "arco-design";
          if (id.includes("node_modules/katex") || id.includes("node_modules/rehype-katex") || id.includes("node_modules/remark-math") || id.includes("node_modules/micromark-extension-math"))
            return "katex";
          if (id.includes("node_modules/react") || id.includes("node_modules/react-dom") || id.includes("node_modules/react-router"))
            return "react-vendor";
        },
      },
    },
  },
});

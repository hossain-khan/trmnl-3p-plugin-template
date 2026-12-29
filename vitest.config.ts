import { defineConfig } from "vitest/config";
import fs from "node:fs";

export default defineConfig({
  esbuild: {
    jsx: "automatic",
    jsxImportSource: "hono/jsx",
  },
  plugins: [
    {
      name: "liquid-raw-loader",
      transform(_code, id) {
        if (id.endsWith(".liquid")) {
          const content = fs.readFileSync(id, "utf-8");
          return {
            code: `export default ${JSON.stringify(content)};`,
            map: null,
          };
        }
      },
    },
  ],
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});

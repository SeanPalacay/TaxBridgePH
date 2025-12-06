import { defineConfig } from "orval";

export default defineConfig({
  api: {
    // Use local file for now, switch to live API when server is running:
    // input: "http://localhost:3001/api-json",
    input: "./openapi.json",
    output: {
      target: "./src/api/generated",
      client: "react-query",
      mode: "tags-split",
      override: {
        mutator: {
          path: "./src/lib/axios.ts",
          name: "customInstance",
        },
        query: {
          useQuery: true,
          useInfinite: false,
          useInfiniteQueryParam: "page",
        },
        types: {
          include: ["@repo/shared"],
        },
        schemas: {
          export: true,
        },
      },
    },
    hooks: {
      afterAllFilesWrite: "prettier --write",
    },
  },
});


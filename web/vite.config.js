import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  appType: "mpa",
  build: {
    rollupOptions: {
      input: [
        fileURLToPath(new URL("./index.html", import.meta.url)),
        fileURLToPath(new URL("./guides/typed-python-to-windows-wheel/index.html", import.meta.url)),
      ],
    },
  },
});

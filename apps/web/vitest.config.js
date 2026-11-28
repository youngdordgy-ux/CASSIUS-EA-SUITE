import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["lib/EA/**/*Test.js", "lib/EA/test.js"],
    environment: "node",
    clearMocks: true,
    restoreMocks: true,
  },
});

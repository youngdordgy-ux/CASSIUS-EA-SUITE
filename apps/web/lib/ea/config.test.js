import { describe, expect, it } from "vitest";

import { EA_CONFIG, validateEAConfig } from "./config";

describe("EA configuration", () => {
  it("exports a simulation-only configuration", () => {
    expect(EA_CONFIG.environment).toBe("simulation");
    expect(EA_CONFIG.modules.liveExecution).toBe(false);
    expect(EA_CONFIG.simulation.initialBalance).toBeGreaterThan(0);
  });

  it("accepts the default configuration", () => {
    expect(validateEAConfig()).toEqual({ valid: true, errors: [] });
  });

  it("rejects live execution", () => {
    const result = validateEAConfig({
      ...EA_CONFIG,
      modules: { ...EA_CONFIG.modules, liveExecution: true },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain("Live execution must remain disabled.");
  });

  it("rejects a non-positive simulation balance", () => {
    const result = validateEAConfig({
      ...EA_CONFIG,
      simulation: { ...EA_CONFIG.simulation, initialBalance: 0 },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain("Simulation balance must be positive.");
  });
});

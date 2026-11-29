import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse as parseYaml } from "yaml";

interface WorkflowTriggerConfig {
  branches?: string[];
}

interface WorkflowStep {
  name?: string;
  id?: string;
  if?: string;
  uses?: string;
  run?: string;
  "continue-on-error"?: boolean | string;
  with?: Record<string, string | number | boolean>;
}

interface WorkflowJob {
  "runs-on"?: string;
  "timeout-minutes"?: number;
  permissions?: Record<string, string>;
  steps?: WorkflowStep[];
}

interface DeployWorkflow {
  name?: string;
  on?: {
    push?: WorkflowTriggerConfig;
    pull_request?: WorkflowTriggerConfig;
  };
  permissions?: Record<string, string>;
  concurrency?: {
    group?: string;
    "cancel-in-progress"?: boolean | string;
  };
  jobs?: Record<string, WorkflowJob>;
}

const WORKFLOW_PATH = path.resolve(
  process.cwd(),
  ".github/workflows/deploy.yml",
);
const PACKAGE_JSON_PATH = path.resolve(process.cwd(), "package.json");

function ghaExpr(expression: string): string {
  return `\${{ ${expression} }}`;
}

function loadDeployWorkflow(): DeployWorkflow {
  expect(
    existsSync(WORKFLOW_PATH),
    `Expected GitHub Actions workflow at ${WORKFLOW_PATH}`,
  ).toBe(true);

  const raw = readFileSync(WORKFLOW_PATH, "utf-8");
  const parsed = parseYaml(raw) as DeployWorkflow;
  expect(parsed).toBeTypeOf("object");
  return parsed;
}

function getPrimaryJobSteps(workflow: DeployWorkflow): WorkflowStep[] {
  const jobs = Object.values(workflow.jobs ?? {});
  expect(jobs.length).toBeGreaterThanOrEqual(1);
  return jobs[0]?.steps ?? [];
}

describe("GitHub Actions CI/CD workflow (.github/workflows/deploy.yml)", () => {
  it("triggers on main pushes and pull requests targeting main with minimal permissions and safe concurrency", () => {
    const workflow = loadDeployWorkflow();

    expect(workflow.on?.push?.branches).toEqual(["main"]);
    expect(workflow.on?.pull_request?.branches).toEqual(["main"]);

    expect(workflow.permissions).toEqual({
      contents: "read",
      deployments: "write",
    });

    expect(workflow.concurrency?.group).toBe(
      `${ghaExpr("github.workflow")}-${ghaExpr("github.ref")}`,
    );
    expect(workflow.concurrency?.["cancel-in-progress"]).toBe(
      ghaExpr("github.event_name == 'pull_request'"),
    );
  });

  it("configures Node 24 + pnpm cache and executes all quality gates in strict order", () => {
    const workflow = loadDeployWorkflow();
    const steps = getPrimaryJobSteps(workflow);

    const checkoutIdx = steps.findIndex((step) =>
      step.uses?.startsWith("actions/checkout@v4"),
    );
    const pnpmSetupIdx = steps.findIndex(
      (step) => step.uses === "pnpm/action-setup@v4",
    );
    const nodeSetupIdx = steps.findIndex(
      (step) => step.uses === "actions/setup-node@v4",
    );

    expect(checkoutIdx).toBeGreaterThanOrEqual(0);
    expect(pnpmSetupIdx).toBeGreaterThan(checkoutIdx);
    expect(nodeSetupIdx).toBeGreaterThan(pnpmSetupIdx);

    const nodeSetup = steps[nodeSetupIdx];
    expect(String(nodeSetup?.with?.["node-version"])).toBe("24");
    expect(nodeSetup?.with?.cache).toBe("pnpm");

    const pkg = JSON.parse(readFileSync(PACKAGE_JSON_PATH, "utf-8")) as {
      packageManager?: string;
      scripts?: Record<string, string>;
    };
    expect(pkg.packageManager).toMatch(/^pnpm@/);

    const expectedGateCommands = [
      "pnpm install --frozen-lockfile",
      "pnpm lint",
      "pnpm check",
      "pnpm build",
      "pnpm test",
      "pnpm exec playwright install --with-deps chromium",
      "pnpm test:e2e",
    ];

    const gateIndices = expectedGateCommands.map((cmd) => {
      const idx = steps.findIndex((step) => step.run?.trim() === cmd);
      expect(idx, `Expected workflow step running "${cmd}"`).toBeGreaterThan(
        nodeSetupIdx,
      );
      return idx;
    });

    for (let i = 1; i < gateIndices.length; i += 1) {
      const prev = gateIndices[i - 1] ?? -1;
      const curr = gateIndices[i] ?? -1;
      expect(
        curr,
        `Expected "${expectedGateCommands[i]}" to run after "${expectedGateCommands[i - 1]}"`,
      ).toBeGreaterThan(prev);
    }

    // Verify every pnpm script referenced by CI actually exists in package.json
    for (const scriptName of ["lint", "check", "build", "test", "test:e2e"]) {
      expect(
        pkg.scripts?.[scriptName],
        `Expected package.json script "${scriptName}" to exist`,
      ).toBeTruthy();
    }
  });

  it("deploys dist/ to Cloudflare Pages after all gates using Secrets/Variables, fork PR guard, and explicit --branch", () => {
    const workflow = loadDeployWorkflow();
    const steps = getPrimaryJobSteps(workflow);

    const e2eIdx = steps.findIndex(
      (step) => step.run?.trim() === "pnpm test:e2e",
    );
    const deploySteps = steps.filter((step) =>
      step.uses?.startsWith("cloudflare/wrangler-action"),
    );
    expect(deploySteps).toHaveLength(1);

    const deployIdx = steps.findIndex(
      (step) => step.uses === "cloudflare/wrangler-action@v3",
    );

    expect(e2eIdx).toBeGreaterThanOrEqual(0);
    expect(deployIdx).toBeGreaterThan(e2eIdx);

    // Every step before deploy must fail-fast without continue-on-error
    for (const gateStep of steps.slice(0, deployIdx)) {
      expect(gateStep["continue-on-error"]).not.toBe(true);
    }

    const deployStep = steps[deployIdx];
    expect(deployStep?.if).toBe(
      "github.event_name == 'push' || (github.event_name == 'pull_request' && github.event.pull_request.head.repo.full_name == github.repository)",
    );

    // Credentials and project name injected strictly via GitHub Secrets / Variables
    expect(deployStep?.with?.apiToken).toBe(
      ghaExpr("secrets.CLOUDFLARE_API_TOKEN"),
    );
    expect(deployStep?.with?.accountId).toBe(
      ghaExpr("secrets.CLOUDFLARE_ACCOUNT_ID"),
    );

    const command = String(deployStep?.with?.command ?? "");
    expect(command).toContain("pages deploy dist");
    expect(command).toContain(
      `--project-name=${ghaExpr("vars.CLOUDFLARE_PAGES_PROJECT")}`,
    );
    expect(command).toContain(
      `--branch=${ghaExpr("github.event_name == 'pull_request' && github.head_ref || 'main'")}`,
    );
  });
});

import { createGenerationDependencies } from "../lib/jobs/dependencies";
import { runWorkerOnce } from "../lib/jobs/worker";
import { processAssetCleanupJobs } from "../lib/jobs/cleanup";
import { logger } from "../lib/observability/logger";

const required = ["DATABASE_URL", "OPENROUTER_API_KEY"] as const;
for (const name of required) {
  if (!process.env[name]) throw new Error(`${name} is required`);
}
if (!process.env.S3_BUCKET && !["memory", "local"].includes(process.env.ASSET_STORE ?? "")) {
  throw new Error("S3_BUCKET is required unless ASSET_STORE=memory or local is explicitly set");
}

const deps = createGenerationDependencies();
let stopping = false;
const stop = () => {
  stopping = true;
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

async function main() {
  logger.info("worker_started", { pid: process.pid });
  while (!stopping) {
    try {
      await processAssetCleanupJobs();
      const jobId = await runWorkerOnce(deps);
      if (!jobId) await new Promise((resolve) => setTimeout(resolve, 2000));
    } catch (error) {
      logger.error("worker_tick_failed", { error: error instanceof Error ? error.name : "unknown" });
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
  logger.info("worker_stopped", { pid: process.pid });
}

main().catch((error) => {
  logger.error("worker_fatal", { error: error instanceof Error ? error.message : "unknown" });
  process.exitCode = 1;
});

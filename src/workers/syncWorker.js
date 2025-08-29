// syncWorker.js
import { Worker } from "bullmq";
import IORedis from "ioredis";
import { supabase } from "../supabaseClient.js";
import { ingestQueue } from "../queue.js";
import { fetchDriveFiles, fetchSlackFiles } from "../integrations/index.js"; // import actual fetchers

const connection = new IORedis(process.env.UPSTASH_REDIS_URL);

async function processSource(source) {
  let files = [];
  if (source.type === "drive") files = await fetchDriveFiles(source);
  if (source.type === "slack") files = await fetchSlackFiles(source);

  for (const file of files) {
    // Enqueue ingestion
    await ingestQueue.add("process-source", {
      sourceId: source.id,
      kbId: source.kb_id,
      type: source.type,
      url: file.url,
      name: file.name,
    });
  }

  // Update last_synced_at
  await supabase
    .from("sources")
    .update({ last_synced_at: new Date().toISOString() })
    .eq("id", source.id);
}

const worker = new Worker(
  "sync-processing",
  async job => {
    const { kbId } = job.data;

    const { data: sources, error } = await supabase
      .from("sources")
      .select("*")
      .eq("kb_id", kbId)
      .in("type", ["drive", "slack"]);

    if (error) throw error;
    if (!sources?.length) return;

    for (const source of sources) {
      await processSource(source);
    }

    console.log(`Sync job for KB ${kbId} completed`);
  },
  { connection }
);

worker.on("completed", job => console.log(`Sync job ${job.id} finished`));
worker.on("failed", (job, err) => console.error(`Sync job ${job?.id} failed: ${err.message}`));

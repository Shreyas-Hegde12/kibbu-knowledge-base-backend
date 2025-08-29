// worker.js
import { Worker } from "bullmq";
import IORedis from "ioredis";
import { supabase } from "../supabaseClient.js";
import { getEmbeddings } from "./llm.js";
import {
  PDFLoader,
  DocxLoader,
  CheerioWebBaseLoader,
  YoutubeLoader,
} from "langchain/document_loaders";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";
import { fetchDriveFiles, fetchSlackFiles } from "../integrations/index.js";

const connection = new IORedis(process.env.UPSTASH_REDIS_URL);
const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 200;
const EMBED_BATCH_SIZE = 50;

async function loadDocuments(type, url) {
  if (type === "file" && url.endsWith(".pdf")) return new PDFLoader(url).load();
  if (type === "file" && url.endsWith(".docx")) return new DocxLoader(url).load();
  if (type === "website") return new CheerioWebBaseLoader(url).load();
  if (type === "youtube") return YoutubeLoader.createFromUrl(url, { addVideoInfo: true }).load();
  throw new Error(`Unsupported source type: ${type}`);
}

async function chunkDocuments(docs) {
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: CHUNK_SIZE,
    chunkOverlap: CHUNK_OVERLAP,
  });
  return splitter.splitDocuments(docs);
}

async function insertChunks(chunks, embeddings, kbId, sourceId) {
  for (let i = 0; i < chunks.length; i += EMBED_BATCH_SIZE) {
    const batchChunks = chunks.slice(i, i + EMBED_BATCH_SIZE);
    const batchEmbeddings = embeddings.slice(i, i + EMBED_BATCH_SIZE);

    const batchData = batchChunks.map((chunk, idx) => ({
      kb_id: kbId,
      source_id: sourceId,
      chunk_text: chunk.pageContent,
      vector: batchEmbeddings[idx],
      created_at: new Date(),
    }));

    await supabase.from("file_chunks").insert(batchData);
    console.log(`✅ Inserted batch ${i / EMBED_BATCH_SIZE + 1}`);
  }
}

async function processJob({ sourceId, kbId, type, url }) {
  console.log(`Processing source ${sourceId} (${type})...`);

  try {
    let files = [{ url, name: url }];

    if (type === "drive") files = await fetchDriveFiles({ sourceId, kbId, url });
    if (type === "slack") files = await fetchSlackFiles({ sourceId, kbId, url });

    for (const file of files) {
      let rawDocs;
      if (type === "drive" || type === "slack") {
        rawDocs = await loadDocuments("file", file.url);
      } else {
        rawDocs = await loadDocuments(type, file.url);
      }

      const chunks = await chunkDocuments(rawDocs);

      for (let i = 0; i < chunks.length; i += EMBED_BATCH_SIZE) {
        const batchChunks = chunks.slice(i, i + EMBED_BATCH_SIZE);
        const texts = batchChunks.map(c => c.pageContent);
        const embeddings = await getEmbeddings(texts);

        await insertChunks(batchChunks, embeddings, kbId, sourceId);
      }
    }

    await supabase
      .from("sources")
      .update({ processing_status: "processed" })
      .eq("id", sourceId);

    console.log(`Source ${sourceId} processed ✅`);
  } catch (err) {
    console.error(`❌ Failed processing source ${sourceId}:`, err.message);
    await supabase
      .from("sources")
      .update({ processing_status: "failed" })
      .eq("id", sourceId);
  }
}

new Worker(
  "ingest-processing",
  async job => processJob(job.data),
  { connection }
).on("completed", job => console.log(`Job ${job.id} completed`))
 .on("failed", (job, err) => console.error(`Job ${job?.id} failed: ${err.message}`));

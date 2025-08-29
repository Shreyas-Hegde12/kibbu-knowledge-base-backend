// queue.js
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import dotenv from "dotenv";

dotenv.config();

const connection = new IORedis(process.env.UPSTASH_REDIS_URL);

// Queue for normal file/source uploads
export const ingestQueue = new Queue('ingest-processing', { connection });

// Queue for live source syncs (Drive, Slack)
export const syncQueue = new Queue('sync-processing', { connection });
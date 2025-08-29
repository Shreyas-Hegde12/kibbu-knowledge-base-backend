import { Router } from 'express';

import * as kbController from '../controllers/kbController.js';
import * as chatController from '../controllers/chatController.js';
import * as sourceController from '../controllers/sourceController.js';
import * as graphController from '../controllers/graphController.js';
import * as syncController from '../controllers/syncController.js';

const router = Router();

// --- KB management ---
router.post('/', kbController.createKB);
router.get('/', kbController.getKBs);
router.get('/:kbId', kbController.getKB);
router.delete('/:kbId', kbController.deleteKB);

// --- Chat ---
router.post('/:kbId/chat', chatController.sendMessage);         // send query, get LLM reply
router.get('/:kbId/chat', chatController.listChats);            // list all chat sessions in KB
router.get('/:kbId/chat/:chatId', chatController.getChat);      // get one chat session by id

// --- Sources ---
router.post('/:kbId/source', sourceController.addSource);       // return signed URL if needed
router.post('/:kbId/source/done', sourceController.confirmUpload);
router.get('/:kbId/source', sourceController.getSources);

// // --- Graph ---
// router.get('/:kbId/graph', graphController.getGraph);
// router.post('/:kbId/graph', graphController.setGraph);

// --- Sync ---
router.post('/:kbId/sync', syncController.syncKB);

export default router;

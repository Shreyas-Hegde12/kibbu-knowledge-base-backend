// // controllers/chatController.js
// import { supabase } from '../supabaseClient.js';
// import { buildPrompt } from '../lib/prompt.js';
// import { callLLMStream } from '../lib/llm.js'; // streaming LLM call
// import { namespace } from '../pineconeNamespace.js'; // Pinecone namespace

// const TOP_K = 3;

// // --- Helper to fetch top chunks from Pinecone ---
// const fetchContextChunks = async (kbId, query) => {
//   try {
//     const response = await namespace.searchRecords({
//       query: {
//         topK: TOP_K,
//         inputs: { text: query },
//         filter: { kb_id: kbId } // filter by KB
//       },
//       fields: ['chunk_text']
//     });

//     return response.matches.map(match => match.record.chunk_text);
//   } catch (err) {
//     console.error('Pinecone search error:', err);
//     return [];
//   }
// };

// // --- Start a new chat session + first message ---
// export const startChat = async (req, res) => {
//   try {
//     const { kbId } = req.params;
//     const { query, sessionName } = req.body;
//     if (!query) return res.status(400).json({ error: 'query is required' });

//     // Create new session
//     const name = sessionName || `Chat ${new Date().toISOString()}`;
//     const { data: session, error: sessionError } = await supabase
//       .from('chat_sessions')
//       .insert([{ kb_id: kbId, name }])
//       .select()
//       .single();
//     if (sessionError) throw sessionError;

//     // Fetch context from Pinecone
//     const contextChunks = await fetchContextChunks(kbId, query);
//     const contextText = contextChunks.join('\n');

//     const prompt = buildPrompt(query, contextText);

//     // Call LLM
//     const response = await callLLM(prompt);

//     // Insert first message
//     const { data: chatMessage, error: chatError } = await supabase
//       .from('chats')
//       .insert([{ session_id: session.id, query, response }])
//       .select()
//       .single();
//     if (chatError) throw chatError;

//     return res.status(201).json({ sessionId: session.id, chat: chatMessage });
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// };

// // --- Send message to existing session ---
// export const sendMessage = async (req, res) => {
//   try {
//     const { sessionId } = req.params;
//     const { query } = req.body;
//     if (!query) return res.status(400).json({ error: 'query is required' });

//     // Fetch session info to get KB ID
//     const { data: session, error: sessionError } = await supabase
//       .from('chat_sessions')
//       .select('*')
//       .eq('id', sessionId)
//       .single();
//     if (sessionError) throw sessionError;

//     // Fetch context from Pinecone
//     const contextChunks = await fetchContextChunks(session.kb_id, query);
//     const contextText = contextChunks.join('\n');

//     const prompt = buildPrompt(query, contextText);

//     // Set up SSE headers
//     res.setHeader('Content-Type', 'text/event-stream');
//     res.setHeader('Cache-Control', 'no-cache');
//     res.setHeader('Connection', 'keep-alive');
//     res.flushHeaders();

//     let finalResponse = '';

//     // Call LLM streaming function (assume it accepts a callback)
//     await callLLMStream(prompt, (chunk) => {
//       finalResponse += chunk;
//       res.write(`data: ${chunk}\n\n`); // send chunk to client
//     });

//     // End the stream
//     res.write('event: done\n');
//     res.write('data: [DONE]\n\n');
//     res.end();

//     // Save the final response to Postgres
//     const { data: chatMessage, error: chatError } = await supabase
//       .from('chats')
//       .insert([{ session_id: sessionId, query, response: finalResponse }])
//       .select()
//       .single();
//     if (chatError) console.error('Error saving chat message:', chatError);

//   } catch (err) {
//     console.error(err);
//     if (!res.headersSent) res.status(500).json({ error: err.message });
//   }
// };


// // --- List all chat sessions in a KB ---
// export const listChats = async (req, res) => {
//   try {
//     const { kbId } = req.params;
//     const { data: sessions, error } = await supabase
//       .from('chat_sessions')
//       .select('*')
//       .eq('kb_id', kbId)
//       .order('created_at', { ascending: false });
//     if (error) throw error;
//     return res.json(sessions);
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// };

// // --- Get one chat session with all messages ---
// export const getChat = async (req, res) => {
//   try {
//     const { sessionId } = req.params;

//     const { data: session, error: sessionError } = await supabase
//       .from('chat_sessions')
//       .select('*')
//       .eq('id', sessionId)
//       .single();
//     if (sessionError) throw sessionError;

//     const { data: messages, error: msgError } = await supabase
//       .from('chats')
//       .select('*')
//       .eq('session_id', sessionId)
//       .order('created_at', { ascending: true });
//     if (msgError) throw msgError;

//     return res.json({ session, messages });
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// };

// // --- Rename chat session ---
// export const renameChat = async (req, res) => {
//   try {
//     const { sessionId } = req.params;
//     const { name } = req.body;
//     if (!name) return res.status(400).json({ error: 'name is required' });

//     const { data, error } = await supabase
//       .from('chat_sessions')
//       .update({ name })
//       .eq('id', sessionId)
//       .select()
//       .single();
//     if (error) throw error;

//     return res.json({ session: data });
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// };


// controllers/chatController.js
import { supabase } from '../lib/supabase.js';
import { buildPrompt } from '../lib/prompt.js';
import { callLLMStream, getEmbeddings } from '../lib/llm.js';

const TOP_K = 3;

// --- Fetch top K context chunks from Supabase pgvector ---
const fetchContextChunks = async (kbId, query) => {
  try {
    const embeddingRes = await getEmbeddings(query);
    const queryVector = embeddingRes.values;

    // Use RPC function in Supabase for top-K pgvector search
    const { data, error } = await supabase.rpc('get_top_chunks', {
      kb_id_input: kbId,
      query_embedding: queryVector,
      top_k: TOP_K
    });

    if (error) throw error;
    return data.map(d => d.chunk_text);
  } catch (err) {
    console.error('pgvector search error:', err);
    return [];
  }
};

// --- Start a new chat session ---
export const startChat = async (req, res) => {
  try {
    const { kbId } = req.params;
    const { query, sessionName } = req.body;
    if (!query) return res.status(400).json({ error: 'query is required' });

    // Create new session
    const name = sessionName || `Chat ${new Date().toISOString()}`;
    const { data: session, error: sessionError } = await supabase
      .from('chat_sessions')
      .insert([{ kb_id: kbId, name }])
      .select()
      .single();
    if (sessionError) throw sessionError;

    const contextChunks = await fetchContextChunks(kbId, query);
    const contextText = contextChunks.join('\n');

    const prompt = buildPrompt(query, contextText);

    const response = await callLLM(prompt);

    const { data: chatMessage, error: chatError } = await supabase
      .from('chats')
      .insert([{ session_id: session.id, query, response }])
      .select()
      .single();
    if (chatError) throw chatError;

    return res.status(201).json({ sessionId: session.id, chat: chatMessage });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// --- Send message to existing session with streaming ---
export const sendMessage = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { query } = req.body;
    if (!query) return res.status(400).json({ error: 'query is required' });

    const { data: session, error: sessionError } = await supabase
      .from('chat_sessions')
      .select('*')
      .eq('id', sessionId)
      .single();
    if (sessionError) throw sessionError;

    const contextChunks = await fetchContextChunks(session.kb_id, query);
    const contextText = contextChunks.join('\n');

    const prompt = buildPrompt(query, contextText);

    // SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    let finalResponse = '';

    await callLLMStream(prompt, (chunk) => {
      finalResponse += chunk;
      res.write(`data: ${chunk}\n\n`);
    });

    res.write('event: done\n');
    res.write('data: [DONE]\n\n');
    res.end();

    const { data: chatMessage, error: chatError } = await supabase
      .from('chats')
      .insert([{ session_id: sessionId, query, response: finalResponse }])
      .select()
      .single();
    if (chatError) console.error('Error saving chat message:', chatError);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) res.status(500).json({ error: err.message });
  }
};

// --- List all chat sessions for a KB ---
export const listChats = async (req, res) => {
  try {
    const { kbId } = req.params;
    const { data: sessions, error } = await supabase
      .from('chat_sessions')
      .select('*')
      .eq('kb_id', kbId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return res.json(sessions);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// --- Get one chat session with all messages ---
export const getChat = async (req, res) => {
  try {
    const { sessionId } = req.params;

    const { data: session, error: sessionError } = await supabase
      .from('chat_sessions')
      .select('*')
      .eq('id', sessionId)
      .single();
    if (sessionError) throw sessionError;

    const { data: messages, error: msgError } = await supabase
      .from('chats')
      .select('*')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true });
    if (msgError) throw msgError;

    return res.json({ session, messages });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// --- Rename chat session ---
export const renameChat = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'name is required' });

    const { data, error } = await supabase
      .from('chat_sessions')
      .update({ name })
      .eq('id', sessionId)
      .select()
      .single();
    if (error) throw error;

    return res.json({ session: data });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

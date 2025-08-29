// controllers/sourcesController.js
import { supabase } from '../lib/supabase.js';
import { ingestQueue } from '../lib/queue.js';

const VALID_TYPES = ['file', 'youtube', 'website', 'drive', 'slack'];

// --- Add a source ---
export const addSource = async (req, res) => {
  try {
    const { kbId } = req.params;
    const { name, type, url } = req.body;

    if (!name || !type) return res.status(400).json({ error: 'name and type are required' });
    if (!VALID_TYPES.includes(type)) return res.status(400).json({ error: 'Invalid type' });

    let sourceUrl = url || null;
    let signed = null;

    if (type === 'file') {
      const fileName = `${kbId}/${Date.now()}_${name}`;
      const { data, error } = await supabase.storage
        .from('uploads')
        .createSignedUploadUrl(fileName, 3600);
      if (error) throw error;
      signed = data;
      sourceUrl = fileName; // store path in DB, not signed URL
    }

    const { data: source, error } = await supabase
      .from('sources')
      .insert([{
        kb_id: kbId,
        name,
        type,
        url: sourceUrl,
        processing_status: 'pending'
      }])
      .select()
      .single();
    if (error) throw error;

    await ingestQueue.add(
      'process-source',
      { sourceId: source.id, kbId, type, url: sourceUrl },
      { attempts: 3, backoff: { type: 'exponential', delay: 2000 }, removeOnComplete: true }
    );

    return res.status(201).json({ signed });
  } catch (err) {
    console.error('addSource error:', err);
    return res.status(500).json({ error: err.message });
  }
};

// --- Confirm upload done ---
export const confirmUpload = async (req, res) => {
  try {
    const { kbId } = req.params;
    const { sourceId } = req.body;

    if (!sourceId) return res.status(400).json({ error: 'sourceId required' });

    const { error } = await supabase
      .from('sources')
      .update({ processing_status: 'uploaded' })
      .eq('id', sourceId)
      .eq('kb_id', kbId);

    if (error) throw error;

    // Optional: queue processing immediately after upload
    await ingestQueue.add(
      'process-source',
      { sourceId, kbId },
      { attempts: 3, backoff: { type: 'exponential', delay: 2000 }, removeOnComplete: true }
    );

    return res.json({ message: 'Upload confirmed' });
  } catch (err) {
    console.error('confirmUpload error:', err);
    return res.status(500).json({ error: err.message });
  }
};

// --- Get all sources for a KB ---
export const getSources = async (req, res) => {
  try {
    const { kbId } = req.params;

    const { data, error } = await supabase
      .from('sources')
      .select('*')
      .eq('kb_id', kbId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    return res.json(data);
  } catch (err) {
    console.error('getSources error:', err);
    return res.status(500).json({ error: err.message });
  }
};

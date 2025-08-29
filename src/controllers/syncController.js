// controllers/syncController.js
import { supabase } from '../lib/supabase.js';
import { syncQueue } from '../lib/queue.js';

export const syncKB = async (req, res) => {
  try {
    const { kbId } = req.params;

    // Fetch all live sources for this KB
    const { data: sources, error } = await supabase
      .from('sources')
      .select('*')
      .eq('kb_id', kbId)
      .eq('live', true);

    if (error) throw error;

    if (!sources?.length) {
      return res.status(200).json({ message: 'No live sources found for this KB' });
    }

    // Enqueue all live sources in parallel
    await Promise.all(
      sources.map(src =>
        syncQueue.add('process-source', {
          sourceId: src.id,
          kbId,
          type: src.type,
          url: src.url,
        })
      )
    );

    // Update last_synced_at for all live sources
    await supabase
      .from('sources')
      .update({ last_synced_at: new Date().toISOString() })
      .eq('kb_id', kbId)
      .eq('live', true);

    return res.status(200).json({ message: `${sources.length} live sources queued for sync` });
  } catch (err) {
    console.error('syncKB error:', err);
    return res.status(500).json({ error: err.message });
  }
};

// controllers/kbController.js
import { supabase } from '../lib/supabase.js';

// --- Create a KB ---
export const createKB = async (req, res) => {
  try {
    const user_id = req.user.id;          // Authenticated user ID
    const { name } = req.body;            // KB name from request body

    if (!user_id || !name) {
      return res.status(400).json({ error: 'user_id and name are required' });
    }

    const { data, error } = await supabase
      .from('knowledge_bases')
      .insert([{ user_id, name }])
      .select()
      .single();

    if (error) throw error;

    return res.status(201).json(data);
  } catch (err) {
    console.error('createKB error:', err);
    return res.status(500).json({ error: err.message });
  }
};

// --- Get all KBs for the authenticated user ---
export const getKBs = async (req, res) => {
  try {
    const user_id = req.user.id;

    const { data, error } = await supabase
      .from('knowledge_bases')
      .select('*')
      .eq('user_id', user_id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    return res.json(data);
  } catch (err) {
    console.error('getKBs error:', err);
    return res.status(500).json({ error: err.message });
  }
};

//todo
// --- Get a single KB ---
export const getKB = async (req, res) => {
  try {
    const { kbId } = req.params;

    const { data, error } = await supabase
      .from('knowledge_bases')
      .select('*')
      .eq('id', kbId)
      .single();

    if (error) throw error;

    return res.json(data);
  } catch (err) {
    console.error('getKB error:', err);
    return res.status(500).json({ error: err.message });
  }
};

// --- Delete a KB ---
export const deleteKB = async (req, res) => {
  try {
    const { kbId } = req.params;

    const { error } = await supabase
      .from('knowledge_bases')
      .delete()
      .eq('id', kbId);

    if (error) throw error;

    return res.status(204).send();
  } catch (err) {
    console.error('deleteKB error:', err);
    return res.status(500).json({ error: err.message });
  }
};

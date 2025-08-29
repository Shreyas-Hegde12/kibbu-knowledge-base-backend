import { createClient } from '@supabase/supabase-js';
import dotenv from "dotenv"  

dotenv.config();

const supabaseUrl = process.env.SUPABASE_PROJECT_URL;
const supabaseServiceKey = process.env.SUPABASE_SECRET_KEY; // use service key

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error('Missing Supabase URL or Service Role Key');
}

export const supabase = createClient(supabaseUrl, supabaseServiceKey);

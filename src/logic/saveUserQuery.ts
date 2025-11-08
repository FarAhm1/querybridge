import { supabase } from './supabaseClient';

export async function saveUserQuery({
  title,
  universal_query,
  converted_queries,
  filters,
  output
}: {
  title: string;
  universal_query: string;
  converted_queries: Record<string, string>;
  filters: Record<string, string>;
  output: string;
}) {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData?.user) throw new Error('User not authenticated');

  const { data, error } = await supabase.from('queries').insert([
    {
      user_id: userData.user.id,
      title,
      universal_query,
      converted_queries,
      filters,
      output,
      created_at: new Date().toISOString(),
    },
  ]);
  if (error) throw error;
  return data;
}

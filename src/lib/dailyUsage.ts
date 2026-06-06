import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export type AdminClient = ReturnType<typeof createAdminClient>;

export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Supabase admin environment variables are not configured.");
  }

  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export async function getOrCreateDailyUsage(
  supabase: AdminClient,
  date = getTodayKey(),
) {
  await supabase
    .from("daily_usage")
    .upsert({ date }, { onConflict: "date", ignoreDuplicates: true });

  const { data, error } = await supabase
    .from("daily_usage")
    .select("gemini_calls, azure_calls")
    .eq("date", date)
    .single();

  if (error || !data) {
    throw new Error("Failed to load daily usage.");
  }

  return {
    gemini_calls: data.gemini_calls ?? 0,
    azure_calls: data.azure_calls ?? 0,
  };
}

export function getTodayKey() {
  return new Date().toISOString().slice(0, 10);
}

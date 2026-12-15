import { createClient } from "@supabase/supabase-js";
import { prepare, type Competition } from "./competitions";
import { buildDemoCompetitions } from "./demo-data";

const BASE_COLUMNS =
  "id,nama_lomba,penyelenggara,kategori,peserta,biaya,deadline,link_ig,poster_url,posted_at,created_at,wilayah";
const COLUMNS_WITH_TAGS = `${BASE_COLUMNS},tags`;

export type DataSourceMode = "demo" | "api" | "supabase";

export type LoadedData = {
  competitions: Competition[];
  syncedAt: string | null;
  mode: DataSourceMode;
};

type RawCompetitionRow = Omit<Competition, "tags"> & { tags?: string[] | null };

async function loadFromCustomApi(apiUrl: string): Promise<LoadedData> {
  const res = await fetch(apiUrl, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Gagal memuat data dari API (HTTP ${res.status})`);
  const payload = (await res.json()) as RawCompetitionRow[] | { competitions?: RawCompetitionRow[]; syncedAt?: string | null };
  const rows = Array.isArray(payload) ? payload : (payload.competitions ?? []);
  const syncedAt = Array.isArray(payload)
    ? rows.map((c) => c.updated_at).filter((v): v is string => !!v).sort().at(-1) ?? null
    : (payload.syncedAt ?? rows.map((c) => c.updated_at).filter((v): v is string => !!v).sort().at(-1) ?? null);
  return { competitions: prepare(rows), syncedAt, mode: "api" };
}

async function loadFromSupabase(url: string, key: string, today: string): Promise<LoadedData> {
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const [compRes, log] = await Promise.all([
    sb.from("competitions").select(`${COLUMNS_WITH_TAGS},details,event_id,updated_at,organizer_ig`).gte("deadline", today).order("deadline"),
    sb
      .from("scrape_logs")
      .select("executed_at")
      .eq("status", "success")
      .order("executed_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  let rows = compRes.data as RawCompetitionRow[] | null;
  if (compRes.error) {
    // Graceful fallback kalau skema DB lebih lama dan belum memiliki kolom V2/tags.
    const missingCols = compRes.error.code === "42703" || /tags|details|event_id|updated_at/i.test(compRes.error.message);
    if (!missingCols) throw new Error(compRes.error.message);
    const fallback = await sb.from("competitions").select(COLUMNS_WITH_TAGS).gte("deadline", today).order("deadline");
    if (fallback.error?.code === "42703") {
      const legacy = await sb.from("competitions").select(BASE_COLUMNS).gte("deadline", today).order("deadline");
      if (legacy.error) throw new Error(legacy.error.message);
      rows = legacy.data as RawCompetitionRow[];
    } else if (fallback.error) {
      throw new Error(fallback.error.message);
    } else {
      rows = fallback.data as RawCompetitionRow[];
    }
  }

  return {
    competitions: prepare(rows ?? []),
    syncedAt: rows?.map((c) => c.updated_at).filter((v): v is string => !!v).sort().at(-1) ?? log.data?.executed_at ?? null,
    mode: "supabase",
  };
}

/** Muat data lomba sesuai sumber yang dikonfigurasi (bebas stack):
 *  1. `NEXT_PUBLIC_API_URL`  -> endpoint JSON/REST apa pun (Express, FastAPI, Go, PocketBase, file JSON statis)
 *  2. `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` -> Supabase Postgres
 *  3. Tanpa env / `NEXT_PUBLIC_DATA_SOURCE=demo` -> Demo mode bawaan (zero-config, langsung jalan offline!) */
export async function loadData(today: string): Promise<LoadedData> {
  const forcedDemo = process.env.NEXT_PUBLIC_DATA_SOURCE === "demo";
  const apiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const sbKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!forcedDemo && apiUrl) {
    return loadFromCustomApi(apiUrl);
  }
  if (!forcedDemo && sbUrl && sbKey) {
    return loadFromSupabase(sbUrl, sbKey, today);
  }

  const competitions = buildDemoCompetitions(today);
  return { competitions, syncedAt: new Date().toISOString(), mode: "demo" };
}

// Configuration de connexion Supabase - projet SAV-Diagnostic
const SUPABASE_URL = "https://eqkrzlhgkeilnlkckgce.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_hecB7UdP6RTSS983fgeZuw_JDv0DgTW";

const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

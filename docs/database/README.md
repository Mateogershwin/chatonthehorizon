# Database

Horizon's live site (Vercel) now uses its own Supabase project, not Lovable Cloud.
The Vercel environment variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`,
`SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` point at it and take priority over `.env`.

Database changes are run by hand in the Supabase dashboard's SQL Editor.

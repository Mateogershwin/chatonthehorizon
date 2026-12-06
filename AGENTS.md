<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Horizon data access goes through the browser Supabase client with RLS; anything that moves currency, badges, roles, friendships or memberships is a SECURITY DEFINER SQL function (rpc), never a direct table write — clients can't be trusted with balances or privileges.
- Cosmetic visuals and display prices live in `src/lib/cosmetics.ts`; the `shop_items` table is the source of truth for purchases and must be kept in sync when items change.
- The profile update trigger rejects equipping premium cosmetics the user doesn't own (owner role bypasses) — keep that check when adding cosmetic columns.
- Uploaded images go to the private `media` bucket under `<uid>/…` and are referenced by long-lived signed URLs, because public buckets are blocked in this workspace.
- App screens live under `src/routes/_authenticated/app*` and share the `HorizonProvider` context (current user, roles, live presence, profile dialog).
- Server settings reuse shared role and bot managers; bot toggles call the existing permission-checked RPC, and public listings use the server's discoverable field so Discovery reads persisted visibility.
- Call media requests microphone and camera separately and reserves a video transceiver in voice calls, so camera denial cannot block voice and later camera toggles reuse the connection.
- Resolve membership badge artwork through badgeForUser and share the PLUS tier/equip panel across shop and settings; Admin PLUS equipping must use the permission-checked RPC so browser edits cannot grant it.
- Store owner PLUS artwork selection on the PLUS badge through an owner-only RPC, and enforce owner badge removal protection with a table trigger as well as admin RPC checks; all badge writers must respect the same boundary.

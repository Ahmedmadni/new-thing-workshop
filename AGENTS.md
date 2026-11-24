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

## Application architecture
- Field pages use only `field-db` and field services; accounting modules may consume explicit sanitized field exports, never the reverse, to prevent financial data leakage.
- Accounting persistence uses a password-derived AES-GCM local vault with an in-memory key; leaving accounting locks it because separate IndexedDB stores alone are not access control.
- Legacy migration makes a preserved backup and copies only allowlisted descriptive/count data into the new field store; legacy financial data stays outside field storage.
- Browser-only persistence and cryptography execute after hydration or user interaction; all core workflows remain offline-capable without server functions.
- Decode CSV text explicitly before spreadsheet parsing, preserving identifier text; binary workbook parsing otherwise corrupts UTF-8 Arabic.
- All field-session mutations, including barcode linking, pass through transactional field services that enforce status locks and append audit records.

# Centre Mall January 1 opening at 09:00

January 1, 2027 now starts at 09:00, matching January 2 and 3. Add the 09:00 and 09:15 entries to the existing private slot ledger; preserve all existing revisions, reservations, capacity enforcement and pricing. Availability and reservation validation already read this ledger, so no frontend code or function replacement is required.

Production migration `20261211044044_centre_mall_open_at_nine` was applied on December 11, 2026 via the Supabase migration API. The local CLI-generated filename was aligned with the API's recorded version. A transaction-and-rollback dry run verified the proposed schedule; post-application availability returns 52 sessions on each day from 09:00 through 21:45. No customer booking was created.

The SQL regression test covers all three opening times, January 1 session count and last slot. The existing browser fixture now returns and expects 09:00. Production does not have pgTAP installed; direct availability queries were used there without installing test extensions.

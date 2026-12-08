# VRena Reviews & Reputation

## Listing verification

On 8 December 2026, both official Google Maps links on the VRena website
resolved to the corresponding public listing. The ratings shown by Maps are
rounded and review counts change over time. These observations are release
verification evidence and are not added to the application database.

| Venue | Google Maps | Public observation | Tripadvisor |
| --- | --- | --- | --- |
| Hà Đô | [VRena Hà Đô Centrosa](https://maps.app.goo.gl/u9WMHu8u825yhyru7) | 5.0 from 78 reviews, 200 3 Tháng 2, Iris 4 | Listing ID unverified |
| Thảo Điền | [VRena Thảo Điền](https://maps.app.goo.gl/C8w2hgXa1auGpqZW9) | 4.9 from 70 reviews, 8–10 Đường số 54 | Listing ID unverified |

## Google review notification emails

The daily Gmail workflow runs at 23:00 in Asia/Ho_Chi_Minh. It counts distinct
reviews first observed in Google Business Profile notifications during the
preceding 24-hour window. It uses authenticated messages from
`businessprofile-noreply@google.com` and deduplicates individual and digest
notifications using review-specific URLs without their tracking parameters.
The report stores only the venue, window ending date and count. A missing row
means a window was not recorded. A recorded zero means no distinct review
notifications were observed in that window. These figures cannot reconstruct
listing totals, average ratings or review removals. Tripadvisor notifications
are unavailable until matching review emails can be verified.

The staff report reads these counts using `staff_reputation_email_counts`,
with the same venue assignments as the rest of the Report tab. Reporting
exports label these figures as reviews observed in Gmail.

## Optional provider access

- Google Business Profile requires an approved Cloud project, an authorized
  owner or manager OAuth refresh token with the business.manage scope, the
  verified account/location resource for each venue and the corresponding
  Maps Place ID. The connector verifies the Place ID against authenticated
  Business Information metadata. Complete review inventories include stable
  identifiers, publication and edit dates and star ratings. The app retains no
  reviewer names, review text, images or profile links. A missing review is
  confirmed with a per-review lookup before marking it removed.
- Tripadvisor’s standard Terra [caching policy](https://docs.terra.tripadvisor.com/docs/caching-policy)
  requires explicit contract permission for storage beyond the Location ID.
  The adapter here uses the [licensed Content API details endpoint](https://tripadvisor-content-api.readme.io/reference/getlocationdetails)
  for counts, ratings and distributions where available. It needs separately
  verified location IDs. The legacy reviews endpoint returns only a small
  recent sample. Tripadvisor acquisition and review lifecycle indicators stay
  unavailable through this adapter. If Tripadvisor provisions Terra instead,
  verify contract coverage, sample response schema and display/export rights
  before adapting or enabling it.
- Google's [Business Profile API policies](https://developers.google.com/my-business/content/policies#content-storage)
  limit standard cached API content to 30 days and restrict aggregation.
  Obtain written permission or an authorized feed whose terms cover the
  requested storage, analysis and internal Excel/CSV export. Keep the approval
  switches unset until those rights and any attribution requirements are
  verified for the intended use.

## Server environment

- Google: REPUTATION_GOOGLE_CLIENT_ID, REPUTATION_GOOGLE_CLIENT_SECRET,
  REPUTATION_GOOGLE_REFRESH_TOKEN, REPUTATION_GOOGLE_LOCATION_HA_DO,
  REPUTATION_GOOGLE_LOCATION_THAO_DIEN, REPUTATION_GOOGLE_PLACE_HA_DO,
  REPUTATION_GOOGLE_PLACE_THAO_DIEN, REPUTATION_GOOGLE_RETENTION_APPROVED.
- Tripadvisor: REPUTATION_TRIPADVISOR_API_KEY, REPUTATION_TRIPADVISOR_LOCATION_HA_DO,
  REPUTATION_TRIPADVISOR_LOCATION_THAO_DIEN, REPUTATION_TRIPADVISOR_RETENTION_APPROVED.
- Optional provider job authorization: CRON_SECRET. The Gmail workflow owns
  the daily schedule. An independent Vercel cron for authorized provider
  integrations can use `0 16 * * *` (23:00 in Asia/Ho_Chi_Minh).
- Failure alerts: RESEND_API_KEY, NOTIFICATION_FROM_EMAIL, and
  REPUTATION_ADMIN_EMAILS or the existing TEAM_NOTIFICATION_EMAILS fallback.

## Optional provider release validation

1. Apply the new migration in a test database and verify the service-only
   write API and venue entitlements with assigned staff and administrators.
2. Verify credentials and both provider listing IDs with a read-only request.
   Compare count, rating and distribution against the correct public listing.
3. Run Sync now as an administrator. Confirm publication counts, database
   records, timestamps and unavailable states. Retry and test a controlled
   failure and administrator notification in the test environment.
4. Deploy to production after provider and environment validation. Run the
   initial sync and verify the next Vercel cron invocation and its stored log.

Current metrics describe the latest successful snapshot. Period comparisons
use observations within their respective date windows. Snapshots retain one
observation per venue, platform and Vietnam calendar day. Initial review
inventory contributes known publication dates but cannot reconstruct historical
totals, averages or reviews removed before the initial capture. Counts of
reviews recorded before removal still contribute to their publication day.

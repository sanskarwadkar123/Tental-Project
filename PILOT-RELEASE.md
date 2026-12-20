# Ricozz pilot release

The first release lets an invited landlord submit office space, an admin decide what clients can see, and an invited client request follow-up. The pilot runs within one Ricozz workspace per transaction. Rent is monthly in INR and area is in square feet.

## 1. Local acceptance

- Build both apps with npm run build at the repository root.
- From apps/api run node --test dist/modules/listings/listing.test.js with a test JWT_SECRET.
- Run node --test dist/modules/listings/pilot.test.js against a fresh disposable local MongoDB. Set MONGODB_URI to mongodb://127.0.0.1:PORT/pilot_HEX_test using the temporary port and a random lowercase hex string. Use a new database per run. Stop the disposable server afterwards.
- Run the existing tenant boundary, document and registration suites in separate disposable databases. They drop their test databases during cleanup.
- Check the following flow on mobile and desktop in three separate browser sessions.

| Account | Action | Expected result |
| --- | --- | --- |
| Admin | Open Users & Access. Invite a Landlord and a Tenant linked to an existing CRM client. | Each invitee can set a password using their own private link. |
| Landlord | Sign in at /landlord/dashboard and submit two offices. | Both show Pending. A second landlord sees neither. |
| Admin | Open /admin/dashboard. Check ownership and listing details manually. Approve one and reject one. | Landlord sees both decisions. |
| Client | Open /client/dashboard and send an enquiry. Reload. | Only approved offices appear. The enquiry stays marked as sent. |
| Admin | Reload Review listings. | The client name and email appear once under the office. Open Manage enquiries to assign the CRM client and coordinate a visit. |

### Dashboard release checks

- From apps/web run node --require tsx/cjs --test tests/dashboards.test.cjs to check dashboard controls with simulated responses.
- Test editing an approved office. Check that the listing disappears from client search, returns to Pending and requires a fresh approval. An admin with an outdated version must refresh before approving.
- Test cancellation before confirming withdrawal. Withdrawn offices remain in landlord and admin history with their enquiries. Withdrawal is final. Refresh an open client view to check removal.
- Release the API first, then the web app immediately afterwards. Older admin pages cannot approve until refreshed. Keep the two deployments paired when rolling back. Existing enquiries apply to the listing across revisions. Confirm the current terms with the client before proceeding.

### Property photos and search

- Save a property with locality, furnishing and description. Open Details & manage photos. Add up to eight still JPEG, PNG or WebP files, each up to 4 MB and 25 megapixels. The first photo is the cover. Files upload sequentially. Successful photos remain saved if a later file fails.
- Review every image and the description for private contact details before approval. After a photo changes, check that the listing returns to Pending and clients cannot fetch the image until approval.
- On the preview, check the gallery on mobile, try minimum and maximum rent and area together, filter by city and furnishing, sort by rent per square foot and send an enquiry from the detail page.
- Verify that the API host installs sharp and its native dependencies. Check upload processing with a near-limit photo. The pilot stores optimized JPEGs and thumbnails in MongoDB and filters the authorized list in the browser. Monitor storage and load time as inventory grows.

### Enquiries and visits

1. In /enquiries, verify the client name, phone and company from the CRM record linked to the tenant login. An unlinked or inactive client cannot book. Admin assignment changes ownership across that CRM client, including other enquiries. Confirm the intended consultant before assigning.
2. Check that the assigned consultant can see the enquiry under Assigned enquiries and mark it contacted. Confirm a different consultant cannot see it.
3. From the landlord dashboard, open Availability & visits. Publish a future hourly IST slot on an approved property within 90 days. The landlord can remove unused times.
4. The client, assigned consultant or admin can book an available slot. Confirm the time directly with participants. There are no automatic reminders. Check that a second booking fails and that cancellation is visible after refresh. To reschedule, cancel and book a new available time.
5. After the start time, the consultant or admin marks the visit completed. The client submits one rating and written feedback. Confirm the landlord can see the visit status without client details or feedback.
6. Check cancellation on withdrawal. Visit history remains available. Listing visits have a separate queue from engagement visits, which require existing property, requirement and engagement records. Check both schedules manually when planning staff time.
7. Verify the listingvisits collection has unique partial indexes for reserved owner times, scheduled consultant times, scheduled tenant times and scheduled tenant/listing pairs on staging.

### Repeatable Chrome check

Run from the repo root in PowerShell with Chrome installed and ports 5000 and 3107 free. Use a clean checkout and a local API target. The test seeds temporary accounts, performs real sign-ins and advances the synthetic booking time to test post-visit feedback. It never needs production credentials. The first MongoDB binary download can take several minutes.

```powershell
npm.cmd ci
$env:NEXT_PUBLIC_API_URL = "http://localhost:5000/api/v1"
npm.cmd run build
$qa = Join-Path $env:TEMP "ricozz-qa-mongo"
npm.cmd install --prefix $qa playwright-core@1.66.1 mongodb-memory-server-core@10.4.3
$env:NODE_PATH = Join-Path $qa "node_modules"
node tests/pilot-browser.cjs
```

The local Chrome run checked login, editing, photo uploads and navigation, admin approval, client filtering and enquiry submission, assignment, availability, booking, consultant completion, feedback, CRM details and logout. Width checks cover 320, 390, 768 and 1366 CSS pixels. Verify physical devices, the invitation email flow and production-like hosting separately.

## 2. Preview deployment

1. Review the staged release with git diff --cached --stat and git diff --cached --check. Verify document.storage.ts and the listing and visit modules are present. Exclude credentials, backups, duplicate folders and private data. Commit the reviewed release before using Git-based previews.
2. Use the linked tenant-representation-api and tenant-representation-web projects. Confirm the intended team, branch, project roots and previous deployment IDs.
3. Give the API a separate staging database, a staging JWT secret and the exact web origin in CLIENT_ORIGIN. Disable DEV_EMAIL_CAPTURE. Confirm the existing index migration against staging before connecting production.
4. Deploy the API preview. Set NEXT_PUBLIC_API_URL to its HTTPS base ending in /api/v1 before building the web preview. Confirm the actual preview origin is allowed by the API.
5. Verify health, login, invitation acceptance and the acceptance table on the preview using synthetic records. Check password recovery with a verified sender before onboarding external users.

Run the following with the two preview origins, without trailing slashes or /api/v1, after staging database setup. The probe requests the protected listing endpoint without credentials to verify the 401 response and allowed origin. This request can trigger API database initialization. Use only the staging database. A hosting sign-in wall will block this unauthenticated probe.

```powershell
node tests/preview-smoke.cjs https://WEB-PREVIEW-HOST https://API-PREVIEW-HOST
```

## 3. Limited launch

- Resolve failed checks, verify backup restoration, confirm production origins and secrets, and record the last working deployments. Deploy API then web. Repeat the acceptance test with designated pilot accounts.
- If contact data leaks, authentication fails or writes fail, pause invitations and restore the previous web and API deployments. Application rollback does not revert database index changes. Review the database separately before restoring.
- Assign a Ricozz admin to review new enquiries and unmatched accounts daily. Check scheduled visits and follow up on feedback.
- Before expanding beyond the pilot, connect approved listings to internal inventory and the engagement calendar. Add notifications and test delivery. Public signup and advanced analytics can follow.

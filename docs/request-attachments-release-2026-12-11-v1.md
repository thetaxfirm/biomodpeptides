# Reply desk: customer files open from the desk (v1)

Date: December 11, 2026. Author: Claude (owner request, from the support team).

## Change

Customers' emails to contact@trybiomod.com can come with files. Before, the desk only named them
("[File attached: … Open the email in the store mailbox to see it.]"), and support staff have no mailbox login.
Now each file is a link under the customer's message ("Files the customer sent:"). The list preview says
"N files attached" instead of the old note.

- `GET /api/admin/request-attachment?request=&item=&name=&n=`: staff with `requests:write` only (owner, manager,
  support). Reads that one attachment from the store mailbox on demand with the existing read-only mailbox key
  (GET only). Nothing is copied or stored.
- The mailbox message comes from the request itself (`data.mailbox.messageIds`) or one of its incoming desk
  messages, never from the link, so a link cannot open another request's mail.
- PNG/JPEG/GIF/WebP and PDF open in the browser; every other type downloads as a file (`nosniff`), so nothing a
  stranger sent runs on trybiomod.com.
- Works for emails already on the desk: it reads the existing note, no migration.

Files: lib/request-attachments.ts, lib/mailbox-reader.ts (customerFilesOf, exported accessToken),
lib/reply-composer.ts (splitAttachmentNote), components/store/request-inbox.tsx (+ .module.css),
app/api/admin/request-attachment/route.ts. Tests: tests/request-attachments-v1.cjs (new, in the release gate),
tests/request-desk-v1.cjs (links render, note hidden).

## Verification

- `npm run check:release`: TypeScript and 183 isolated suites pass. `BIOMOD_DEPLOY=true npm run build` passes.
- Live: the route answers signed-out requests with 403 "Customer request access required."
- Gap: a signed-in click on a real customer file was not done by the agent (no admin session available to it).
  Five current desk requests carry files (price lists, a catalog picture, signature images).

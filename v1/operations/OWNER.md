# Owner Mode

## First sign-in

Open the private setup file on the Mac used for deployment. It is in `~/Library/Application Support/nikocruz-hillside/production/Set up Owner Mode.html`. In Safari or Chrome, choose **Set up my passkey**, then **Create a passkey**. Confirm the request on your device. The invitation expires after 72 hours and is spent on the first successful registration. Anyone with the unused file could register a passkey. Keep it private and delete it after setup.

Return to [Owner Mode](https://nikocruz.com/edit) and use **Sign in with a passkey**. Under **Settings → Passkeys**, add a backup on another device or security key. Revoke a lost key from another signed-in device. Revocation ends the sessions that used that key. Sessions expire after 12 hours.

## Edit and publish

While signed in, use **Edit** in the header to open the current page. On smaller screens use the pencil icon. The public page checks the time left on the session and never requests the owner draft.

- Open **Cast** and choose **+** to add a resident from a starting figure. Give them a name and drag them into place. Switch between desktop and phone to position each layout independently. **Place → Remove resident** removes the selected figure and its animations from the draft. Use Undo to bring them back. The cast can have up to 12 residents, separate from Studio guests.
- Use **Style** for clothes and features and **Talk** for speech bubbles. Adjust personality and reactions in **Place**.
- Open **Motion** to change the sequence, speed and rest time. Combine up to six takes. Choose **Create animation**, pick a base performance and use **Close-up** to see the pose. Scrub the timeline and add keyframes between the endpoints. Set joint angles or lift, then play the loop. **Back to sequence** lets you choose another take or reopen a saved animation.
- **Import a motion** accepts a Mixamo FBX exported without skin, or baked motion JSON, up to 30 seconds and 18 MB. The browser extracts joint motion. The source file stays on your device. Creating or importing a clip starts a new sequence for that resident. Earlier clips remain in **My animations**. Each resident has space for 12 clips, each with up to 32 keyframes. The draft has a 148,000-byte save limit, so long imports can reduce that capacity.
- Open **Hill** to change the sky, lighting, wildlife, wind and grass. Under **Flowers**, select a color and tap the hill to place it.
- Choose a page from the top bar. In **Pages**, edit copy, typography, navigation and project or playground cards. Cover images are converted to WebP up to 600 KB. Hidden sections and navigation links are presentation controls. Keep private information out of published pages.
- Wait for **Saved**. This saves a private draft. If another device edited it, review the conflict before replacing either copy. **Preview** lets you interact with the draft. **Publish** makes it public on the next page load.
- In **History**, keep up to 40 private presets and browse the last 50 published versions. To roll back, choose **Restore to draft**, review the restored version and publish it. The original site is recorded on the first publish.
- **Settings** manages guests and hosted AI separately. Removing a guest or saving live settings takes effect immediately. Changing the stay length applies to new guests.

## Visitors

Use **Pages → Chat** to pick a sample question and edit its answer. Changes apply across the site after **Publish**. Reset an answer to return to the default in [site/chat.md](../site/chat.md). Edit the email address in **Pages → Copy** on the contact page. Keep `{email}` in the chat answer to follow that address. Changing About or a case study never silently rewrites an answer.

[Ask about Niko](visitor-chat.md) uses the published answers and project cards. It supports a limited set of visual changes with Undo and Reset. The transcript and changes live only in the open page and disappear on reload. This is separate from the existing Studio guest workflow.

Ask automatically answers questions about Niko using the same hosted keys as Studio. The provider gets the question, an optional prior topic ID and selected public notes. No transcript is saved. Model attempts share a cap of three per network in a day, four per minute and fifteen per day across the site, and up to 100 one-cent reservations in a rolling 30 days. Timeouts count. Set the budget lower or turn off hosted AI in **Settings**. Local answers and visual changes keep working.

## Local verification

After installing dependencies as described in the [README](../README.md), run `npm run build` and `npm run owner`. Open [the isolated editor](http://localhost:8790/edit). The explicit local-only flag enables first enrollment on loopback in the combined development Worker. A local credential only works on that host.

In another terminal, run the checks from the project root.

```sh
npm test
node tests/owner.mjs
BASE=http://127.0.0.1:8790 node tests/visitor.mjs
ENGINE=webkit BASE=http://127.0.0.1:8790 node tests/visitor.mjs
```

The owner test starts a separate Worker and a temporary virtual authenticator. Set `FBX` to a local Mixamo motion file to exercise the importer.

## Operations and recovery

Production uses passkeys for a single owner. The setup tool verifies the intended email against the signed-in Cloudflare user's profile. It creates a local invitation and sends only its digest, expiry, email and origin in Worker secrets during deployment. Subsequent sign-in checks the registered passkey and user verification for the site origin. The private API keeps the owner workspace and guest store in separate Durable Object instances. The public site receives only the live version. The static HTML is the fallback when JavaScript or the edition service is unavailable.

For normal releases, deploy the API Worker first and the site Worker second. Test both on staging first. Preserve the existing variables and secrets. A code rollback restores the site Worker before the API Worker. To restore page content, use History.

If all keys are lost or the first invitation expires, use the owner's trusted Mac and a Cloudflare user token authorized to read that profile and deploy this service. Set `OWNER_EMAIL` to the verified owner email and supply `CLOUDFLARE_API_TOKEN` through the existing credential store. Generate a fresh invitation only for recovery or initial setup. From the repository root, run the following with the intended Worker source checked out.

```sh
node operations/owner-setup.mjs https://nikocruz.com &&
  (cd server && node_modules/.bin/wrangler deploy -c api.jsonc --env "" --keep-vars \
    --secrets-file "$HOME/Library/Application Support/nikocruz-hillside/production/worker.json")
```

Open the new setup file and enroll the new key. Revoke lost keys in Settings. Reissuing an invitation invalidates the older invitation once deployed. It preserves registered keys and site content. Keep the setup files, credentials and deployment logs outside the repository.

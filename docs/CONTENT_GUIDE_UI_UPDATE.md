# Content guide: Malloya promotional logo and external website links

## Malloya promotional logo (Home → "The Ultimate Guide to Soweto" card)
1. Sign in as staff, open **Soweto → Featured card**.
2. Under **Malloya promotional logo (optional)** click **Upload** and choose a PNG (transparent background works best), WebP or JPEG under 5 MB, or paste an image URL and press Enter.
3. The preview shows the logo on the card's background. To replace it, remove it (the X on the thumbnail) and upload another. To go back to the built-in icon, remove it.
4. Click **Save**. The app picks the change up the next time it refreshes its home content (pull to refresh or reopen the app; its cache lasts up to 30 minutes). No new app build is needed.

Storage: `homescreen/` (existing folder, existing uploader and rules). Firestore: optional field `malloyLogoUrl` on the existing document `homescreen/featured`. Nothing else on that document changes.

## External website URL on News and Events
1. Open **Community → News** (or **Events**), add or edit an item.
2. Fill **External website URL** (optional). Only `http://` or `https://` addresses are accepted (https preferred). `javascript:`, `data:`, `file:`, app schemes, addresses with spaces or a password, and malformed text are rejected with a message and the item is not saved until fixed.
3. Leave it empty or clear it to remove the link. Save.
4. The app shows **Read full story** (News / Top Stories) or **More event details** (Events) only when the saved URL is valid. It opens in the phone's browser after the user taps it.

Optional field `externalUrl` (string, `''` when none) on `news` and `events` documents. Existing documents need no migration.

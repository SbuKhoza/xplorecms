# Popup Management (CMS → Popups)

Super Admin only. Each campaign is its own document in the `popups` collection (created automatically by the first save; no manual setup).

## Create or edit a campaign
1. **Popups → New popup.** Give it an *internal name* (never shown in the app).
2. Add at least one of: heading, text, image. Text is plain text. Images: JPEG/PNG/WebP under 3 MB, shown in full (never cropped or stretched).
3. *External website URL* (optional, http/https only). With a valid URL the app shows the action button (your *Button text*, default "Learn more") and the image becomes tappable. Without it there is no button and the image is not tappable.
4. **Screens:** choose one, several, or *All supported screens*. The list is the shared screen contract (stable ids). Sign-in, enrolment, the Emergency screen, reservation forms and detail sheets are never targeted.
5. **How long it stays:** *Close automatically* (presets 5/10/15/30/60 s or a custom 1–300 s, optional countdown) or *Stay until closed*. People can always close it sooner. The timer starts when the popup is on screen, and pauses while the app is in the background.
6. **How often:** every screen visit · once per session · once per day (default, South African calendar day) · once per installation. Editing a campaign never resets its history; a *duplicate* is a new campaign and starts fresh.
7. **Priority** (0–100, higher first; ties: older campaign first). **Start / End** are in South African time (SAST, UTC+2).
8. **Active** switches it on. Campaigns can all be active at once (maximum 50 active).

## Other actions
Preview (same content rules as the app) · Duplicate (always an inactive draft with a new id; the image address is shared, not copied) · Activate / Deactivate · Delete (asks for confirmation; the image file is removed only if it sits in the campaign's own folder and no other campaign uses it).

## When do phones see changes?
On opening the app (if the saved copy is older than 30 minutes), when returning to the foreground (same rule), and on pull-to-refresh (at most every 15 s). Switched-off or expired campaigns stop appearing at the next refresh; a copy older than 24 h is ignored.

## Scheduling is not confidential
Start/end times are checked on the phone. An active campaign's text and image can be read from the app before its start time. Do not schedule something confidential.

# QBoundary submission checklist

**Status: not confirmed complete.** Use this as a pre-submission gate; do not mark the submission complete until every applicable item has been checked and the Google Form has actually been submitted.

## Google Form fields

| Field | Value to enter | Check |
|---|---|---|
| VIT email | `archit.adishgupta2024@vitstudent.ac.in` | [ ] |
| Team name | `quant` | [ ] |
| Public Google Drive folder | `[paste the final public folder URL here]` | [ ] |

Project identity for the submission: **QBoundary**, **Quantum-Learn-A-Thon — Track 01: Quantum AI**.

## Required public sharing

- [ ] Set the Google Drive folder to **Anyone with the link → Viewer** (or the event’s explicitly required equivalent); remove organization-only or restricted access.
- [ ] Open the Drive folder in a private/incognito window while signed out and confirm that no access request is required.
- [ ] Confirm every required file inside the folder inherits public view access, including the ZIP and any separately linked demo.
- [ ] Confirm https://github.com/arcgod-design/quant-a-thon is public and readable while signed out.
- [ ] Confirm the final video is publicly playable without a login or access request.
- [ ] Recheck all sharing settings after the final upload; replacing a Drive file can change its file ID or permissions.

## Source ZIP contents

Package the final source without `node_modules`, `.agents`, raw recordings, narration intermediates, test artifacts, or OS metadata. Verify that the archive contains at least:

- [ ] `index.html`
- [ ] `styles.css`
- [ ] `app.js`
- [ ] `quantum.js`
- [ ] `quantum.test.js`
- [ ] `package.json` and `package-lock.json`
- [ ] `scripts/record-demo.mjs`
- [ ] `media/qboundary-demo.mp4` — the final **182-second (3:02) narrated demo**, intentionally not ignored
- [ ] `README.md`
- [ ] `KAGGLE.md`
- [ ] `SUBMISSION_CHECKLIST.md`
- [ ] `.gitignore`
- [ ] Extract the archive to a fresh folder and verify that paths and case match, the site still runs, and no secrets or local-only files are present.

## Website verification

- [ ] Publish the `main` branch root through GitHub Pages and open https://arcgod-design.github.io/quant-a-thon/ while signed out.
- [ ] Confirm the page loads over HTTPS without module, asset, or browser-console errors.
- [ ] Verify that **Start training**, pause/resume, reset, dataset selection, depth, encoding, and learning-rate controls work.
- [ ] On Two moons at depth 2, encoding 1.0, learning rate 0.15, and seed 7, run all 60 epochs and check the displayed rounded results: **VQC 92%**, **classical 79%**, and final quantum training loss **0.4293**.
- [ ] Confirm training uses 48 filled points and evaluation displays 24 open held-out points.
- [ ] Test Two moons, Concentric circles, and XOR quadrants; check both decision plots and the loss chart.
- [ ] Resample the loss landscape and recompute the barren-plateau study; confirm both render finite results.
- [ ] Check keyboard access, visible labels, responsive layout, and a narrow/mobile viewport.
- [ ] Verify that the Method section and documentation make no quantum-advantage or hardware-noise claims.

## Video verification

- [ ] Confirm `media/qboundary-demo.mp4` exists in the final source and is included in the archive despite the raw-media ignore rules.
- [ ] Verify the media duration is exactly **182 seconds / 3:02** and that narration is audible and synchronized.
- [ ] Watch the full final export for missing frames, stale captions, clipped UI, silent sections, or placeholder content.
- [ ] Open the relative demo link from the deployed home page and confirm playback on GitHub Pages.
- [ ] Verify any separately submitted Drive video link in a signed-out browser.

## Repository and reproducibility verification

- [ ] Confirm the GitHub repository contains the same source revision used for the deployed site, video, and ZIP.
- [ ] Confirm the README links resolve and the Kaggle writeup contains the measured values from the documented deterministic run.
- [ ] From a fresh install, run `npm test` with the package script configured as `node --test quantum.test.js`; investigate any failure before submission.
- [ ] Serve locally with `python -m http.server 8000` and verify http://localhost:8000/; do not test solely through `file://`.
- [ ] If re-recording, follow the PowerShell Playwright instructions in `README.md` and recheck the exported duration and audio.
- [ ] Review the final archive exclusion list; in particular, exclude `node_modules/`, `.agents/`, `media/raw*`, `media/narration.wav`, test output, and `.DS_Store`.

## Final release gate

- [ ] Replace the Drive-folder placeholder above with the final URL and test that exact URL anonymously.
- [ ] Enter the correct VIT email, team name, and public Drive URL in the Google Form.
- [ ] Review every form answer, submit the form, and retain the confirmation/response receipt.
- [ ] Only after these checks and confirmed form submission, record the submission as complete.

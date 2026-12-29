# Apsidal V0.8 — public Death Valley weather dashboard

The dashboard is at https://apsidal.space/weather/ and is linked from Apsidal's home and Atmospheric Exploration pages. The existing orbital model, galleries and SSTV project are retained. The public dashboard uses the supplied Revision 4.1 sources and 13-station roster, the original calibrated NPS map, NOAA NWS local/area forecasts, sampled NWS alerts, NWS/USCRN station observations, NPS road status, radar and GOES-West imagery.

## One-time GitHub setup
1. Extract the ZIP. Upload its contents (not the enclosing folder) to the existing Apsidal repository, replacing matching files. Keep your CNAME and existing custom domain.
2. Ensure the hidden directory `.github/workflows/` was uploaded, with `pages.yml` inside. If web upload skips it, in GitHub use Add file > Create new file, name it `.github/workflows/pages.yml`, paste the supplied workflow text, and commit. Also ensure `scripts/`, `weather/`, and `.nojekyll` exist.
3. In repository Settings > Pages, set Source to **GitHub Actions** (instead of Deploy from a branch). The switch may briefly interrupt the site until the first successful deployment. Do not change DNS or your existing custom domain.
4. Open the Actions tab, select **Apsidal Pages and weather**, and click Run workflow on the default branch (main or master). If Actions is disabled, enable it first. Wait for the green deployment check, then open https://apsidal.space/weather/. Check that the snapshot timestamp and individual feed timestamps appear.
5. Optional: in repository Settings > Secrets and variables > Actions, create secret `NPS_API_KEY` for the separate NPS park alerts API (https://www.nps.gov/subjects/developer/get-started.htm). NPS road status does not require this key. Optionally define a repository variable `LOBBY_USER_AGENT` with a contact email, following NWS API guidance. Never place a key in frontend code.

The workflow runs on pushes, manually, and every 15 minutes at :07/:22/:37/:52 UTC, subject to GitHub scheduling delays. It downloads each feed once per run and publishes a new static site artifact. The visitor's browser checks for a new snapshot each minute; Refresh checks immediately. No Odroid or always-running Python server is needed. GitHub may disable scheduled workflows in inactive public repositories after 60 days. Re-enable via Actions if needed. Standard hosted runners are free for public repositories; check account limits if the repository is private.

## Data integrity and operation
- No archived sample weather is published as live. The first page waits for scheduled data.
- Observation times, image publication times, and feed checks are distinct. Observations older than 30 minutes are marked stale/amber; older than 120 minutes red. Old readings are retained when available.
- Road overlays disappear when the NPS feed fails or exceeds 30 minutes since its last successful check. Unmarked roads are unknown.
- NWS alerts cover sampled locations, not all roads. Incomplete or stale coverage never appears as an all-clear. Follow official NWS/NPS links for safety decisions.
- NOAA image retrieval is independently validated. Cached images are retained only when their hash matches; stale imagery is labeled. The original GOES endpoint has had reliability issues.
- Auto-rotation is off by default for normal browsing; enable it to cycle through weather tabs and imagery. Fullscreen is available; mobile layout stacks the panels. The actual dashboard is English; the existing project links are localized.
- GitHub Actions snapshots are not a real-time emergency warning service. The first upstream collection must be verified on GitHub because this development environment cannot reliably access those services.

## Local check
Run `python3 -m unittest discover -s scripts -v` and `node test-app.cjs` / `node test-orbit.cjs`. To view without a live snapshot, run `python3 -m http.server 8000` from the package root and visit http://localhost:8000/weather/. To collect live data from a network permitted to access NOAA/NPS, run `python3 scripts/lobby.py` first.

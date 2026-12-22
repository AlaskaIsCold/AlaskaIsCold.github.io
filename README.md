# APSIDAL | V0.1

A minimalist, black-and-copper personal archive. The seven planets of TRAPPIST-1 provide the navigation. No accounts, analytics, external scripts, build process, framework or server needed.

## Open on your computer

1. Extract the ZIP. Do not open index.html while it is still inside the ZIP.
2. Double-click **index.html** in the extracted folder. Use a recent Chrome, Edge, Firefox or Safari browser.

The website works offline. It also works from a GitHub Pages repository with no build step.

## Interaction

- Drag to change the view; use a mouse wheel or two-finger pinch to zoom.
- Use « / Ⅱ / » to halve speed, pause/play or double speed. At 1×, one real second corresponds to 0.35 simulated days. Speed ranges from 1/16× to 64×.
- Hover over a planet to reveal its page. On mouse hover and keyboard focus, the animation holds briefly to make selection easier; on touch, directly tap a planet. Use the browser back button or the return link to go back.
- Keyboard: Tab through the planet links and playback controls; Enter activates a link; arrow keys rotate; + and − zoom; 0 resets the view. A reduced-motion system preference starts the animation paused.
- Language (EN/DE/日本語) can be changed on the section pages and applies to the landing-page tagline and navigation. The choice is remembered when local browser storage is available.

## Preliminary content mapping

| Planet | Section |
| --- | --- |
| b | About |
| c | Astronomy |
| d | Mission Design |
| e | Radio & Electronics |
| f | Atmospheric Exploration |
| g | Photography |
| h | Project Archive |

These are intentionally editable placeholders, not finalized biographical content. The main title and tagline follow the last design prototype. The language translations are initial drafts.

## Scientific model

The period, semimajor axis, eccentricity components, reference transit time, inclination, radius and mass data in orbit.js come from Agol et al. (2021), Table 2 and the corresponding NASA Exoplanet Archive parameter column. See SOURCES.md for the provenance and limitations. All the orbital paths are in proportion to the published distances. The model computes independent Keplerian ellipses in 3D and projects them using a freely rotatable orthographic camera. Initial phases are derived from the reference transit times and the current date. It is not a numerical N-body ephemeris. Planet marker radii are magnified but retain their relative proportions; the stylized star is not rendered to the same physical scale.

## Publish later using GitHub Pages

1. Create a GitHub repository and upload all the files from this extracted folder to its root (not the enclosing folder). Keep index.html at the root.
2. In repository Settings → Pages, choose deployment from a branch, select your main branch and the root folder, then save.
3. When you have purchased the domain and are ready to publish, configure your custom domain in GitHub Pages settings and update the domain's DNS records according to GitHub's documentation. Verify the domain before pointing DNS. Wait for DNS verification and enable enforced HTTPS when available.

Official instructions: https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site

No CNAME is included so the project can be tested safely before the domain is connected. No repository, domain, or DNS records have been created or modified by this package.

## Files

- index.html: landing and section page structure
- style.css: black/copper layout
- orbit.js: planetary data and orbital calculations
- app.js: camera, navigation, playback and localization
- .nojekyll: disables Jekyll processing for static hosting
- SOURCES.md: scientific provenance and known limitations
- test-orbit.cjs: dependency-free Node test for orbital calculations
- test-app.cjs: dependency-free Node test for application logic using a mocked DOM and canvas (not a rendered browser test)

## Verification

Run the test scripts with Node.js if desired: `node test-orbit.cjs` and `node test-app.cjs`. Both passed during development. The local browser preview could not be opened in the development environment, so actual rendering and physical touchscreen behavior still need to be verified on a real device.

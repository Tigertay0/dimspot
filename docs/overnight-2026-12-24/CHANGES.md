# Overnight pass, December 24, 2026

Bugs, motion and speed for Dimspot. Nothing was deployed: these changes are on `main` and reach the live site when the `Deploy` workflow is next run by hand.

| Pull request | What it does |
|---|---|
| [#38](https://github.com/Tigertay0/dimspot/pull/38) | Fixes report accuracy, stale details and false all-clears on the map |
| [#39](https://github.com/Tigertay0/dimspot/pull/39) | Loads the map library and the sheets after the page, and stops the desktop layout shift |
| [#40](https://github.com/Tigertay0/dimspot/pull/40) | Opens the map without a connection, with old outages marked as old |
| [#41](https://github.com/Tigertay0/dimspot/pull/41) | Rebuilds the homepage's phone and scroll scene |
| [#42](https://github.com/Tigertay0/dimspot/pull/42) | Makes outages stand out on the map and links the list to it |
| The one that adds this page | New link preview image, screenshots and measurements |

The baseline was clean: type check, lint, 180 tests and the Cloudflare build all passed before any change. There are now 217 tests.

## Before and after

| Before | After |
|---|---|
| ![Homepage before](home-before.webp) | ![Homepage after](home-after.webp) |
| ![Router section before](street-before.webp) | ![Router section after](street-after.webp) |
| ![Map before](map-before.webp) | ![Map after](map-after.webp) |

A row pointed at in the list, marked on the map:

![Outage marked from the list](map-pointed.webp)

The map opened without a connection:

![Offline map](map-offline.webp)

The map screenshots use a plain stand-in basemap (land, water and state lines), because the real tile server could not be reached from the machine that did this work.

## Bugs fixed

### Reports and accuracy

| Symptom | Cause | Fix |
|---|---|---|
| On a phone, the address offered for a report was the one 26 m from the pin | The lookup used the center of the screen, but the sheet covers the lower half and the map is padded for it | The lookup uses the same point the pin stands on |
| With location on, the pin was drawn away from the spot it reported | The camera move toward your position cut short the one making room for the sheet | Every camera move carries that room along, and the map settles back under the pin when it rests |
| A pin confirmed in New York was sent as Los Angeles | A slow GPS answer arrived after the pin was confirmed and replaced it | A late answer never moves a confirmed pin |
| Pressing Next quickly kept the address of the previous spot | The lookup for the old position was still the latest answer | Answers for another position are dropped |
| A failed report, confirmation or comment could be sent twice | Failed writes were retried automatically | Writes are sent once, and the error offers to try again |

### False or missing information

| Symptom | Cause | Fix |
|---|---|---|
| "No outages in view" while outages were still loading | An empty list and "no answer yet" looked the same | The heading says "Loading outages" until the server has answered |
| Turning every severity off still showed outages | The last list stays up while the next one loads, and with nothing selected none does | The list on screen is filtered at once, and the heading says that the filters hide everything |
| Unticking the last provider ticked all of them again | An empty provider list also meant "all providers" | "None" and "all" are now kept apart |
| The list stopped at 50 rows without saying so | Silent cut | It says how many more there are and to zoom in |
| A link to an outage hidden by a saved filter left the map on the whole country | The link looked for the outage in the filtered list | It fetches the outage itself and flies there |
| A removed outage said "Could not load" with a retry that could never work | "Not found" was treated as a network error | It says that the outage was not found |
| A failed confirmation could replace the details of the outage opened next | The undo wrote to whatever was open | It only restores its own outage |
| A comment draft followed you to another outage | One text box shared by all | Each outage starts with an empty box |
| Two 404 errors in the console for a network-wide outage | The app asked for the area of something that has no place | It no longer asks |
| Without WebGL: a blank map and no list | The list waited for the map | The list, search and reporting work alone, with an explanation |
| Pressing the location button a second time removed your dot | The map library's own toggle | The button centers on you again |
| Choosing a search result fired another search | The chosen text counted as typing | It no longer does |

| The report progress bar had no name for screen readers, and stacked markers were announced with other words than they show | Missing and mismatched labels | Named to match what is on screen |

### Offline and updates

| Symptom | Cause | Fix |
|---|---|---|
| Offline, `/map` showed "No outages in view" or loaded forever | The page was saved but its outages were not | The last list is kept for 24 hours and shown gray, with its time in the heading and a note |
| Offline, or with the tile server down, the map was flat gray with no outages | The outage layers wait for a basemap | A plain background stands in, outages are drawn on it, and the real map returns by itself |
| Outages did not refresh when the connection came back | The setting that lets the app start offline turns that refresh off | It is turned back on |
| A new version could take over in the middle of a report | The service worker replaced itself at once | It waits, and a small prompt offers to reload |
| Tapping a notification could do nothing | A tab the service worker does not control cannot be sent to the outage | It opens a new tab when it has to |

### Homepage

| Symptom | Cause | Fix |
|---|---|---|
| Half of the page stayed blank if a script failed to load | Headings and the dark section were hidden in the HTML until a script showed them | Everything is visible as sent; a running script sets up the animation |
| The page promised alerts for "home and work" | The app supports one place, your home | The text says home |
| The example history ended on "Today" under a fixed November date | Fixed text | It shows the date |
| The recordings and the link preview showed an old navy version of the app | Recorded before the redesign | The phone is drawn in code to match today's screens, and the preview image is new |

## Visual and motion changes

**Homepage**
- "Is it your router or the whole street?" is a night street that goes dark as you scroll: your house first, then 40 neighbors, each with its report, while the count climbs to 41 and the stars come out. GSAP and ScrollTrigger drive it, moving only transforms and opacity. They are downloaded when the section is near, and only on this page.
- "How it works": on a wide screen the phone stays while the steps scroll past, and its screen changes with them. On a phone the steps are tabs.
- With reduced motion, no script, or a failed download, the finished street is an ordinary section.
- `motion` is no longer used on this page. `/lights-out` keeps `motion` and Lenis unchanged, and GSAP is not used there, so the two never touch the same element or scroll.

**Map**
- Outages can be seen at country zoom: the heat fades to clear amber instead of through gray, and a report confirmed by many neighbors weighs more.
- A warm spot can be pressed. It used to be the only thing on the map with nothing to press.
- Pointing at a row in the list, with the mouse or the keyboard, marks that outage on the map.
- The map fades in over its own land color, new rows slide in a few at a time, the count fades when it changes, the tab bar grows from its middle, and the side panel fades out when it closes.
- Pressed states and visible focus rings on rows, tabs and map buttons.
- All of it stays still with reduced motion.

## Speed

Production builds on the same machine, `main` before this work against the finished work.

First-load size, gzipped:

| Page | JavaScript before | After | CSS before | After |
|---|---|---|---|---|
| `/map` | 530 KB | 197 KB | 25.5 KB | 17.1 KB |
| `/` | 229 KB | 157 KB | 26.9 KB | 18.7 KB |
| `/lights-out` | 271 KB | 249 KB | 25.5 KB | 17.1 KB |

On `/map` the map library still has to be downloaded; it now comes after the page can be read and used. The scroll scene adds GSAP to the homepage only when a reader gets near it.

Lighthouse, median of three runs each, the two versions alternating. "Largest paint" is when the biggest thing on screen appears.

| Page and test | Score | Largest paint | Layout shift | Downloaded |
|---|---|---|---|---|
| `/` phone | 92 to 99 | 3.05 s to 1.06 s | 0 to 0 | 1,421 KB to 346 KB |
| `/` desktop | 100 to 100 | 0.64 s to 0.29 s | 0 to 0 | 919 KB to 346 KB |
| `/map` phone, real slow connection | 39 to 49 | 6.93 s to 4.42 s | 0.069 to 0.069 | 1,015 KB to 969 KB |
| `/map` phone, simulated | 51 to 44 | 4.88 s to 7.17 s | 0.070 to 0.069 | 1,015 KB to 969 KB |
| `/map` desktop | 70 to 86 | 1.04 s to 1.37 s | 0.292 to 0.038 | 1,097 KB to 969 KB |

How to read the map rows:
- **The simulated phone test got worse, and the real slow connection got better.** The simulated test loads the page fast and then calculates what a slow phone would do. It counts the whole map library against the first text on the page. The other test slows the browser down for real and measures. That is closer to what a visitor sees, but both are here.
- **Largest paint on desktop is 0.3 s later**, because the map itself now loads after the rest of the page.
- **The layout shift that is left** comes from the "Demo data" notice, which only shows without a database.
- Scores on `/map` are low in both versions partly because this machine draws the map without a graphics card.

Accessibility and best practices score 100 on both pages, as before.

**Caching.** Hashed scripts and styles were sent with "check again every time". `public/_headers` now lets browsers keep them for a year, and images and icons for a day. Checked with a local Cloudflare assets server, not on the live site.

## Installing the app

Checked: name, icons at both sizes, maskable icons (the mark stays inside the safe zone), start URL, scope, offline page and update path. Fixed: the manifest had no `id` and locked the screen to portrait, the page had no Apple touch icon, and the offline page and update path had the faults listed above.

## Left for the owner

1. **Run the `Deploy` workflow** when you want this live. Nothing was deployed and no migration was added.
2. **After deploying, look at the map with its real tiles.** The heat colors were tuned over a stand-in basemap.
3. **After deploying, check the cache headers**: a file under `/_next/static/` should answer with `max-age=31536000, immutable`.
4. **Not tested**: a real phone, a real push notification, installing on a device, the real address search, and the Postgres path. Everything ran in demo mode in Chromium.
5. `public/landing/footage/minimal/` holds three old still images (173 KB) that nothing uses any more. They were left in place and are never downloaded.
6. `/lights-out` still plays recordings of the old navy app, and its background film is 5.7 MB (2.7 MB on phones). It was left as it is; decide whether that page stays.

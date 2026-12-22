<p align="center">
<a href="https://hot-sauce-3d.vercel.app"><picture><source media="(max-width: 768px)" srcset="./readme/m-label.svg"><img src="./readme/label.svg" width="100%" alt="Sauce Facts, the back label for Hot Sauce 3D: scenes per scroll, lines of TypeScript, things you can play with, tests, browsers tested, commits and 3D model files, plus the ingredients it is built with. Press to try the site."></picture></a>
</p>

**Try it:** [hot-sauce-3d.vercel.app](https://hot-sauce-3d.vercel.app)

# Hot Sauce 3D

A scroll-through 3D website for a bottle of Cholula Original. The bottle stands in front of a huge headline with sauce swirling round it, the cap pops off, peppers fly past, and it ends on a row of bottles in front of a spinning sign.

This is an unofficial design concept. It isn't made by, endorsed by or connected to Cholula or McCormick, and nothing is for sale. The Cholula name and label belong to their owner.

Things you can play with:

- Drag the bottle to turn it, or tap it to give it a shake
- Put the cap back on
- Pick a pepper to bring it to the front
- Slide the heat scale to compare the sauce with other peppers
- Slide the row of bottles

They all work with a mouse, a finger or the arrow keys.

Built with TypeScript, Vite, Three.js and Lenis (for smooth wheel scrolling). The bottle shape is traced from a product photo and the label is unwrapped from it. The peppers, garlic, sauce and lighting are all made in code, so there are no 3D model files to download.

## How it stays smooth

- Every frame is worked out from the scroll position alone, so scrolling back up plays it all in reverse
- Fast graphics cards get real refraction and shadows. Everything else gets lighter shapes and simple glass
- It watches how long frames take, lowers the resolution if a device is struggling, and tries again once things calm down
- Phones get half size pictures and simpler materials, and everything they need starts downloading at once
- Leave a phone alone and it draws half as often, which is easier on the battery
- Nothing is drawn when the 3D is off screen or the tab is hidden
- If the 3D can't start, breaks, or takes over 20 seconds, there's a still picture instead and all the words are still there
- With motion turned off on your device, nothing floats, glides or fades

Add `?tier=high`, `?tier=low` or `?tier=none` to the address to force one version.

<details>
<summary><b>For developers</b>: running it, where things are, tests and the README label</summary>

## Running it

```bash
npm install
npm run dev
```

Then open the address Vite prints (usually http://localhost:5173).

`npm run build` makes the normal version for hosting. `npm run build:single` packs the whole site into one file, `dist-single/index.html`, which opens with a double click.

## Where things are

- `src/config.ts` - start here. One row per scene, plus colours and speed limits
- `src/main.ts` - loads the 3D, runs the one loop everything shares, and handles things going wrong
- `src/three/stage.ts` - puts the scene together and works out each frame
- `src/three/` - the bottle, sauce, peppers, headline, background and studio lights
- `src/ui/` - scrolling, dragging, the phone menu, the things you can play with, and the quality control
- `index.html` and `src/style.css` - the words and layout

## Tests

```bash
npx playwright install   # first time only
npm test
```

They cover loading, scrolling, the menu, keyboard use, small and huge screens, reduced motion, and what happens when the 3D fails. GitHub runs them in Chromium, Firefox and WebKit on every push.
## The label at the top

`npm run readme` redraws the label in `readme/` and recounts its numbers from the code and the git history. Run it after adding scenes or tests so it stays right. The headline font, Holtwood One SC, is packed into the picture so it shows the same everywhere.

</details>

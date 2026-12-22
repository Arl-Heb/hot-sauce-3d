# Hot Sauce 3D

A scroll-through 3D website for a bottle of Cholula Original. The sauce swirls around the bottle, the cap pops off, peppers fly around it, and it ends on a row of bottles in front of a spinning sign.

This is an unofficial design concept. It isn't made by, endorsed by or connected to Cholula or McCormick, and nothing is for sale. The Cholula name and label belong to their owner.

Built with TypeScript, Vite, Three.js and Lenis (for smooth wheel scrolling). The bottle shape is traced from a product photo and the label is unwrapped from it, and the peppers, garlic, sauce and lighting are all made in code, so there are no 3D model files to download. Slower devices get simpler glass and a lower resolution, and there's a still picture if 3D isn't available.

## Running it

```bash
npm install
npm run dev
```

Then open the address Vite prints (usually http://localhost:5173).

`npm run build` makes the normal version for hosting. `npm run build:single` packs the whole site into one file, `dist-single/index.html`, which opens with a double click.

## Where things are

- `src/stage.ts` - the scenes, camera and lighting. The `KEYS` table has one row per scene
- `src/bottle.ts` - the bottle, cap, labels and glass
- `src/props.ts` - peppers, garlic and the sauce
- `src/main.ts` - scrolling, loading and the ingredient and food lists
- `index.html` and `src/style.css` - the text and layout

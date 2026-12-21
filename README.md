# rickbacci.me

Zero-dependency static portfolio. Netlify publishes this repository root with no Jekyll or npm build. See `netlify.toml`.

The original 2016 site is preserved as static HTML, CSS, JavaScript, and images at `/2016/`.

## Local check

Open `index.html`, or run the tests:

```bash
npm ci
npx playwright install --with-deps chromium
npm test
```

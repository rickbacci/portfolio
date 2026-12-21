# rickbacci.me

Zero-dependency static portfolio. Netlify publishes the `public/` directory with no Jekyll or npm build. See `netlify.toml`.

The original 2016 site is preserved as static HTML, CSS, JavaScript, and images at `public/2016/`.

## Local check

```bash
npm ci
npx playwright install --with-deps chromium
npm test
```

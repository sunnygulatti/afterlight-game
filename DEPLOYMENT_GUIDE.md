# Deployment Guide — GitHub Pages

`AFTERLIGHT: The Last Signal` is a pure static web application with no backend, database, or API keys required.

## 1. Install Dependencies
```bash
npm install
```

## 2. Run Locally
```bash
npm run dev
```
Open the local URL printed by Vite (default `http://localhost:5173`).

## 3. Build for Production
```bash
npm run build
```
This runs strict TypeScript type checking (`tsc --noEmit`) followed by `vite build`, outputting the deployable site to `dist/`.

## 4. Preview Production Build Locally
```bash
npm run preview
```

## 5. Create a Public GitHub Repository
1. Go to GitHub and create a new **public** repository named `afterlight-game`.
2. Push your local project:
   ```bash
   git add .
   git commit -m "Initial release: AFTERLIGHT — The Last Signal"
   git branch -M main
   git remote add origin https://github.com/<your-username>/afterlight-game.git
   git push -u origin main
   ```

## 6. Deploy to GitHub Pages (GitHub Actions)
Add `.github/workflows/deploy.yml`:
```yaml
name: Deploy to GitHub Pages
on:
  push:
    branches: [main]
permissions:
  contents: read
  pages: write
  id-token: write
jobs:
  build-and-deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
      - id: deployment
        uses: actions/deploy-pages@v4
```
In your GitHub repository go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.

## 7. Verify the Public URL
After the workflow completes, open `https://<your-username>.github.io/afterlight-game/` and confirm:
- No console errors or 404 assets.
- Main Menu animation and audio unlock on click.
- New Game, Chrono Shift, fragment pickup, Pause, Settings, and refresh persistence work.

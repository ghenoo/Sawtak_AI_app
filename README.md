# Sawtak AI Translator (`sawtak-ai-app`)

Standalone, ultra-fast **React (Vite + TypeScript) + Tailwind CSS** web app for real-time **Arabic Sign Language (ArSL)** recognition, built to embed seamlessly via `<iframe>` inside **`https://sawtak.odoo.com/ai-translator`**.

## Features
- **MediaPipe HandLandmarker (`@mediapipe/tasks-vision`):** Tracks 21 3D hand landmarks on a mirrored canvas with automatic `GPU → CPU` fallback for iframe reliability.
- **Client-Side KNN Classifier (`k=5`):** Normalizes all 21 landmarks relative to the wrist and palm size (63-dim invariant feature vector) and runs distance-weighted classification 100% locally in the browser.
- **Live Translate Tab:** Top predicted sign, confidence bar, configurable hold-to-confirm timer (~1.0s), Sentence Builder (`Space`, `Backspace`, `Clear`, `Copy`), and **Arabic Text-to-Speech** (`window.speechSynthesis`).
- **Quick Train Tab:** 10 starter pills (`السلام عليكم`, `أهلاً وسهلاً`, `شكراً`, `مساعدة`, `نعم`, `لا`, `أ`, `ب`, `ت`, `م`), custom sign input, **Burst Record 15 Samples** (with 2s countdown), **Export / Import JSON**, and automatic loading from **`/pretrained-signs.json`**.
- **Calm Sawtak Aesthetic + Bilingual UI:** Matching Light (`#f8fafc` / `#0d9488`) & Dark (`#0f172a` / `#2dd4bf`) modes + Arabic (RTL) / English (LTR) toggle persisted in `localStorage`.
- **Iframe Ready:** Configured with `Permissions-Policy: camera=*, microphone=*` and `Content-Security-Policy: frame-ancestors *` in `vite.config.ts`, `public/_headers` (Netlify), and `vercel.json` (Vercel).

## Local Development
```bash
cd sawtak-ai-app
npm install
npm run dev
```
Open `http://localhost:5173`.

## Production Build
```bash
npm run build
npm run preview
```

## Training & Updating `public/pretrained-signs.json`
1. Open the **Quick Train** tab, start your camera, and pick each starter sign pill.
2. Click **Burst Record 15 Samples** while performing the sign clearly.
3. Click **Export JSON** to download `pretrained-signs.json`.
4. Replace `public/pretrained-signs.json` with your downloaded file and redeploy — every visitor will automatically load your real recorded dataset!

## Deploying & Embedding in Odoo (`/ai-translator`)
1. Deploy `sawtak-ai-app/` to **Vercel** or **Netlify** (both auto-detect Vite and apply the included iframe/camera headers).
2. Copy the deployed HTTPS URL (e.g., `https://sawtak-ai.vercel.app`).
3. On `https://sawtak.odoo.com/ai-translator`, replace `https://YOUR-SAWTAK-APP-URL.example.com` inside the `Embed Code` block (both the `<iframe>` `src` and the "Open in New Tab" button) — keeping `allow="camera; microphone"`.

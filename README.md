# NEXORA — A New Digital World

A public-registration social and opportunity platform starter. This package includes a responsive React web MVP and a Node/Express + MongoDB API. The API includes registration, login, profile lookup, community posts, likes, and marketplace listings.

## Project structure
- `web/` — React + Vite web app
- `server/` — Express API + MongoDB models/routes
- `mobile/` — Android client implementation notes; native client is the next build phase

## Run locally

### 1. API
```bash
cd server
cp .env.example .env
```
Edit `.env` and set `MONGODB_URI` to your MongoDB Atlas connection string and `JWT_SECRET` to a long random value. Then:
```bash
npm install
npm run dev
```
API health check: `http://localhost:4000/api/health`

### 2. Website
In another terminal:
```bash
cd web
cp .env.example .env
npm install
npm run dev
```
Open the local address Vite prints (normally `http://localhost:5173`).

## Deployment outline
- Deploy `server/` as a Node web service (Render or another Node host); set `MONGODB_URI`, `JWT_SECRET`, `CLIENT_ORIGIN`, and `PORT` in the host environment.
- Deploy `web/` as a static Vite site (Vercel or another static host); build command `npm run build`, output directory `dist`, and set `VITE_API_URL` to the deployed API URL plus `/api`.
- Configure CORS `CLIENT_ORIGIN` to the exact public web origin.
- The Android client will use the same API URL and can be published as an APK after the Expo client is implemented and tested.

## Important status
This is an initial working foundation, not a fully launched production service. AI chat, direct messaging, Academy content, M-Pesa wallet/checkout, moderation workflows, admin controls, email verification, password reset, and the native Android app still need implementation. Do not accept real payments until payment callbacks, reconciliation, and security testing are complete.

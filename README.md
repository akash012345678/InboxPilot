# InboxPilot

AI-Powered Autonomous Email Management Agent.

## Tech Stack

- **Frontend:** React + Vite + Tailwind CSS
- **Backend:** Node.js + Express
- **AI:** Gemini API (planned integration)
- **Email:** Gmail API + OAuth 2.0 (planned integration)
- **Database:** MongoDB (planned integration)

## Project Structure

```text
InboxPilot/
  frontend/               # React + Vite + Tailwind CSS dashboard
    src/
      components/         # Sidebar, Header, DashboardView
      App.jsx
      index.css
      main.jsx
    .env.example
    package.json
    vite.config.js
  backend/                # Modular Express API server
    src/
      config/             # Environment variable loading
      controllers/        # Route controllers
      middleware/         # Not-found & centralized error handling
      routes/             # API route definitions
      app.js
      server.js
    .env.example
    package.json
  .gitignore
  README.md
```

## Environment Setup

Copy the example environment files and fill in your credentials (never commit `.env` files):

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

### Backend Variables (`backend/.env`)

- `PORT` — API server port (default: `5000`)
- `NODE_ENV` — Runtime environment (`development` or `production`)
- `CLIENT_ORIGIN` — Allowed CORS origin for the frontend (default: `http://localhost:5173`)
- `MONGODB_URI` — MongoDB connection string
- `GEMINI_API_KEY` — Google Gemini API key
- `GOOGLE_CLIENT_ID` — Google OAuth 2.0 client ID
- `GOOGLE_CLIENT_SECRET` — Google OAuth 2.0 client secret
- `GOOGLE_REDIRECT_URI` — OAuth 2.0 callback URL

### Frontend Variables (`frontend/.env`)

- `VITE_API_BASE_URL` — Backend API base URL (default: `http://localhost:5000/api`)

## Installation & Startup

### 1. Backend

```bash
cd backend
npm install
npm run dev
```

Health check endpoint: `GET http://localhost:5000/api/health`

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

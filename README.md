# InboxPilot

AI-Powered Autonomous Email Management Agent.

## Tech Stack

- **Frontend:** React + Vite + Tailwind CSS
- **Backend:** Node.js + Express
- **AI:** Google Gemini API (`@google/genai`, default model: `gemini-2.5-flash`)
- **Email:** Gmail API + OAuth 2.0 (planned for next milestone)
- **Database:** MongoDB (planned for next milestone)

## Project Structure

```text
InboxPilot/
  frontend/               # React + Vite + Tailwind CSS dashboard
    src/
      api/                # Backend API client
      components/         # Sidebar, Header, DashboardView, EmailWorkspace
      App.jsx
      index.css
      main.jsx
    .env.example
    package.json
    vite.config.js
  backend/                # Modular Express API server
    src/
      config/             # Environment loading (reads strictly from backend/.env)
      controllers/        # Health and AI route controllers
      middleware/         # Input validation, not-found, centralized error handling
      routes/             # API route definitions
      services/           # Reusable Gemini AI service
      app.js
      server.js
    .env.example
    package.json
  .gitignore
  README.md
```

## Gemini API & Environment Setup

1. Create a Gemini API key in Google AI Studio.
2. Copy the example environment files (never commit `.env` files):

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

3. Set `GEMINI_API_KEY` in `backend/.env`:

```env
PORT=5000
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:5173
GEMINI_API_KEY=your_actual_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
```

4. Set `VITE_API_BASE_URL` in `frontend/.env` (optional, defaults to `http://localhost:5000/api`):

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

## Installation & Startup

### 1. Backend

```bash
cd backend
npm install
npm run dev
```

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

## API Endpoint Documentation

### Health Check

- **GET** `/api/health`
- Returns service status, AI configuration readiness (`aiConfigured` boolean), active model name, and uptime.

### Email Classification

- **POST** `/api/ai/classify`
- **Request Body:**
```json
{
  "subject": "Interview Invitation",
  "body": "We would like to invite you for an interview..."
}
```
- **Response (`200 OK`):**
```json
{
  "category": "Job",
  "priority": "High",
  "requiresReply": true,
  "sentiment": "Positive",
  "reason": "This email contains an interview invitation."
}
```
- **Allowed Categories:** `Job`, `Personal`, `Promotion`, `Important`, `Other`
- **Allowed Priorities:** `High`, `Medium`, `Low`

### Email Summarization

- **POST** `/api/ai/summarize`
- **Request Body:**
```json
{
  "subject": "Email subject",
  "body": "Email content"
}
```
- **Response (`200 OK`):**
```json
{
  "summary": "Short summary of the email.",
  "importantPoints": ["Key point 1"],
  "datesAndDeadlines": ["Friday at 2:00 PM"],
  "requiredActions": ["Confirm attendance"]
}
```

### Smart Reply Generation

- **POST** `/api/ai/generate-reply`
- **Request Body:**
```json
{
  "subject": "Email subject",
  "body": "Original email content",
  "tone": "Professional"
}
```
- **Supported Tones:** `Professional`, `Friendly`, `Formal`, `Concise`
- **Response (`200 OK`):**
```json
{
  "subject": "Re: Email subject",
  "tone": "Professional",
  "draft": "Generated reply draft text..."
}
```
- **Note:** Replies are generated as drafts only and are never sent automatically.

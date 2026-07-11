# Healthcare AI Chatbot Assistant

This is a simple web app for chatting with a healthcare-focused AI assistant. It is built for a beginner-friendly project and helps users ask health-related questions in a clean, easy-to-use chat interface.

If a user asks a non-health question, the bot responds politely with:

*“I’m a healthcare assistant bot, so I can help only with healthcare-related questions.”*

---

## Features

- Chat-style interface with a sidebar and main chat area
- Clean light theme
- Save chat history locally in SQLite
- Keep context inside each conversation
- Filter out non-health questions
- Show a loading indicator while the bot responds

---

## Tech Stack

- Frontend: HTML, CSS, JavaScript
- Backend: Python with Flask
- Database: SQLite
- AI API: Groq API

---

## Project Structure

```text
chatbot/
├── templates/
│   └── index.html
├── static/
│   ├── style.css
│   └── script.js
├── app.py
├── requirements.txt
├── .env
├── .env.example
└── README.md
```

---

## API Routes

| Method | Route | Purpose |
|---|---|---|
| GET | / | Load the web page |
| GET | /api/conversations | View saved conversations |
| POST | /api/conversations | Create a new chat |
| GET | /api/conversations/<id> | Open one conversation |
| DELETE | /api/conversations/<id> | Delete a conversation |
| POST | /api/chat | Send a message and get a response |

---

## Setup

### 1. Install Requirements
Run:

```bash
pip install -r requirements.txt
```

### 2. Add Your API Key
Create a .env file from the example file:

```bash
copy .env.example .env
```

Then add your Groq API key:

```env
GROQ_API_KEY=gsk_your_actual_key_here
```

### 3. Run the App
Start the server with:

```bash
python app.py
```

Open:

👉 http://127.0.0.1:5000

---

## How to Use

1. Click “New Chat” to start a conversation.
2. Ask health-related questions.
3. Try a non-medical question to see the bot refuse politely.
4. Delete a chat from the sidebar if needed.

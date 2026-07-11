import os
import sqlite3
import uuid
from datetime import datetime
import requests
from flask import Flask, request, jsonify, render_template
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
DB_PATH = os.path.join(os.path.dirname(__file__), "chat.db")
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
MODEL = "llama-3.3-70b-versatile"
API_URL = "https://api.groq.com/openai/v1/chat/completions"

# Open SQLite connection
def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

# Database schema setup
def init_db():
    conn = get_db()
    cursor = conn.cursor()
    
    # Drop legacy structures if columns do not match this Flask healthcare version
    try:
        cursor.execute("PRAGMA table_info(messages)")
        cols = [row[1] for row in cursor.fetchall()]
        if cols and "session_id" in cols:
            print("Older Flask schema detected. Rebuilding SQLite tables for V2 schema...")
            cursor.execute("DROP TABLE IF EXISTS messages")
            cursor.execute("DROP TABLE IF EXISTS sessions")
            cursor.execute("DROP TABLE IF EXISTS conversations")
            conn.commit()
    except Exception as e:
        print(f"Database inspection error: {e}")

    # Create tables
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS conversations (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
    """)
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            conversation_id TEXT NOT NULL,
            role TEXT NOT NULL,
            content TEXT NOT NULL,
            timestamp TEXT NOT NULL,
            FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE
        )
    """)
    conn.commit()
    conn.close()

# Obvious medical keywords to bypass API classifier latency
HEALTHCARE_KEYWORDS = {
    "symptom", "doctor", "pain", "hospital", "sick", "headache", "stomach", "cardiac", "dose", 
    "vaccine", "therapy", "medicine", "medical", "clinic", "nurse", "surgery", "diagnose", 
    "treat", "pharmacy", "health", "fever", "cough", "flu", "ache", "wound", "bleed", "heart", 
    "lung", "brain", "liver", "kidney", "blood", "pressure", "cholesterol", "diabetes", 
    "allergy", "infection", "tumor", "cancer", "fracture", "sprain", "anxiety", "depression", 
    "mental", "prescription", "patient", "wellness", "diet", "nutrition", "fitness", 
    "obesity", "anatomy", "vaccination", "illness", "disease", "pill", "tablet", "physician",
    "injury", "trauma", "spasm", "respiratory", "cardio", "digestive", "virus", "bacteria"
}

# Determine if the query is healthcare-related
def is_healthcare_query(query):
    query_lower = query.lower()
    
    # 1. Quick local keyword matching
    for word in HEALTHCARE_KEYWORDS:
        if word in query_lower:
            return True
            
    # 2. Fallback to LLM classification
    if not GROQ_API_KEY:
        # If API key is missing, default to True so we can log messages and check main error handling
        return True
        
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {GROQ_API_KEY}"
    }
    system_prompt = (
        "You are a classifier. Determine if the user query is related to healthcare, medical advice, "
        "symptoms, wellness, drugs, doctor visits, anatomy, mental health, or sickness. Reply strictly "
        "with 'YES' or 'NO'. No other words."
    )
    payload = {
        "model": MODEL,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": query}
        ],
        "temperature": 0.0,
        "max_tokens": 10
    }
    try:
        res = requests.post(API_URL, json=payload, headers=headers, timeout=5)
        if res.status_code == 200:
            answer = res.json()["choices"][0]["message"]["content"].strip().upper()
            return "YES" in answer
        else:
            print(f"Classifier status code error: {res.status_code}")
            return True
    except Exception as e:
        print(f"Classifier error: {e}")
        return True # Default to True on timeout/network issue so we don't block user mistakenly

# Query Groq AI Provider
def call_groq_chatbot(messages_history):
    if not GROQ_API_KEY:
        raise ValueError("GROQ_API_KEY is not configured in your .env file.")

    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {GROQ_API_KEY}"
    }
    system_prompt = (
        "You are a professional healthcare assistant chatbot. Answer the user's healthcare, health, "
        "medical, wellness, or anatomy queries in a helpful, friendly, and simple manner. Explain medical "
        "concepts simply so a beginner can understand. Keep responses concise and safe."
    )
    payload = {
        "model": MODEL,
        "messages": [
            {"role": "system", "content": system_prompt}
        ] + messages_history,
        "temperature": 0.7,
        "max_tokens": 1024
    }
    
    res = requests.post(API_URL, json=payload, headers=headers, timeout=15)
    if res.status_code != 200:
        raise RuntimeError(f"AI Provider error (Status {res.status_code}): {res.text}")
        
    return res.json()["choices"][0]["message"]["content"]


# ---------- ROUTES ----------

@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/conversations", methods=["GET"])
def get_conversations():
    conn = get_db()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM conversations ORDER BY updated_at DESC")
        rows = cursor.fetchall()
        return jsonify([dict(r) for r in rows])
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        conn.close()


@app.route("/api/conversations", methods=["POST"])
def create_conversation():
    conn = get_db()
    try:
        cursor = conn.cursor()
        conv_id = str(uuid.uuid4())
        title = "New Chat"
        now_str = datetime.utcnow().isoformat()
        
        cursor.execute(
            "INSERT INTO conversations (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)",
            (conv_id, title, now_str, now_str)
        )
        conn.commit()
        return jsonify({"id": conv_id, "title": title, "created_at": now_str, "updated_at": now_str}), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        conn.close()


@app.route("/api/conversations/<conv_id>", methods=["GET"])
def get_conversation_details(conv_id):
    conn = get_db()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM conversations WHERE id = ?", (conv_id,))
        conv = cursor.fetchone()
        if not conv:
            return jsonify({"error": "Conversation not found"}), 404
            
        cursor.execute(
            "SELECT id, role, content, timestamp FROM messages WHERE conversation_id = ? ORDER BY id ASC",
            (conv_id,)
        )
        rows = cursor.fetchall()
        messages = [dict(r) for r in rows]
        
        res_data = dict(conv)
        res_data["messages"] = messages
        return jsonify(res_data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        conn.close()


@app.route("/api/conversations/<conv_id>", methods=["DELETE"])
def delete_conversation(conv_id):
    conn = get_db()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM conversations WHERE id = ?", (conv_id,))
        conv = cursor.fetchone()
        if not conv:
            return jsonify({"error": "Conversation not found"}), 404
            
        cursor.execute("DELETE FROM messages WHERE conversation_id = ?", (conv_id,))
        cursor.execute("DELETE FROM conversations WHERE id = ?", (conv_id,))
        conn.commit()
        return jsonify({"success": True, "message": "Conversation deleted successfully"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        conn.close()


@app.route("/api/conversations/<conv_id>", methods=["PATCH"])
def rename_conversation(conv_id):
    data = request.get_json() or {}
    new_title = data.get("title", "").strip()
    if not new_title:
        return jsonify({"error": "Title is required"}), 400
        
    conn = get_db()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM conversations WHERE id = ?", (conv_id,))
        conv = cursor.fetchone()
        if not conv:
            return jsonify({"error": "Conversation not found"}), 404
            
        now_str = datetime.utcnow().isoformat()
        cursor.execute(
            "UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?",
            (new_title, now_str, conv_id)
        )
        conn.commit()
        return jsonify({"id": conv_id, "title": new_title, "updated_at": now_str})
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        conn.close()



@app.route("/api/chat", methods=["POST"])
def chat():
    data = request.get_json() or {}
    message = (data.get("message") or "").strip()
    conversation_id = data.get("conversation_id")
    
    if not message:
        return jsonify({"error": "Message content is required"}), 400
    if not conversation_id:
        return jsonify({"error": "Conversation ID is required"}), 400

    conn = get_db()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM conversations WHERE id = ?", (conversation_id,))
        conv = cursor.fetchone()
        if not conv:
            return jsonify({"error": "Conversation not found"}), 404
            
        now_str = datetime.utcnow().isoformat()
        
        # Check classification
        is_health = is_healthcare_query(message)
        
        if not is_health:
            refusal = "I’m a healthcare assistant bot, so I can help only with healthcare-related questions."
            
            # Save user message & refusal response in DB
            cursor.execute(
                "INSERT INTO messages (conversation_id, role, content, timestamp) VALUES (?, ?, ?, ?)",
                (conversation_id, "user", message, now_str)
            )
            cursor.execute(
                "INSERT INTO messages (conversation_id, role, content, timestamp) VALUES (?, ?, ?, ?)",
                (conversation_id, "assistant", refusal, now_str)
            )
            cursor.execute(
                "UPDATE conversations SET updated_at = ? WHERE id = ?",
                (now_str, conversation_id)
            )
            conn.commit()
            return jsonify({"reply": refusal})

        # Save user message to database
        cursor.execute(
            "INSERT INTO messages (conversation_id, role, content, timestamp) VALUES (?, ?, ?, ?)",
            (conversation_id, "user", message, now_str)
        )
        conn.commit()
        
        # Fetch conversation history context
        cursor.execute(
            "SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY id ASC",
            (conversation_id,)
        )
        msg_rows = cursor.fetchall()
        history = [{"role": row["role"], "content": row["content"]} for row in msg_rows]
        
        # Call AI API
        try:
            bot_reply = call_groq_chatbot(history)
        except Exception as ai_err:
            return jsonify({"error": str(ai_err)}), 503
            
        reply_time = datetime.utcnow().isoformat()
        
        # Save assistant message to database
        cursor.execute(
            "INSERT INTO messages (conversation_id, role, content, timestamp) VALUES (?, ?, ?, ?)",
            (conversation_id, "assistant", bot_reply, reply_time)
        )
        
        # Auto-update Title if it is default "New Chat"
        if conv["title"] == "New Chat":
            clean_title = message.split("\n")[0].strip()
            if len(clean_title) > 30:
                clean_title = clean_title[:30] + "..."
            cursor.execute(
                "UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?",
                (clean_title, reply_time, conversation_id)
            )
        else:
            cursor.execute(
                "UPDATE conversations SET updated_at = ? WHERE id = ?",
                (reply_time, conversation_id)
            )
            
        conn.commit()
        return jsonify({"reply": bot_reply})
    except Exception as e:
        print(f"Error handling /api/chat: {e}")
        return jsonify({"error": "An internal error occurred."}), 500
    finally:
        conn.close()


if __name__ == "__main__":
    init_db()
    # Run server locally on port 5000
    app.run(debug=True, port=5000)

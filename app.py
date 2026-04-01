from flask import Flask, render_template, request, jsonify
from google import genai
import os
import PyPDF2
import numpy as np

app = Flask(__name__)

# Re-use the provided API key inside or set securely via ENV.
api_key = os.environ.get("GEMINI_API_KEY", "AIzaSyAkINUuXoXKPORo4GJvjtAVcrCnKOMGOoc")
client = genai.Client(api_key=api_key)

# In-memory knowledge base for simple RAG
KNOWLEDGE_BASE = {
    "chunks": [],
    "embeddings": None
}

def chunk_text(text, chunk_size=1000, overlap=100):
    chunks = []
    start = 0
    while start < len(text):
        end = start + chunk_size
        chunks.append(text[start:end])
        start = end - overlap
    return chunks

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/upload", methods=["POST"])
def upload_pdf():
    if "pdf" not in request.files:
        return jsonify({"error": "No file uploaded"}), 400
        
    file = request.files["pdf"]
    if file.filename == "":
        return jsonify({"error": "No selected file"}), 400

    try:
        # Extract Text
        reader = PyPDF2.PdfReader(file)
        full_text = ""
        for page in reader.pages:
            extracted = page.extract_text()
            if extracted:
                full_text += extracted + "\n"

        if not full_text.strip():
            return jsonify({"error": "PDF is empty or could not be read."}), 400

        # Chunk the text
        chunks = chunk_text(full_text)
        KNOWLEDGE_BASE["chunks"] = chunks
        
        # Get embeddings using Google GenAI
        response = client.models.embed_content(
            model='text-embedding-004',
            contents=chunks
        )
        
        # Gather embedding vectors inside a numpy array
        embeddings = [emb.values for emb in response.embeddings]
        KNOWLEDGE_BASE["embeddings"] = np.array(embeddings)
        
        return jsonify({"success": True, "message": f"PDF processed into {len(chunks)} chunks."})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/chat", methods=["POST"])
def chat():
    data = request.json
    user_message = data.get("message")
    
    if not user_message:
        return jsonify({"error": "No message provided"}), 400

    try:
        # If we have uploaded PDF knowledge base, retrieve context
        context = ""
        if KNOWLEDGE_BASE["embeddings"] is not None and len(KNOWLEDGE_BASE["chunks"]) > 0:
            # Embed the user query
            user_emb_resp = client.models.embed_content(
                model='text-embedding-004',
                contents=user_message
            )
            user_vec = np.array(user_emb_resp.embeddings[0].values)
            
            docs_vectors = KNOWLEDGE_BASE["embeddings"]
            
            # Compute cosine similarities
            dot_products = np.dot(docs_vectors, user_vec)
            doc_norms = np.linalg.norm(docs_vectors, axis=1)
            query_norm = np.linalg.norm(user_vec)
            similarities = dot_products / (doc_norms * query_norm)
            
            # Get top indices (up to 3)
            top_k = min(3, len(similarities))
            top_indices = np.argsort(similarities)[::-1][:top_k]
            
            retrieved_chunks = [KNOWLEDGE_BASE["chunks"][i] for i in top_indices]
            context = "Context from uploaded document:\n\n" + "\n\n---\n\n".join(retrieved_chunks) + "\n\n"
        
        # Build prompt: incorporate context if available
        if context:
            prompt = f"{context}Based strictly on the above context, please answer the user's question. Question: {user_message}"
        else:
            prompt = user_message

        # Generate final response
        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=prompt,
        )
        return jsonify({"response": response.text})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == "__main__":
    app.run(debug=True, port=5000)

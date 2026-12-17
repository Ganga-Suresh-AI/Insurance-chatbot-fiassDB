import os
import time

from flask import Flask, jsonify, render_template, request
from pypdf import PdfReader
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_ollama import OllamaEmbeddings, ChatOllama
from langchain_community.vectorstores import FAISS
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser

app = Flask(__name__)

start = time.time()
docs = []
pdf_folder = "pdfs"

if not os.path.exists(pdf_folder):
    os.makedirs(pdf_folder)

for file in os.listdir(pdf_folder):
    if file.lower().endswith(".pdf"):
        print("Reading:", file)

        for i, page in enumerate(PdfReader(os.path.join(pdf_folder, file)).pages):
            text = page.extract_text() or ""

            if text.strip():
                docs.append(Document(
                    page_content=text,
                    metadata={"source": file, "page": i + 1}
                ))

if docs:
    print("Pages loaded:", len(docs))

    splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=50)
    chunks = splitter.split_documents(docs)
    print("Chunks:", len(chunks))

    embeddings = OllamaEmbeddings(model="nomic-embed-text")

    if os.path.isdir("faiss_db"):
        db = FAISS.load_local(
            "faiss_db",
            embeddings,
            allow_dangerous_deserialization=True
        )
        print("Loaded existing FAISS index:", db.index.ntotal)
    else:
        db = FAISS.from_documents(chunks, embeddings)
        db.save_local("faiss_db")
        print("Created FAISS index:", db.index.ntotal)

    retriever = db.as_retriever(search_kwargs={"k": 4})

    llm = ChatOllama(model="llama3.2", temperature=0)

    prompt = ChatPromptTemplate.from_template("""
You are a helpful insurance assistant.
Answer ONLY using the context below.
If the answer is not in the context, say "I don't know".

Context:
{context}

Question: {question}
""")

    chain = prompt | llm | StrOutputParser()
else:
    retriever = None
    chain = None
    print("No PDF content found. Add a PDF to the pdfs folder.")


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/chat", methods=["POST"])
def chat():
    data = request.get_json(silent=True) or {}
    question = str(data.get("message", "")).strip()

    if not question:
        return jsonify({"error": "Please enter a question."}), 400

    if retriever is None or chain is None:
        return jsonify({
            "answer": "I don't know yet. Please add insurance documents to the pdfs folder.",
            "sources": []
        })

    try:
        retrieved_docs = retriever.invoke(question)
        context = "\n\n".join(d.page_content for d in retrieved_docs)
        answer = chain.invoke({"context": context, "question": question})
        sources = [
            {
                "source": d.metadata.get("source", "Unknown"),
                "page": d.metadata.get("page", "-")
            }
            for d in retrieved_docs
        ]

        return jsonify({"answer": answer, "sources": sources})
    except Exception as error:
        return jsonify({"error": f"Unable to generate a response: {error}"}), 500


@app.route("/api/status")
def status():
    return jsonify({
        "ready": retriever is not None,
        "documents": len(docs),
        "chunks_in_database": db.index.ntotal if docs else 0
    })


if __name__ == "__main__":
    print(f"Insurance assistant ready in {time.time() - start:.0f} seconds")
    app.run(host="0.0.0.0", port=5000, debug=True)
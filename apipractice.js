const express = require('express');
const app = express();
const dotenv = require('dotenv')
const mongoose = require('mongoose')
const loginRoute = require('./Routes/loginRoute')
const apiModel = require('./SchemaModel/apimodel')
const path = require("path");
const Fact = require('./SchemaModel/factModel')
const multer = require('multer')
const Chunk = require('./SchemaModel/chunkModel')
const { PDFParse } = require('pdf-parse')
const Task = require('./SchemaModel/taskModel')

dotenv.config()
app.use(express.json())
app.use('/css', express.static(path.join(__dirname, 'css')));

mongoose.connect(process.env.mongo_uri)
.then(() => {
  console.log('MongoDB is connected')
})
.catch((e) => {
  console.log('Error in connting MongoDB' , e.message)
})

app.get("/api/ask", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "api.html"));
});

app.get('/login',(req,res) => {
  return res.sendFile(path.join(__dirname,'public','login.html'))
})
app.use(express.static("public"));

async function askGemini(contents, facts = [], user = '', context = '', retries = 3) {
    const instruction =
    "You are a helpful assistant. Keep answers clear and concise." +
    (user ? "\nThe user's name is " + user + ". Use it when it helps, and use it if they ask what their name is." : "") +
    (facts.length ? "\n\nKnown facts about the user:\n- " + facts.join("\n- ") : "") +
    (context
      ? "\n\nExcerpts from the user's uploaded documents:\n" + context +
        "\n\nIf the excerpts answer the question, answer from them. " +
        "If they do not cover the question, say the documents do not cover it " +
        "before giving any general answer, and make clear that part is not from the documents."
      : "");
  for (let i = 0; i < retries; i++) {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.API_KEY
        },
                body: JSON.stringify({
                contents,
                systemInstruction: { parts: [{ text: instruction }] }
              })
      }
    );

    const data = await response.json();

    if (response.ok) {
      console.log(data);
      return data.candidates[0].content.parts[0].text; 
    }

    //if (response.status === 429) {
    //  throw new Error("Daily Gemini limit reached. Try again later.");
    //}

    console.log(`Attempt ${i + 1} failed: ${data.error?.message}. Retrying...`);
    await new Promise(r => setTimeout(r, 2000)); // wait 2 seconds before retry
  }

    throw new Error("Gemini is busy. Please try again in a moment.");
}

//app.get("/api/ask",async (req,res) => {
//    
//    const prompt = req.query.text;   // reads ?text=... from the URL
//    
//    if (!prompt) {
//        return res.status(400).send("Please type something first.");
//    }
//
//    try {
//        const answer = await askGemini(prompt);
//        
//        res.send(answer);
//    } catch (err) {
//        res.status(500).send("Something went wrong: " + err.message);
//    }
//})

async function extractFacts(text, knownFacts) {
  const prompt =
    "Extract lasting facts the user directly stated about themselves in the message below " +
    "(name, job, skills, preferences, goals). Ignore questions, one-off requests and anything " +
    "you would have to guess. Never include passwords, card or ID numbers, or health details. " +
    "Do not repeat facts already known.\n" +
    "Reply with ONLY a JSON array of short strings, or [] if there are none.\n\n" +
    "Already known:\n" + (knownFacts.join("\n") || "none") + "\n\nMessage: " + text;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": process.env.API_KEY
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json" }
      })
    }
  );

  const data = await response.json();
    if (!response.ok) {
      console.log("Fact extraction skipped:", data.error?.message);
      return [];
    }

  try {
    const facts = JSON.parse(data.candidates[0].content.parts[0].text);
        console.log("Extracted:", facts);
    return Array.isArray(facts) ? facts.filter(f => typeof f === "string") : [];
  } catch {
    return [];
  }
}

// Saves new facts for this user. Errors are caught so the chat never breaks.
async function  saveFacts (user, text, knownFacts) {
  try {
    const found = await extractFacts(text, knownFacts);
    for (const fact of found) {
      const exists = await Fact.findOne({ user, text: fact });
      if (!exists) await Fact.create({ user, text: fact });
    }
  } catch (e) {
    console.log("Fact extraction failed:", e.message);
  }
}

function chunkText(text,size = 200,overlap = 40){
    const words = text.split(/\s+/).filter(Boolean)
    const chunks = []

    for(let i = 0; i < words.length; i += size - overlap ){
      chunks.push(words.slice(i, i+size).join(' '))
      if(i+ size >= words.length){
        break;
      }
    }
    return chunks
}

async function embedTexts(texts) {
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:batchEmbedContents",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": process.env.API_KEY
      },
      body: JSON.stringify({
        requests: texts.map(t => ({
          model: "models/gemini-embedding-001",
          content: { parts: [{ text: t }] }
        }))
      })
    }
  );

  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || "Embedding failed");

  return data.embeddings.map(e => e.values);
}

function cosine(a, b) {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

const MIN_SCORE = 0.5;

async function findRelevantChunks(user, question, k = 3) {
  const [questionVector] = await embedTexts([question]);
  const chunks = await Chunk.find({ user });

  const scored = chunks
    .map(c => ({ source: c.source, text: c.text, score: cosine(questionVector, c.embedding) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);

  console.log("Top chunk scores:", scored.map(c => c.score.toFixed(3) + " " + c.source));
  return scored.filter(c => c.score >= MIN_SCORE);
}

async function extractText(file) {
  const isPdf = file.mimetype === "application/pdf" || file.originalname.toLowerCase().endsWith(".pdf");
  if (!isPdf) return file.buffer.toString("utf-8");

  const parser = new PDFParse({ data: new Uint8Array(file.buffer) });
  try {
    const result = await parser.getText();
    console.log("PDF text length:", result.text.length, "| starts with:", JSON.stringify(result.text.slice(0, 80)));
    return result.text.replace(/^-- \d+ of \d+ --$/gm, "");   // drop page markers if the library adds them
  } finally {
    await parser.destroy();
  }
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }
})

function uploadFile(req, res, next) {
  upload.single("file")(req, res, (err) => {
    if (err) {
      return res.status(400).send(
        err.code === "LIMIT_FILE_SIZE" ? "File is over 2 MB." : "Upload failed: " + err.message
      );
    }
    next();
  });
}

app.use('/auth',loginRoute)

app.post("/api/ask", async (req, res) => {
    const { user, text } = req.body;

    if (!user || !text) {
        return res.status(400).send("user and text are required.");
    }

    try {
        const history = await apiModel.find({ user }).sort({ _id: -1 }).limit(10);
        const contents = history.reverse().map(m => ({
            role: m.role,
            parts: [{ text: m.text }]
        }));

        while (contents.length > 0 && contents[0].role === "model") {
            contents.shift();
        }

        contents.push({ role: "user", parts: [{ text }] });
        const facts = await Fact.find({ user });
        const factTexts = facts.map(f => f.text);
        console.log("Facts found for", user, ":", factTexts);
        let used = [];
        let searched = false;
        if (await Chunk.exists({ user })) {
            try {
                used = await findRelevantChunks(user, text);
                searched = true;
            } catch (e) {
                console.log("Document search skipped:", e.message);
            }
        }
        const context = used.length
            ? used.map((c, i) => "[" + (i + 1) + "] (" + c.source + ") " + c.text).join("\n\n")
            : (searched ? "(No part of the user's documents matched this question.)" : "");

        const answer = await askGemini(contents, factTexts, user, context);

        await apiModel.insertMany([
            { user, role: "user", text },
            { user, role: "model", text: answer }
        ]);

        const sources = [...new Set(used.map(c => c.source))];
        res.send(sources.length ? answer + "\n\nSources: " + sources.join(", ") : answer);

        // no await: runs after the reply is sent
        if (!text.trim().endsWith("?")) saveFacts(user, text, factTexts);
    } catch (err) {
        console.log("Error in /api/ask:", err.message);
        res.status(500).send("Something went wrong: " + err.message);
    }
})

app.post("/api/upload", uploadFile, async (req, res) => {
    const { user } = req.body;

    if (!user || !req.file) {
        return res.status(400).send("user and file are required.");
    }

        try {
        const source = req.file.originalname;
        const name = source.toLowerCase();

        if (!name.endsWith(".txt") && !name.endsWith(".pdf")) {
            return res.status(400).send("Only .txt and .pdf files are supported.");
        }

        const text = await extractText(req.file);
        const chunks = chunkText(text);

        if (chunks.length === 0) {
            return res.status(400).send("No readable text found. A scanned PDF (just images) can't be read.");
        }

        const vectors = await embedTexts(chunks);

        await Chunk.deleteMany({ user, source });
        await Chunk.insertMany(
            chunks.map((c, i) => ({ user, source, text: c, embedding: vectors[i] }))
        );

        res.send("Saved " + source + ": " + chunks.length + " chunks");
    } 
    catch (err) {
        console.log("Error in /api/upload:", err.message);
        res.status(500).send("Upload failed: " + err.message);
    }
});

app.get("/api/documents", async (req, res) => {
    const { user } = req.query;
    if (!user) return res.status(400).send("user is required.");

    const docs = await Chunk.aggregate([
        { $match: { user } },
        { $group: { _id: "$source", chunks: { $sum: 1 }, uploaded: { $max: "$createdAt" } } },
        { $sort: { uploaded: -1 } }
    ]);
    res.json(docs.map(d => ({ name: d._id, chunks: d.chunks })));
});

app.delete("/api/documents", async (req, res) => {
    const { user, name } = req.query;
    if (!user || !name) return res.status(400).send("user and name are required.");

    const result = await Chunk.deleteMany({ user, source: name });
    res.send("Removed " + name + " (" + result.deletedCount + " chunks)");
});

app.listen(3000 , () => {
    console.log("Backend running on http://localhost:3000")
})
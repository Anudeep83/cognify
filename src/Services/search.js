// Document search for the assistant.
// Pipeline: vector search + keyword search -> merge the two rankings -> remove duplicate passages
//           -> ask a judge which passages are really relevant -> return only those.
// This file has no network or database code, so every step can be tested on its own.

const STOP = new Set((
  "a an the and or but if then so of to in on at by for with from as is are was were be been being it its this that these those " +
  "i me my mine you your yours we our they them their he she his her what which who whom whose how why when where can could " +
  "should would will shall do does did done have has had not no yes about into over under than also any all some more most " +
  "tell show give find get list please"
).split(/\s+/));

function tokenize(text) {
  return (String(text).toLowerCase().match(/[a-z0-9][a-z0-9.+#_-]*/g) || [])
    .map(t => t.replace(/[.\-_]+$/, ""))          // "redis." -> "redis"
    .filter(t => t.length >= 2 && !STOP.has(t));
}

function cosine(a, b) {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const d = Math.sqrt(normA) * Math.sqrt(normB);
  return d === 0 ? 0 : dot / d;
}

// BM25: the standard keyword-ranking formula. Words that are rare across the documents count more.
function bm25Rank(queryTokens, docsTokens, k1 = 1.5, b = 0.75) {
  const N = docsTokens.length;
  if (!N || !queryTokens.length) return [];

  const avgLen = docsTokens.reduce((sum, d) => sum + d.length, 0) / N || 1;
  const docFreq = new Map();
  for (const doc of docsTokens) {
    for (const t of new Set(doc)) docFreq.set(t, (docFreq.get(t) || 0) + 1);
  }

  const wanted = [...new Set(queryTokens)];
  const ranked = [];

  docsTokens.forEach((doc, index) => {
    const tf = new Map();
    for (const t of doc) tf.set(t, (tf.get(t) || 0) + 1);

    let score = 0;
    for (const t of wanted) {
      const n = docFreq.get(t) || 0;
      const f = tf.get(t) || 0;
      if (!n || !f) continue;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      score += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * doc.length / avgLen));
    }
    if (score > 0) ranked.push({ index, score });
  });

  return ranked.sort((x, y) => y.score - x.score);
}

// Reciprocal rank fusion: a passage near the top of either list rises, one near the top of both rises most.
function fuse(rankings, k = 60) {
  const scores = new Map();
  for (const list of rankings) {
    list.forEach((idx, r) => scores.set(idx, (scores.get(idx) || 0) + 1 / (k + r + 1)));
  }
  return [...scores.entries()].sort((x, y) => y[1] - x[1]).map(([idx]) => idx);
}

// The same passage can sit in two files (for example notes.txt and a PDF of it). Keep one, remember both names.
function dedupe(items) {
  const seen = new Map();
  const out = [];
  for (const item of items) {
    const key = item.text.toLowerCase().replace(/\s+/g, " ").trim();
    if (seen.has(key)) {
      const first = seen.get(key);
      if (!first.sources.includes(item.source)) first.sources.push(item.source);
      continue;
    }
    const entry = { ...item, sources: [item.source] };
    seen.set(key, entry);
    out.push(entry);
  }
  return out;
}

// chunks:      [{ text, source, embedding }]
// queryVector: the embedding of the query
// judge:       async (query, [text]) => [0..3 per passage], or null to skip the judge
async function hybridSearch({ query, chunks, queryVector, judge, candidates = 8, toJudge = 6, keep = 4, minJudgeScore = 2 }) {
  if (!chunks.length) {
    return { results: [], judged: false, note: "The user has no uploaded documents." };
  }

  // 1. vector ranking (meaning)
  const vec = chunks.map(c => cosine(queryVector, c.embedding));
  const vectorRank = vec.map((v, i) => i).sort((x, y) => vec[y] - vec[x]).slice(0, candidates);

  // 2. keyword ranking (exact words)
  const keywordRank = bm25Rank(tokenize(query), chunks.map(c => tokenize(c.text)))
    .slice(0, candidates)
    .map(r => r.index);
  const keywordSet = new Set(keywordRank);

  // 3. merge, then drop duplicate passages
  const order = fuse([vectorRank, keywordRank]).slice(0, candidates);
  const items = dedupe(order.map(i => ({
    text: chunks[i].text,
    source: chunks[i].source,
    vector: vec[i],
    keyword: keywordSet.has(i)
  }))).slice(0, toJudge);

  // 4. relevance judgement, with a safe fallback when the judge is unavailable
  let scores = null;
  if (judge) {
    try {
      scores = await judge(query, items.map(p => p.text));
    } catch (e) {
      console.log("Relevance judge unavailable, using scores only:", e.message);
    }
  }

  let kept;
  if (scores) {
    kept = items
      .map((p, i) => ({ ...p, relevance: scores[i] }))
      .filter(p => p.relevance >= minJudgeScore);
  } else {
    kept = items
      .filter(p => p.vector >= 0.6 || p.keyword)
      .map(p => ({ ...p, relevance: null }));
  }

  kept.sort((x, y) => (y.relevance ?? 0) - (x.relevance ?? 0) || y.vector - x.vector);

  return {
    judged: Boolean(scores),
    results: kept.slice(0, keep).map(p => ({
      source: p.sources.join(", "),
      sources: p.sources,
      relevance: p.relevance,
      text: p.text
    })),
    note: kept.length ? undefined : "No relevant passages found in the user's documents."
  };
}

module.exports = { tokenize, cosine, bm25Rank, fuse, dedupe, hybridSearch };
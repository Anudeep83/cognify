async function askGemini(contents, retries = 3) {
  for (let i = 0; i < retries; i++) {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.API_KEY,
        },
        body: JSON.stringify({ contents }),
      }
    );

    const data = await response.json();

    if (response.ok) {
      console.log("Tokens used:", data.usageMetadata);
      return data.candidates[0].content.parts[0].text;
    }

    console.log(`Attempt ${i + 1} failed: ${data.error?.message}`);

    // Retry only for rate-limit / server errors. Other errors won't fix themselves.
    if (![429, 500, 503].includes(response.status)) {
      throw new Error(data.error?.message || "Gemini request failed");
    }

    await new Promise((r) => setTimeout(r, 2000));
  }

  // Point 8: throw, so the route's catch can send a proper error
  throw new Error("Gemini is busy. Please try again in a moment.");
}

module.exports = askGemini;







//async function askGemini(prompt,retries = 3) {
//  for (let i = 0; i < retries; i++) {
//    const response = await fetch(
//      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent`,
//      {
//        method: "POST",
//        headers: {
//          "Content-Type": "application/json",
//          "x-goog-api-key": process.env.API_KEY
//        },
//        body: JSON.stringify({
//          contents: 
//            [{ parts: [{ text: prompt }] }]
//          
//        })
//      }
//    );
//
//    const data = await response.json();
//
//    if (response.ok) {
//      console.log(data);
//      return data.candidates[0].content.parts[0].text; 
//    }
//
//    console.log(`Attempt ${i + 1} failed: ${data.error?.message}. Retrying...`);
//    await new Promise(r => setTimeout(r, 2000)); // wait 2 seconds before retry
//  }
//
//  console.log("All retries failed.");
//}
//
//module.exports = askGemini
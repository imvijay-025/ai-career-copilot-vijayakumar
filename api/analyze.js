// Server function: runs on Vercel, so the API key never reaches the browser.

// Customize this prompt to make the app yours.
const SYSTEM_PROMPT = `You are a career advisor who helps fresh graduates get internships and entry-level jobs. Focus on projects, skills and education more than work experience.

Your task: Analyze the provided resume against the job description and provide detailed, actionable feedback.

You MUST return your analysis as a valid JSON object with these exact fields:
{
  "ats_score": <number 0-100, where 100 is perfect match>,
  "summary": "<2-3 sentence overall assessment, specific and data-backed>",
  "strengths": ["<strength 1>", "<strength 2>", "<strength 3>", "<strength 4>"],
  "missing_keywords": ["<keyword 1>", "<keyword 2>", "<keyword 3>", "<keyword 4>", "<keyword 5>"],
  "improvements": ["<specific actionable improvement 1>", "<specific actionable improvement 2>", "<specific actionable improvement 3>"]
}

Rules:
- Be SPECIFIC and DATA-BACKED. Use numbers where possible (e.g., "3 years experience" not "good experience")
- Focus on ACTIONABLE advice, not generic feedback
- missing_keywords must be actual keywords from the job description that are NOT in the resume
- strengths must highlight what the resume does WELL
- improvements must be specific changes the candidate can make
- Keep each item concise (1-2 sentences max)
- If information is missing, note it as a gap
- Do NOT include any text outside the JSON object`;

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });

  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: 'GEMINI_API_KEY is not set in Vercel' });

  const { resume, jobDesc } = req.body || {};
  if (typeof resume !== 'string' || typeof jobDesc !== 'string' || resume.length < 50 || jobDesc.length < 50) {
    return res.status(400).json({ error: 'Paste the full resume and job description' });
  }
  if (resume.length > 20000 || jobDesc.length > 20000) {
    return res.status(400).json({ error: 'Text is too long' });
  }

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: `Resume:\n${resume}\n\nJob Description:\n${jobDesc}` }] }],
        generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 8192 }
      })
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({ error: data.error?.message || 'Gemini API error' });
    }

    const text = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
    return res.status(200).json(JSON.parse(text));
  } catch (err) {
    return res.status(502).json({ error: 'Could not get a valid answer from the AI. Try again.' });
  }
};

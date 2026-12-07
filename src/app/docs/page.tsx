export default function Docs() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold">API documentation</h1>
      <p className="mt-2 text-slate-600">
        RentLLM exposes an OpenAI-compatible API. Use any OpenAI SDK or plain HTTP.
      </p>

      <h2 className="mt-8 text-lg font-semibold">Authentication</h2>
      <p className="mt-2 text-sm text-slate-600">
        Pass your API key as a Bearer token in the Authorization header.
      </p>
      <pre className="mt-3 rounded-lg border border-slate-800 bg-[#0f172a] p-4 text-sm overflow-x-auto text-slate-300">
{`Authorization: Bearer YOUR_API_KEY`}
      </pre>

      <h2 className="mt-8 text-lg font-semibold">Models</h2>
      <p className="mt-2 text-sm text-slate-600">
        One model. Pass an id in the <code className="text-amber-600">model</code> field.
      </p>
      <pre className="mt-3 rounded-lg border border-slate-800 bg-[#0f172a] p-4 text-sm overflow-x-auto text-slate-300">
{`model="sensei"   sensei (qwen4-35b)
  262k context  $0.10 in / $0.20 out per 1M
  Apache 2.0 licensed`}
      </pre>
      <p className="mt-2 text-sm text-slate-500">
        Legacy model ids (qwen4-35b-a3b-ud-q4_k_xl, qwen3.8-flash-next-ud-q4_k_xl, sensei-qwen3.8-flash, bonsai-2-27b
        and other engine aliases) are still accepted and map to sensei.
        Rates are a reference for comparison with per-token APIs; Broomy plans are flat monthly.
      </p>
      <p className="mt-2 text-sm text-slate-500">
        Included with Pro: unlimited speech-to-text transcription (WhisperX) — speakr.laserraptor.eu.
      </p>

      <h2 className="mt-8 text-lg font-semibold">List models</h2>
      <pre className="mt-3 rounded-lg border border-slate-800 bg-[#0f172a] p-4 text-sm overflow-x-auto text-slate-300">
{`curl https://broomy.laserraptor.eu/api/v1/models \\
  -H "Authorization: Bearer YOUR_API_KEY"`}
      </pre>

      <h2 className="mt-8 text-lg font-semibold">Chat completions</h2>
      <pre className="mt-3 rounded-lg border border-slate-800 bg-[#0f172a] p-4 text-sm overflow-x-auto text-slate-300">
{`curl https://broomy.laserraptor.eu/api/v1/chat/completions \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "sensei",
    "messages": [{"role":"user","content":"Hello!"}],
    "stream": false
  }'`}
      </pre>

      <h2 className="mt-8 text-lg font-semibold">Streaming</h2>
      <p className="mt-2 text-sm text-slate-600">
        Set <code className="text-amber-600">stream: true</code> to receive Server-Sent Events in OpenAI format.
      </p>

      <h2 className="mt-8 text-lg font-semibold">Using the OpenAI SDK (Python)</h2>
      <pre className="mt-3 rounded-lg border border-slate-800 bg-[#0f172a] p-4 text-sm overflow-x-auto text-slate-300">
{`from openai import OpenAI
client = OpenAI(
    base_url="https://broomy.laserraptor.eu/api/v1",
    api_key="YOUR_API_KEY",
)
resp = client.chat.completions.create(
    model="sensei",
    messages=[{"role": "user", "content": "Hello!"}],
)
print(resp.choices[0].message.content)`}
      </pre>
    </div>
  );
}

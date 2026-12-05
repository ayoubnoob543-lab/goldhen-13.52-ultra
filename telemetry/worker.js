const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400"
};
function reply(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}
function toBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}
export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return reply({ error: "POST required" }, 405);
    if (!env.GITHUB_TOKEN || !env.GITHUB_REPO || !env.INGEST_KEY) return reply({ error: "Worker secrets/config missing" }, 503);
    if (request.headers.get("Authorization") !== "Bearer " + env.INGEST_KEY) return reply({ error: "Unauthorized" }, 401);
    const raw = await request.text();
    if (raw.length > 100000) return reply({ error: "Log bundle too large (100 KB max)" }, 413);
    let data;
    try { data = JSON.parse(raw); } catch { return reply({ error: "Invalid JSON" }, 400); }
    if (!data || data.schema !== 1 || data.firmware !== "13.52" ||
        !Array.isArray(data.exploitRuns) || !Array.isArray(data.hostEvents) ||
        !Array.isArray(data.manualLogs)) return reply({ error: "Invalid telemetry schema" }, 400);
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const id = crypto.randomUUID();
    const path = "logs/" + day + "/" + id + ".json";
    const content = toBase64(JSON.stringify({
      receivedAt: now.toISOString(),
      source: "GOLDHEN ULTRA PS4 telemetry",
      firmware: "13.52",
      bundle: data
    }, null, 2));
    const url = "https://api.github.com/repos/" + env.GITHUB_REPO + "/contents/" + path;
    const gh = await fetch(url, {
      method: "PUT",
      headers: {
        "Authorization": "Bearer " + env.GITHUB_TOKEN,
        "Accept": "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "goldhen-ultra-log-relay",
        "X-GitHub-Api-Version": "2022-11-28"
      },
      body: JSON.stringify({
        message: "Add PS4 13.52 telemetry " + id,
        content,
        branch: "main"
      })
    });
    if (!gh.ok) return reply({ error: "GitHub write failed", status: gh.status, detail: (await gh.text()).slice(0, 500) }, 502);
    const result = await gh.json();
    return reply({ ok: true, path, commit: result.commit && result.commit.sha }, 201);
  }
};

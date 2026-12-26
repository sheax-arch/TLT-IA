// Cloudflare Worker de TLT IA. Il faut ajouter la liaison "Workers AI" nommée AI.
const SITE = "https://sheax-arch.github.io";
const CONSIGNE = "Tu es TLT IA, l'assistant de la TLT TEAM. Réponds en français, simplement et avec exactitude, même si le message a des fautes. Tu aides surtout pour les jeux, Roblox, Discord et les scripts. Mets le code entre ```. Si tu ne sais pas, dis-le. Refuse les contenus dangereux ou inadaptés aux jeunes.";

export default {
  async fetch(request, env) {
    const cors = { "Access-Control-Allow-Origin": SITE };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST" || request.headers.get("Origin") !== SITE)
      return new Response("Refusé", { status: 403, headers: cors });
    try {
      const { messages } = await request.json();
      const propres = messages.slice(-7).map(m => ({
        role: m.role === "assistant" ? "assistant" : "user",
        content: String(m.content).slice(0, 2000)
      }));
      const r = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
        messages: [{ role: "system", content: CONSIGNE }, ...propres],
        max_tokens: 700
      });
      return Response.json({ reponse: r.response }, { headers: cors });
    } catch {
      return new Response("IA indisponible", { status: 503, headers: cors });
    }
  }
};

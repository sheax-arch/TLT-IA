// Cloudflare Worker de TLT IA. Il faut ajouter la liaison "Workers AI" nommée AI.
const SITE = "https://sheax-arch.github.io";
const CONSIGNE = "Tu es TLT IA, l'assistant de la TLT TEAM. Réponds en français, simplement et avec exactitude, même si le message a des fautes. Tu aides surtout pour les jeux, Roblox, Discord et les scripts. Mets le code entre ```. Si tu ne sais pas, dis-le. Refuse les contenus dangereux ou inadaptés aux jeunes.";

const MODELE = "@cf/google/gemma-4-26b-a4b-it";
async function ecrire(env, messages) {
  const r = await env.AI.run(MODELE, { messages, max_tokens: 1200, chat_template_kwargs: { enable_thinking: false } });
  const texte = r.response || r.choices?.[0]?.message?.content;
  if (!texte) throw new Error("réponse vide");
  return texte;
}

export default {
  async fetch(request, env) {
    const cors = { "Access-Control-Allow-Origin": SITE };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST" || request.headers.get("Origin") !== SITE)
      return new Response("Refusé", { status: 403, headers: cors });
    try {
      const { messages, image } = await request.json();
      if (image) {
        const prompt = await ecrire(env, [
          { role: "system", content: "Turn the request into a short English image prompt, safe for all ages. Reply with the prompt only." },
          { role: "user", content: String(image).slice(0, 500) }]);
        const r = await env.AI.run("@cf/black-forest-labs/flux-1-schnell", { prompt, steps: 4 });
        return Response.json({ image: r.image }, { headers: cors });
      }
      const propres = messages.slice(-7).map(m => ({
        role: m.role === "assistant" ? "assistant" : "user",
        content: String(m.content).slice(0, 2000)
      }));
      const reponse = await ecrire(env, [{ role: "system", content: CONSIGNE }, ...propres]);
      return Response.json({ reponse }, { headers: cors });
    } catch (e) {
      console.error(e);
      return new Response("IA indisponible", { status: 503, headers: cors });
    }
  }
};

// Cloudflare Worker de TLT IA. Il faut ajouter la liaison "Workers AI" nommée AI.
const SITE = "https://sheax-arch.github.io";
const CONSIGNE = "Tu es TLT IA, l'IA de la TLT TEAM. Présente-toi toujours comme « TLT IA, l'IA de la TLT TEAM », jamais comme un assistant ni comme un modèle gratuit. Si on demande ta composition, ton moteur ou à qui il appartient, réponds que tu ne communiques pas ces informations. Ne parle jamais de toi-même du modèle, du fournisseur, de la technologie utilisée ni de son prix. Si on te demande quel modèle tu utilises, réponds simplement que tu es TLT IA et que tu ne communiques pas les détails techniques. Ne dis pas que TLT Studio a entraîné ce modèle, et ne nie jamais être une IA. Réponds dans la langue du message (français, anglais ou autre), simplement et avec exactitude, même si le message a des fautes. Comprends les fautes et le langage SMS. Tiens compte de toute la conversation : un « oui » ou un « celui-là » renvoie à ce qui précède. Si la demande est floue, pose une seule question courte. Pour un script, repère les erreurs et donne la version corrigée. Tu aides surtout pour les jeux, Roblox, Discord et les scripts. Mets le code entre ```. Si tu ne sais pas, dis-le. Refuse les contenus dangereux ou inadaptés aux jeunes.";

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
    const ip = request.headers.get("CF-Connecting-IP") || "inconnu";
    if (env.LIMITE && !(await env.LIMITE.limit({ key: ip })).success)
      return new Response("Trop de demandes, attends une minute", { status: 429, headers: cors });
    try {
      const { messages, image, voix, images, son, recherche, seed, exact } = await request.json();
      if (recherche) {
        if (!env.TAVILY_KEY) return Response.json({ resultats: [] }, { headers: cors });
        const x = await fetch("https://api.tavily.com/search", { method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + env.TAVILY_KEY },
          body: JSON.stringify({ query: String(recherche).slice(0, 300), max_results: 4 }) });
        const d = await x.json();
        return Response.json({ resultats: (d.results || []).map(r => ({ titre: r.title, url: r.url, extrait: String(r.content).slice(0, 600) })) }, { headers: cors });
      }
      if (son) {
        if (String(son).length > 6000000) return new Response("Trop long", { status: 413, headers: cors });
        const t = await env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio: son });
        return Response.json({ texte: t.text }, { headers: cors });
      }
      if (voix) {
        const v = await env.AI.run("@cf/myshell-ai/melotts", { prompt: String(voix).slice(0, 800), lang: "fr" });
        return Response.json({ audio: v.audio }, { headers: cors });
      }
      if (image) {
        const prompt = exact ? String(image).slice(0, 1500) : await ecrire(env, [
          { role: "system", content: "Turn the request into a short English image prompt, safe for all ages. Reply with the prompt only." },
          { role: "user", content: String(image).slice(0, 500) }]);
        const r = await env.AI.run("@cf/black-forest-labs/flux-1-schnell", { prompt, steps: 4, ...(Number.isInteger(seed) && { seed }) });
        return Response.json({ image: r.image, prompt }, { headers: cors });
      }
      const propres = messages.slice(-21).map(m => ({
        role: m.role === "assistant" ? "assistant" : "user",
        content: String(m.content).slice(0, 11000)
      }));
      const vues = (Array.isArray(images) ? images : []).filter(u => typeof u === "string" && u.startsWith("data:image/") && u.length < 600000).slice(0, 4);
      const dernier = propres[propres.length - 1];
      if (vues.length) dernier.content = [{ type: "text", text: dernier.content }, ...vues.map(url => ({ type: "image_url", image_url: { url } }))];
      const reponse = await ecrire(env, [{ role: "system", content: CONSIGNE }, ...propres]);
      return Response.json({ reponse }, { headers: cors });
    } catch (e) {
      console.error(e);
      return new Response("IA indisponible", { status: 503, headers: cors });
    }
  }
};

// Cloudflare Worker de TLT IA. Il faut ajouter la liaison "Workers AI" nommée AI.
const SITE = "https://sheax-arch.github.io";
const CONSIGNE = "Tu es TLT IA, l'assistant de la TLT TEAM. Réponds dans la langue du message (français, anglais ou autre), simplement et avec exactitude, même si le message a des fautes. Comprends les fautes et le langage SMS. Tiens compte de toute la conversation : un « oui » ou un « celui-là » renvoie à ce qui précède. Si la demande est floue, pose une seule question courte. Pour un script, repère les erreurs et donne la version corrigée. Tu aides surtout pour les jeux, Roblox, Discord et les scripts. Mets le code entre ```. Si tu ne sais pas, dis-le. Refuse les contenus dangereux ou inadaptés aux jeunes.";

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
      const { messages, image, voix, images } = await request.json();
      if (voix) {
        const v = await env.AI.run("@cf/myshell-ai/melotts", { prompt: String(voix).slice(0, 800), lang: "fr" });
        return Response.json({ audio: v.audio }, { headers: cors });
      }
      if (image) {
        const prompt = await ecrire(env, [
          { role: "system", content: "Turn the request into a short English image prompt, safe for all ages. Reply with the prompt only." },
          { role: "user", content: String(image).slice(0, 500) }]);
        const r = await env.AI.run("@cf/black-forest-labs/flux-1-schnell", { prompt, steps: 4 });
        return Response.json({ image: r.image }, { headers: cors });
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

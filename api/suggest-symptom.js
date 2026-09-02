// Fonction serverless Vercel — proxy vers Groq pour la recherche de symptome
// Placer ce fichier dans api/suggest-symptom.js a la racine du projet.
// Configurer la variable d'environnement GROQ_API_KEY dans Vercel :
//   Dashboard Vercel > Projet > Settings > Environment Variables
//   Nom : GROQ_API_KEY   Valeur : votre cle Groq   Environnements : Production, Preview, Development

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ ok: false, error: 'Méthode non autorisée' });
  }

  const { description, symptomes } = req.body || {};

  if (!description || typeof description !== 'string' || !description.trim()) {
    return res.status(400).json({ ok: false, error: 'Description manquante' });
  }

  if (!Array.isArray(symptomes) || symptomes.length === 0) {
    return res.status(400).json({ ok: false, error: 'Liste de symptômes manquante' });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    console.error('GROQ_API_KEY non configurée sur Vercel');
    return res.status(500).json({ ok: false, error: 'Configuration serveur manquante' });
  }

  const listeSymptomes = symptomes
    .map((s, i) => `${i}. ${s}`)
    .join('\n');

  const prompt = `Tu es un assistant technique pour un service après-vente Boulanger (électroménager et multimédia).
Un vendeur décrit le problème d'un client avec ses propres mots. Ta tâche : identifier quel symptôme de la liste ci-dessous correspond le mieux à cette description.

Description du client : "${description.trim()}"

Liste des symptômes disponibles pour cet appareil :
${listeSymptomes}

Règles :
- Si un symptôme de la liste correspond clairement ou raisonnablement à la description, renvoie son index et laisse "piste" à null.
- Si AUCUN symptôme de la liste ne correspond (description trop différente, panne non couverte par le référentiel), renvoie "index": -1 et remplis le champ "piste" avec une proposition de diagnostic construite par toi : une cause probable plausible, formulée exactement comme une cause probable de référentiel technique (une phrase factuelle, sans mention d'intelligence artificielle ni de generation automatique), et une liste de 2 à 4 tests concrets et actionnables qu'un vendeur en magasin peut réaliser avec le client, dans le même style que le référentiel (phrases courtes, impératif, orientées action, sans mention d'IA). Choisis aussi la valeur "orientation" la plus adaptée parmi exactement ces trois valeurs : "atelier" (envoi en réparation), "echange" (échange comptoir possible sur un produit à faible valeur), "hors_garantie" (usure normale, casse accidentelle ou défaut non couvert). Si tu ne peux pas trancher avec certitude, choisis "atelier" par défaut.

Réponds UNIQUEMENT avec un objet JSON strictement de cette forme, sans texte autour :
{"index": <numéro du symptôme le plus proche, ou -1>, "piste": null OU {"cause_probable": "<texte factuel, sans mention d'IA>", "tests": ["<test 1>", "<test 2>", "<test 3 optionnel>", "<test 4 optionnel>"], "orientation": "<atelier|echange|hors_garantie>"}}`;

  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'openai/gpt-oss-120b',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.3,
        max_tokens: 500,
        response_format: { type: 'json_object' }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('Erreur API Groq:', response.status, errText);
      if (response.status === 429) {
        return res.status(429).json({ ok: false, error: 'Service de recherche temporairement saturé, réessayez dans une minute' });
      }
      if (response.status === 401) {
        return res.status(502).json({ ok: false, error: 'Clé API invalide ou expirée' });
      }
      return res.status(502).json({ ok: false, error: 'Recherche indisponible pour le moment' });
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      return res.status(502).json({ ok: false, error: 'Réponse vide' });
    }

    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch (e) {
      console.error('Réponse non-JSON:', content);
      return res.status(502).json({ ok: false, error: 'Réponse invalide' });
    }

    return res.status(200).json({ ok: true, suggestion: parsed });
  } catch (err) {
    console.error('Erreur appel Groq:', err);
    return res.status(500).json({ ok: false, error: 'Erreur de connexion au service de recherche' });
  }
}

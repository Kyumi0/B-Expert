// Fonction serverless Vercel — proxy vers Groq pour la suggestion de symptôme
// Placer ce fichier dans api/suggest-symptom.js à la racine du projet.
// Configurer la variable d'environnement GROQ_API_KEY dans Vercel :
//   Dashboard Vercel > Projet > Settings > Environment Variables
//   Nom : GROQ_API_KEY   Valeur : votre clé Groq   Environnements : Production, Preview, Development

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

Réponds UNIQUEMENT avec un objet JSON strictement de cette forme, sans texte autour :
{"index": <numéro du symptôme le plus proche, ou -1 si aucun ne correspond>, "confiance": <"haute"|"moyenne"|"faible">, "explication": "<une phrase courte expliquant le choix>"}`;

  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
        max_tokens: 300,
        response_format: { type: 'json_object' }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('Erreur API Groq:', response.status, errText);
      return res.status(502).json({ ok: false, error: 'Erreur du service IA' });
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      return res.status(502).json({ ok: false, error: 'Réponse IA vide' });
    }

    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch (e) {
      console.error('Réponse IA non-JSON:', content);
      return res.status(502).json({ ok: false, error: 'Réponse IA invalide' });
    }

    return res.status(200).json({ ok: true, suggestion: parsed });
  } catch (err) {
    console.error('Erreur appel Groq:', err);
    return res.status(500).json({ ok: false, error: 'Erreur de connexion au service IA' });
  }
}

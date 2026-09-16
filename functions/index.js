import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const admin = require("firebase-admin");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const FieldValue = admin.firestore.FieldValue;

const ADMIN_PASSWORD = defineSecret("ADMIN_PASSWORD");
const GROQ_API_KEY = defineSecret("GROQ_API_KEY");
const CEREBRAS_API_KEY = defineSecret("CEREBRAS_API_KEY");
const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");

function motDePasseOk(req) {
  const attendu = ADMIN_PASSWORD.value() || process.env.ADMIN_PASSWORD;
  if (!attendu) return "config";
  return (req.body || {}).password === attendu ? true : false;
}

// Incrémente la version du référentiel (invalide le cache local des clients).
async function bumpVersionReferentiel() {
  try {
    await db.collection("meta").doc("referentiel").set(
      { version: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );
  } catch (e) {
    console.error("bump version:", e);
  }
}

// POST /api/admin-write  { password, op: create|update|delete, collection: familles|symptomes|tests, id?, data? }
const ADMIN_COLLECTIONS = ["familles", "symptomes", "tests"];

export const adminWrite = onRequest(
  { cors: true, secrets: [ADMIN_PASSWORD], invoker: "public", memory: "128Mi", timeoutSeconds: 30, maxInstances: 3 },
  async (req, res) => {
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      res.status(405).json({ ok: false, error: "Méthode non autorisée" });
      return;
    }
    const check = motDePasseOk(req);
    if (check === "config") {
      res.status(500).json({ ok: false, error: "Configuration serveur manquante" });
      return;
    }
    if (!check) {
      res.status(401).json({ ok: false, error: "Non autorisé" });
      return;
    }
    const { op, collection, id, data } = req.body || {};
    // Lecture des suggestions IA (file de validation admin).
    if (op === "list" && collection === "suggestions") {
      const snap = await db.collection("suggestions").orderBy("createdAt", "desc").limit(100).get();
      res.status(200).json({ ok: true, items: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
      return;
    }
    if (!["create", "update", "delete"].includes(op) || !ADMIN_COLLECTIONS.includes(collection)) {
      // Seule exception : suppression d'une suggestion IA (refus admin).
      if (!(op === "delete" && collection === "suggestions" && id)) {
        res.status(400).json({ ok: false, error: "Opération invalide" });
        return;
      }
      await db.collection("suggestions").doc(id).delete();
      res.status(200).json({ ok: true });
      return;
    }
    try {
      const col = db.collection(collection);
      if (op === "create") {
        const ref = await col.add({ ...(data || {}), updatedAt: FieldValue.serverTimestamp() });
        await bumpVersionReferentiel();
        res.status(200).json({ ok: true, id: ref.id });
        return;
      }
      if (!id || typeof id !== "string") {
        res.status(400).json({ ok: false, error: "ID manquant" });
        return;
      }
      if (op === "update") {
        await col.doc(id).update({ ...(data || {}), updatedAt: FieldValue.serverTimestamp() });
        await bumpVersionReferentiel();
        res.status(200).json({ ok: true });
        return;
      }
      // Suppression en cascade (remplace les FK Supabase) :
      // famille -> ses symptomes -> leurs tests | symptome -> ses tests.
      const batch = db.batch();
      if (collection === "familles") {
        const symp = await db.collection("symptomes").where("famille_id", "==", id).get();
        for (const s of symp.docs) {
          const t = await db.collection("tests").where("symptome_id", "==", s.id).get();
          t.docs.forEach((d) => batch.delete(d.ref));
          batch.delete(s.ref);
        }
      } else if (collection === "symptomes") {
        const t = await db.collection("tests").where("symptome_id", "==", id).get();
        t.docs.forEach((d) => batch.delete(d.ref));
      }
      batch.delete(col.doc(id));
      await batch.commit();
      await bumpVersionReferentiel();
      res.status(200).json({ ok: true });
    } catch (err) {
      console.error("adminWrite:", err);
      res.status(500).json({ ok: false, error: "Erreur serveur" });
    }
  }
);

function buildTestsPrompt(appareil, symptome, cause, testsExistants) {
  const liste = testsExistants.map((t, i) => `${i + 1}. ${t}`).join("\n");
  return `Tu es un technicien SAV Boulanger (électroménager et multimédia).
Pour l'appareil « ${appareil} » présentant le symptôme « ${symptome} »${cause ? ` (cause probable : ${cause})` : ''}, propose 2 à 4 vérifications COMPLÉMENTAIRES que les tests déjà prévus ci-dessous ne couvrent pas :
${liste || '(aucun test prévu)'}

Règles :
- Phases courtes à l'impératif, réalisables en magasin avec le client, sans outil spécialisé ni démontage.
- Ne répète aucun des tests listés, même reformulé.
- Aucune mention d'intelligence artificielle.

Réponds UNIQUEMENT avec un objet JSON strictement de cette forme, sans texte autour :
{"tests": ["<vérification 1>", "<vérification 2>", "<vérification 3 optionnelle>", "<vérification 4 optionnelle>"]}`;
}

// POST /api/suggest-tests  { appareil, symptome, cause?, tests? }
export const suggestTests = onRequest(
  { cors: true, secrets: [GROQ_API_KEY, CEREBRAS_API_KEY, GEMINI_API_KEY], timeoutSeconds: 60, invoker: "public", memory: "256Mi", maxInstances: 3 },
  async (req, res) => {
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      res.status(405).json({ ok: false, error: "Méthode non autorisée" });
      return;
    }
    const { appareil, symptome, cause, tests } = req.body || {};
    if (!appareil || !symptome) {
      res.status(400).json({ ok: false, error: "Appareil ou symptôme manquant" });
      return;
    }
    const existants = Array.isArray(tests) ? tests : [];
    const prompt = buildTestsPrompt(appareil, symptome, cause || "", existants);
    const echecs = [];
    for (const provider of PROVIDERS) {
      const resultat = await appellerProvider(provider, prompt);
      if (resultat.ok) {
        const raw = resultat.suggestion;
        const liste = Array.isArray(raw) ? raw : raw.tests;
        if (Array.isArray(liste) && liste.length > 0) {
          if (echecs.length > 0) {
            console.warn(`Bascule tests après échec de : ${echecs.join(", ")}. Réponse fournie par ${resultat.fournisseur}.`);
          }
          res.status(200).json({ ok: true, tests: liste.filter((t) => typeof t === "string" && t.trim()).slice(0, 4) });
          return;
        }
        echecs.push(`${provider.nom} : format inattendu`);
        continue;
      }
      echecs.push(resultat.raison);
      // On essaie toujours le provider suivant (une 400 filtre de contenu
      // ou 401 clé chez l'un n'empêche pas les autres de répondre).
    }
    console.error("Tous les fournisseurs IA (tests) ont échoué:", echecs.join(" | "));
    res.status(502).json({
      ok: false,
      error: "Suggestions indisponibles pour le moment, tous les services sont momentanément saturés",
    });
  }
);

// POST /api/verify-password  (via Hosting rewrite -> verifyPassword)
export const verifyPassword = onRequest(
  { cors: true, secrets: [ADMIN_PASSWORD], invoker: "public", memory: "128Mi", timeoutSeconds: 10, maxInstances: 3 },
  (req, res) => {
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      res.status(405).json({ ok: false, error: "Méthode non autorisée" });
      return;
    }
    const { password } = req.body || {};
    if (!password || typeof password !== "string") {
      res.status(400).json({ ok: false, error: "Mot de passe manquant" });
      return;
    }
    const attendu = ADMIN_PASSWORD.value() || process.env.ADMIN_PASSWORD;
    if (!attendu) {
      console.error("ADMIN_PASSWORD non configuré (Secret Manager / .env)");
      res.status(500).json({ ok: false, error: "Configuration serveur manquante" });
      return;
    }
    res.status(200).json({ ok: password === attendu });
  }
);

const PROVIDERS = [
  {
    nom: "groq",
    url: "https://api.groq.com/openai/v1/chat/completions",
    secret: GROQ_API_KEY,
    env: "GROQ_API_KEY",
    model: "openai/gpt-oss-120b",
  },
  {
    nom: "cerebras",
    url: "https://api.cerebras.ai/v1/chat/completions",
    secret: CEREBRAS_API_KEY,
    env: "CEREBRAS_API_KEY",
    model: "llama-4-scout-17b-16e-instruct",
  },
  {
    nom: "gemini",
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    secret: GEMINI_API_KEY,
    env: "GEMINI_API_KEY",
    model: "gemini-3.7-flash",
  },
];

function buildPrompt(description, listeSymptomes) {
  return `Tu es un assistant technique pour un service après-vente Boulanger (électroménager et multimédia).
Un vendeur décrit le problème d'un client avec ses propres mots. Ta tâche : identifier quel symptôme de la liste ci-dessous correspond le mieux à cette description.

Description du client : "${description.trim()}"

Liste des symptômes disponibles pour cet appareil :
${listeSymptomes}

Règles :
- Si un symptôme de la liste correspond clairement ou raisonnablement à la description, renvoie son index et laisse "piste" à null.
- Si AUCUN symptôme de la liste ne correspond (description trop différente, panne non couverte par le référentiel), renvoie "index": -1 et remplis le champ "piste" avec une proposition de diagnostic construite par toi : une cause probable plausible, formulée exactement comme une cause probable de référentiel technique (une phrase factuelle, sans mention d'intelligence artificielle ni de generation automatique), et une liste de 2 à 4 tests concrets et actionnables qu'un vendeur en magasin peut réaliser avec le client, dans le même style que le référentiel (phrases courtes, impératif, orientées action, sans mention d'IA). Choisis aussi la valeur "orientation" la plus adaptée parmi exactement ces trois valeurs : "atelier" (envoi en réparation), "echange" (échange comptoir possible sur un produit à faible valeur), "hors_garantie" (usure normale, casse accidentelle ou défaut non couvert). Si tu ne peux pas trancher avec certitude, choisis "atelier" par défaut.

Réponds UNIQUEMENT avec un objet JSON strictement de cette forme, sans texte autour :
{"index": <numéro du symptôme le plus proche, ou -1>, "piste": null OU {"cause_probable": "<texte factuel, sans mention d'IA>", "tests": ["<test 1>", "<test 2>", "<test 3 optionnel>", "<test 4 optionnel>"], "orientation": "<atelier|echange|hors_garantie>"}}`;
}

async function appellerProvider(provider, prompt, timeoutMs = 9000) {
  const apiKey = provider.secret.value() || process.env[provider.env];
  if (!apiKey) {
    return { ok: false, retryable: true, raison: `${provider.env} non configurée` };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(provider.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: provider.model,
        messages: [{ role: "user", content: prompt }],
        temperature: 0.3,
        max_tokens: 500,
        response_format: { type: "json_object" },
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!response.ok) {
      const errText = await response.text();
      console.error(`Erreur ${provider.nom}:`, response.status, errText);
      const retryable =
        response.status === 429 ||
        response.status === 401 ||
        response.status === 403 ||
        response.status >= 500;
      return { ok: false, retryable, raison: `${provider.nom} a répondu ${response.status}` };
    }
    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      return { ok: false, retryable: true, raison: `${provider.nom} a renvoyé une réponse vide` };
    }
    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch (e) {
      console.error(`Réponse non-JSON de ${provider.nom}:`, content);
      return { ok: false, retryable: true, raison: `${provider.nom} a renvoyé un JSON invalide` };
    }
    return { ok: true, suggestion: parsed, fournisseur: provider.nom };
  } catch (err) {
    clearTimeout(timer);
    console.error(`Erreur appel ${provider.nom}:`, err.name === "AbortError" ? "timeout" : err);
    return {
      ok: false,
      retryable: true,
      raison: `${provider.nom} injoignable (${err.name === "AbortError" ? "timeout" : "erreur réseau"})`,
    };
  }
}

// POST /api/suggest-symptom  (via Hosting rewrite -> suggestSymptom)
export const suggestSymptom = onRequest(
  { cors: true, secrets: [GROQ_API_KEY, CEREBRAS_API_KEY, GEMINI_API_KEY], timeoutSeconds: 60, invoker: "public", memory: "256Mi", maxInstances: 3 },
  async (req, res) => {
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      res.status(405).json({ ok: false, error: "Méthode non autorisée" });
      return;
    }
    const { description, symptomes } = req.body || {};
    if (!description || typeof description !== "string" || !description.trim()) {
      res.status(400).json({ ok: false, error: "Description manquante" });
      return;
    }
    if (!Array.isArray(symptomes) || symptomes.length === 0) {
      res.status(400).json({ ok: false, error: "Liste de symptômes manquante" });
      return;
    }
    const listeSymptomes = symptomes.map((s, i) => `${i}. ${s}`).join("\n");
    const prompt = buildPrompt(description, listeSymptomes);
    const echecs = [];
    for (const provider of PROVIDERS) {
      const resultat = await appellerProvider(provider, prompt);
      if (resultat.ok) {
        if (echecs.length > 0) {
          console.warn(
            `Bascule effectuée après échec de : ${echecs.join(", ")}. Réponse fournie par ${resultat.fournisseur}.`
          );
        }
        res.status(200).json({ ok: true, suggestion: resultat.suggestion });
        return;
      }
      echecs.push(resultat.raison);
      // On essaie toujours le provider suivant (une 400 filtre de contenu
      // ou 401 clé chez l'un n'empêche pas les autres de répondre).
    }
    console.error("Tous les fournisseurs IA ont échoué:", echecs.join(" | "));
    res.status(502).json({
      ok: false,
      error: "Recherche indisponible pour le moment, tous les services sont momentanément saturés",
    });
  }
);

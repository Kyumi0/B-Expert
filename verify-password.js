// Fonction serverless Vercel — vérifie le mot de passe admin de B'Expert SAV
// Placer ce fichier dans le dossier /api à la racine du projet Vercel : api/verify-password.js
// Configurer la variable d'environnement ADMIN_PASSWORD dans Vercel :
//   Dashboard Vercel > Projet > Settings > Environment Variables
//   Nom : ADMIN_PASSWORD   Valeur : votre mot de passe   Environnements : Production, Preview, Development

export default function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ ok: false, error: 'Méthode non autorisée' });
  }

  const { password } = req.body || {};

  if (!password || typeof password !== 'string') {
    return res.status(400).json({ ok: false, error: 'Mot de passe manquant' });
  }

  const motDePasseAttendu = process.env.ADMIN_PASSWORD;

  if (!motDePasseAttendu) {
    console.error('ADMIN_PASSWORD non configuré sur Vercel');
    return res.status(500).json({ ok: false, error: 'Configuration serveur manquante' });
  }

  const estValide = password === motDePasseAttendu;

  return res.status(200).json({ ok: estValide });
}

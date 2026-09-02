/* =========================================================
   B'EXPERT SAV — Authentification de l'espace admin
   Verification du mot de passe via la fonction serverless
   Vercel /api/verify-password (variable d'environnement
   ADMIN_PASSWORD configuree sur le dashboard Vercel).
   ========================================================= */

const SESSION_KEY = 'bexpertsav_admin_auth';

function estAuthentifie() {
  return sessionStorage.getItem(SESSION_KEY) === 'true';
}

function afficherEcranAdmin() {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('adminContent').classList.remove('admin-hidden');
  if (typeof chargerTout === 'function') {
    chargerTout();
  } else {
    console.error("chargerTout() introuvable — admin.js n'est peut-être pas chargé.");
  }
}

function afficherEcranConnexion() {
  document.getElementById('loginScreen').style.display = 'flex';
  document.getElementById('adminContent').classList.add('admin-hidden');
}

async function verifierMotDePasse(event) {
  event.preventDefault();
  const password = document.getElementById('passwordInput').value;
  const btn = document.getElementById('loginBtn');
  const errorEl = document.getElementById('loginError');

  errorEl.textContent = '';
  btn.disabled = true;
  btn.textContent = 'Vérification...';

  try {
    const response = await fetch('/api/verify-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password })
    });

    const result = await response.json();

    if (result.ok) {
      sessionStorage.setItem(SESSION_KEY, 'true');
      afficherEcranAdmin();
    } else {
      errorEl.textContent = 'Mot de passe incorrect.';
      document.getElementById('passwordInput').value = '';
      document.getElementById('passwordInput').focus();
    }
  } catch (err) {
    console.error('Erreur de vérification du mot de passe:', err);
    errorEl.textContent = "Erreur de connexion au serveur. Réessayez.";
  } finally {
    btn.disabled = false;
    btn.textContent = 'Se connecter';
  }

  return false;
}

function deconnecter() {
  sessionStorage.removeItem(SESSION_KEY);
  afficherEcranConnexion();
  document.getElementById('passwordInput').value = '';
}

document.addEventListener('DOMContentLoaded', () => {
  if (estAuthentifie()) {
    afficherEcranAdmin();
  } else {
    afficherEcranConnexion();
    document.getElementById('passwordInput').focus();
  }
});

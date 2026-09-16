/* =========================================================
   B'EXPERT SAV — Authentification de l'espace admin
   Verification du mot de passe via la fonction
   /api/verify-password (secret ADMIN_PASSWORD).
   Le mot de passe est conservé en session pour signer
   les écritures admin (/api/admin-write).
   ========================================================= */

const SESSION_KEY = 'bexpertsav_admin_auth';
const SESSION_PWD_KEY = 'bexpertsav_admin_pwd';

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
      sessionStorage.setItem(SESSION_PWD_KEY, password);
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
  sessionStorage.removeItem(SESSION_PWD_KEY);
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

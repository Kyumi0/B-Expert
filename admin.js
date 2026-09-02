/* =========================================================
   B'EXPERT SAV — Administration du référentiel
   Ecriture directe dans Supabase (diag_familles, diag_symptomes, diag_tests)
   ========================================================= */

let CACHE = { familles: [], symptomes: [], tests: [] };

function showToast(message, isError = false) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.toggle('error', isError);
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2500);
}

function switchTab(tab) {
  document.querySelectorAll('.admin-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
  document.querySelectorAll('.admin-panel').forEach(p => p.classList.toggle('active', p.id === 'panel-' + tab));
}

async function chargerTout() {
  try {
    const { data: familles, error: errF } = await supabaseClient.from('diag_familles').select('*').order('ordre');
    if (errF) throw errF;

    const { data: symptomes, error: errS } = await supabaseClient.from('diag_symptomes').select('*').order('ordre');
    if (errS) throw errS;

    const { data: tests, error: errT } = await supabaseClient.from('diag_tests').select('*').order('ordre');
    if (errT) throw errT;

    CACHE.familles = familles || [];
    CACHE.symptomes = symptomes || [];
    CACHE.tests = tests || [];

    remplirSelectsFamilles();
    afficherFamilles();
    afficherAppareils();
    afficherSymptomes();

    if (CACHE.familles.length > 0) {
      document.getElementById('testFamilleId').value = CACHE.familles[0].id;
      document.getElementById('filtreTestsFamilleId').value = CACHE.familles[0].id;
    }

    remplirSymptomesPourTest();
    afficherTestsExistants();
  } catch (err) {
    console.error('Erreur de chargement admin B\\'Expert SAV:', err);
    showToast('Erreur de chargement : ' + (err.message || 'connexion Supabase impossible'), true);
    document.getElementById('listeFamilles').innerHTML =
      '<p class="item-meta">Erreur de chargement. Ouvrez la console (F12) pour le détail : ' + (err.message || err) + '</p>';
  }
}

function remplirSelectsFamilles() {
  const options = CACHE.familles.map(f => `<option value="${f.id}">${f.nom}</option>`).join('');
  ['appareilFamilleId', 'symptomeFamilleId', 'testFamilleId', 'filtreTestsFamilleId'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const currentVal = el.value;
    el.innerHTML = options || '<option value="">Aucune famille</option>';
    if (currentVal) el.value = currentVal;
  });
}

function afficherFamilles() {
  const el = document.getElementById('listeFamilles');
  if (CACHE.familles.length === 0) {
    el.innerHTML = '<p class="item-meta">Aucune famille enregistrée.</p>';
    return;
  }
  el.innerHTML = CACHE.familles.map(f => `
    <div class="admin-item">
      <div class="item-title">${f.nom} <span class="item-badge">${f.categorie === 'Electromenager' ? 'Électroménager' : 'Multimédia'}</span></div>
      <div class="item-meta">Code : ${f.code} · ${(f.produits || []).length} appareil(s) · ordre ${f.ordre}</div>
    </div>
  `).join('');
}

function afficherAppareils() {
  const el = document.getElementById('listeAppareils');
  if (CACHE.familles.length === 0) {
    el.innerHTML = '<p class="item-meta">Aucune famille enregistrée.</p>';
    return;
  }
  el.innerHTML = CACHE.familles.map(f => `
    <div class="admin-group-title">${f.nom}</div>
    ${(f.produits || []).length === 0
      ? '<p class="item-meta">Aucun appareil.</p>'
      : (f.produits || []).map(p => `<div class="admin-item">${p}</div>`).join('')}
  `).join('');
}

function afficherSymptomes() {
  const el = document.getElementById('listeSymptomes');
  if (CACHE.symptomes.length === 0) {
    el.innerHTML = '<p class="item-meta">Aucun diagnostic enregistré.</p>';
    return;
  }
  el.innerHTML = CACHE.familles.map(f => {
    const symp = CACHE.symptomes.filter(s => s.famille_id === f.id);
    if (symp.length === 0) return '';
    return `<div class="admin-group-title">${f.nom}</div>` + symp.map(s => `
      <div class="admin-item">
        <div class="item-title">${s.libelle} <span class="item-badge">${s.orientation}</span></div>
        <div class="item-meta">${s.cause_probable || 'Pas de cause renseignée'}</div>
      </div>
    `).join('');
  }).join('');
}

function remplirSymptomesPourTest() {
  const familleSelect = document.getElementById('testFamilleId');
  const select = document.getElementById('testSymptomeId');
  if (!familleSelect || !select) return;

  const familleId = familleSelect.value;
  const symp = CACHE.symptomes.filter(s => s.famille_id === familleId);
  select.innerHTML = symp.length > 0
    ? symp.map(s => `<option value="${s.id}">${s.libelle}</option>`).join('')
    : '<option value="">Aucun diagnostic pour cette famille</option>';
}

function afficherTestsExistants() {
  const familleSelect = document.getElementById('filtreTestsFamilleId');
  const el = document.getElementById('listeTests');
  if (!familleSelect || !el) return;

  const familleId = familleSelect.value;
  const symp = CACHE.symptomes.filter(s => s.famille_id === familleId);

  if (symp.length === 0) {
    el.innerHTML = '<p class="item-meta">Aucun diagnostic pour cette famille.</p>';
    return;
  }

  el.innerHTML = symp.map(s => {
    const testsDuSymptome = CACHE.tests.filter(t => t.symptome_id === s.id);
    return `<div class="admin-group-title">${s.libelle}</div>` +
      (testsDuSymptome.length === 0
        ? '<p class="item-meta">Aucun test.</p>'
        : testsDuSymptome.map(t => `<div class="admin-item">${t.libelle}</div>`).join(''));
  }).join('');
}

async function ajouterFamille(event) {
  event.preventDefault();
  const nom = document.getElementById('familleNom').value.trim();
  const categorie = document.getElementById('familleCategorie').value;
  const code = document.getElementById('familleCode').value.trim().toLowerCase().replace(/\s+/g, '_');
  const ordre = parseInt(document.getElementById('familleOrdre').value, 10) || 0;

  const { error } = await supabaseClient.from('diag_familles').insert([{
    nom, categorie, code, ordre, produits: []
  }]);

  if (error) {
    showToast("Erreur : " + error.message, true);
    return false;
  }

  showToast("Famille « " + nom + " » ajoutée.");
  document.getElementById('formFamille').reset();
  document.getElementById('familleOrdre').value = 10;
  await chargerTout();
  return false;
}

async function ajouterAppareil(event) {
  event.preventDefault();
  const familleId = document.getElementById('appareilFamilleId').value;
  const nom = document.getElementById('appareilNom').value.trim();

  const famille = CACHE.familles.find(f => f.id === familleId);
  if (!famille) {
    showToast("Sélectionnez une famille valide.", true);
    return false;
  }

  const nouveauxProduits = [...(famille.produits || []), nom];

  const { error } = await supabaseClient
    .from('diag_familles')
    .update({ produits: nouveauxProduits })
    .eq('id', familleId);

  if (error) {
    showToast("Erreur : " + error.message, true);
    return false;
  }

  showToast("Appareil « " + nom + " » ajouté à " + famille.nom + ".");
  document.getElementById('formAppareil').reset();
  await chargerTout();
  return false;
}

async function ajouterSymptome(event) {
  event.preventDefault();
  const famille_id = document.getElementById('symptomeFamilleId').value;
  const libelle = document.getElementById('symptomeLibelle').value.trim();
  const cause_probable = document.getElementById('symptomeCause').value.trim();
  const orientation = document.getElementById('symptomeOrientation').value;
  const ordre = parseInt(document.getElementById('symptomeOrdre').value, 10) || 0;

  if (!famille_id) {
    showToast("Sélectionnez une famille valide.", true);
    return false;
  }

  const { error } = await supabaseClient.from('diag_symptomes').insert([{
    famille_id, libelle, cause_probable, orientation, ordre
  }]);

  if (error) {
    showToast("Erreur : " + error.message, true);
    return false;
  }

  showToast("Diagnostic « " + libelle + " » ajouté.");
  document.getElementById('formSymptome').reset();
  document.getElementById('symptomeOrdre').value = 10;
  await chargerTout();
  return false;
}

async function ajouterTest(event) {
  event.preventDefault();
  const symptome_id = document.getElementById('testSymptomeId').value;
  const libelle = document.getElementById('testLibelle').value.trim();
  const ordre = parseInt(document.getElementById('testOrdre').value, 10) || 0;

  if (!symptome_id) {
    showToast("Sélectionnez un diagnostic valide.", true);
    return false;
  }

  const { error } = await supabaseClient.from('diag_tests').insert([{
    symptome_id, libelle, ordre
  }]);

  if (error) {
    showToast("Erreur : " + error.message, true);
    return false;
  }

  showToast("Point de vérification ajouté.");
  document.getElementById('formTest').reset();
  document.getElementById('testOrdre').value = 10;
  await chargerTout();
  return false;
}

document.addEventListener('DOMContentLoaded', () => {
  switchTab('familles');
  chargerTout();
});

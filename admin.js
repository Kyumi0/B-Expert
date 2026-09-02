/* =========================================================
   B'EXPERT SAV — Administration du référentiel
   Ecriture directe dans Supabase (diag_familles, diag_symptomes, diag_tests)
   L'appel a chargerTout() est declenche par admin-auth.js
   apres verification du mot de passe.
   ========================================================= */

let CACHE = { familles: [], symptomes: [], tests: [] };
let EDITION = { type: null, id: null };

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

function confirmerSuppression(message) {
  return window.confirm(message);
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

    if (CACHE.familles.length > 0 && !document.getElementById('testFamilleId').value) {
      document.getElementById('testFamilleId').value = CACHE.familles[0].id;
      document.getElementById('filtreTestsFamilleId').value = CACHE.familles[0].id;
    }

    remplirSymptomesPourTest();
    afficherTestsExistants();
  } catch (err) {
    console.error("Erreur de chargement admin B'Expert SAV:", err);
    showToast("Erreur de chargement : " + (err.message || "connexion Supabase impossible"), true);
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

/* ============ FAMILLES ============ */

function afficherFamilles() {
  const el = document.getElementById('listeFamilles');
  if (CACHE.familles.length === 0) {
    el.innerHTML = '<p class="item-meta">Aucune famille enregistrée.</p>';
    return;
  }
  el.innerHTML = CACHE.familles.map(f => {
    if (EDITION.type === 'famille' && EDITION.id === f.id) {
      return `
        <div class="admin-item admin-item-edit">
          <div class="form-row"><label>Nom</label><input type="text" id="edit_famille_nom_${f.id}" value="${f.nom.replace(/"/g, '&quot;')}"></div>
          <div class="form-row"><label>Catégorie</label>
            <select id="edit_famille_categorie_${f.id}">
              <option value="Electromenager" ${f.categorie === 'Electromenager' ? 'selected' : ''}>Électroménager</option>
              <option value="Multimedia" ${f.categorie === 'Multimedia' ? 'selected' : ''}>Multimédia</option>
            </select>
          </div>
          <div class="form-row"><label>Ordre</label><input type="number" id="edit_famille_ordre_${f.id}" value="${f.ordre}"></div>
          <div class="edit-actions">
            <button class="btn btn-primary btn-sm" onclick="enregistrerFamille('${f.id}')">✓ Enregistrer</button>
            <button class="btn btn-secondary btn-sm" onclick="annulerEdition()">Annuler</button>
          </div>
        </div>`;
    }
    return `
      <div class="admin-item">
        <div class="admin-item-main">
          <div class="item-title">${f.nom} <span class="item-badge">${f.categorie === 'Electromenager' ? 'Électroménager' : 'Multimédia'}</span></div>
          <div class="item-meta">Code : ${f.code} · ${(f.produits || []).length} appareil(s) · ordre ${f.ordre}</div>
        </div>
        <div class="item-actions">
          <button class="btn-icon" title="Modifier" onclick="editerFamille('${f.id}')">✏️</button>
          <button class="btn-icon btn-icon-danger" title="Supprimer" onclick="supprimerFamille('${f.id}', '${f.nom.replace(/'/g, "\\'")}')">🗑️</button>
        </div>
      </div>`;
  }).join('');
}

function editerFamille(id) {
  EDITION = { type: 'famille', id };
  afficherFamilles();
}

function annulerEdition() {
  EDITION = { type: null, id: null };
  afficherFamilles();
  afficherAppareils();
  afficherSymptomes();
  afficherTestsExistants();
}

async function enregistrerFamille(id) {
  const nom = document.getElementById('edit_famille_nom_' + id).value.trim();
  const categorie = document.getElementById('edit_famille_categorie_' + id).value;
  const ordre = parseInt(document.getElementById('edit_famille_ordre_' + id).value, 10) || 0;

  const { error } = await supabaseClient.from('diag_familles').update({ nom, categorie, ordre }).eq('id', id);
  if (error) {
    showToast("Erreur : " + error.message, true);
    return;
  }
  showToast("Famille mise à jour.");
  EDITION = { type: null, id: null };
  await chargerTout();
}

async function supprimerFamille(id, nom) {
  if (!confirmerSuppression(`Supprimer la famille « ${nom} » ? Tous ses diagnostics et points de vérification associés seront également supprimés. Cette action est irréversible.`)) return;

  const { error } = await supabaseClient.from('diag_familles').delete().eq('id', id);
  if (error) {
    showToast("Erreur : " + error.message, true);
    return;
  }
  showToast("Famille « " + nom + " » supprimée.");
  await chargerTout();
}

/* ============ APPAREILS ============ */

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
      : (f.produits || []).map((p, idx) => {
          if (EDITION.type === 'appareil' && EDITION.id === f.id + '::' + idx) {
            return `
              <div class="admin-item admin-item-edit">
                <div class="form-row"><input type="text" id="edit_appareil_${f.id}_${idx}" value="${p.replace(/"/g, '&quot;')}"></div>
                <div class="edit-actions">
                  <button class="btn btn-primary btn-sm" onclick="enregistrerAppareil('${f.id}', ${idx})">✓ Enregistrer</button>
                  <button class="btn btn-secondary btn-sm" onclick="annulerEdition()">Annuler</button>
                </div>
              </div>`;
          }
          return `
            <div class="admin-item admin-item-simple">
              <span>${p}</span>
              <div class="item-actions">
                <button class="btn-icon" title="Modifier" onclick="editerAppareil('${f.id}', ${idx})">✏️</button>
                <button class="btn-icon btn-icon-danger" title="Supprimer" onclick="supprimerAppareil('${f.id}', ${idx}, '${p.replace(/'/g, "\\'")}')">🗑️</button>
              </div>
            </div>`;
        }).join('')}
  `).join('');
}

function editerAppareil(familleId, idx) {
  EDITION = { type: 'appareil', id: familleId + '::' + idx };
  afficherAppareils();
}

async function enregistrerAppareil(familleId, idx) {
  const famille = CACHE.familles.find(f => f.id === familleId);
  const nouveauNom = document.getElementById(`edit_appareil_${familleId}_${idx}`).value.trim();
  const nouveauxProduits = [...(famille.produits || [])];
  nouveauxProduits[idx] = nouveauNom;

  const { error } = await supabaseClient.from('diag_familles').update({ produits: nouveauxProduits }).eq('id', familleId);
  if (error) {
    showToast("Erreur : " + error.message, true);
    return;
  }
  showToast("Appareil mis à jour.");
  EDITION = { type: null, id: null };
  await chargerTout();
}

async function supprimerAppareil(familleId, idx, nom) {
  if (!confirmerSuppression(`Supprimer l'appareil « ${nom} » ?`)) return;

  const famille = CACHE.familles.find(f => f.id === familleId);
  const nouveauxProduits = (famille.produits || []).filter((_, i) => i !== idx);

  const { error } = await supabaseClient.from('diag_familles').update({ produits: nouveauxProduits }).eq('id', familleId);
  if (error) {
    showToast("Erreur : " + error.message, true);
    return;
  }
  showToast("Appareil « " + nom + " » supprimé.");
  await chargerTout();
}

/* ============ SYMPTOMES / DIAGNOSTICS ============ */

function afficherSymptomes() {
  const el = document.getElementById('listeSymptomes');
  if (CACHE.symptomes.length === 0) {
    el.innerHTML = '<p class="item-meta">Aucun diagnostic enregistré.</p>';
    return;
  }
  el.innerHTML = CACHE.familles.map(f => {
    const symp = CACHE.symptomes.filter(s => s.famille_id === f.id);
    if (symp.length === 0) return '';
    return `<div class="admin-group-title">${f.nom}</div>` + symp.map(s => {
      if (EDITION.type === 'symptome' && EDITION.id === s.id) {
        return `
          <div class="admin-item admin-item-edit">
            <div class="form-row"><label>Libellé</label><input type="text" id="edit_symptome_libelle_${s.id}" value="${s.libelle.replace(/"/g, '&quot;')}"></div>
            <div class="form-row"><label>Cause probable</label><input type="text" id="edit_symptome_cause_${s.id}" value="${(s.cause_probable || '').replace(/"/g, '&quot;')}"></div>
            <div class="form-row"><label>Orientation</label>
              <select id="edit_symptome_orientation_${s.id}">
                <option value="atelier" ${s.orientation === 'atelier' ? 'selected' : ''}>Envoi station technique (atelier)</option>
                <option value="echange" ${s.orientation === 'echange' ? 'selected' : ''}>Échange comptoir possible</option>
                <option value="hors_garantie" ${s.orientation === 'hors_garantie' ? 'selected' : ''}>Hors garantie probable</option>
              </select>
            </div>
            <div class="edit-actions">
              <button class="btn btn-primary btn-sm" onclick="enregistrerSymptome('${s.id}')">✓ Enregistrer</button>
              <button class="btn btn-secondary btn-sm" onclick="annulerEdition()">Annuler</button>
            </div>
          </div>`;
      }
      return `
        <div class="admin-item">
          <div class="admin-item-main">
            <div class="item-title">${s.libelle} <span class="item-badge">${s.orientation}</span></div>
            <div class="item-meta">${s.cause_probable || 'Pas de cause renseignée'}</div>
          </div>
          <div class="item-actions">
            <button class="btn-icon" title="Modifier" onclick="editerSymptome('${s.id}')">✏️</button>
            <button class="btn-icon btn-icon-danger" title="Supprimer" onclick="supprimerSymptome('${s.id}', '${s.libelle.replace(/'/g, "\\'")}')">🗑️</button>
          </div>
        </div>`;
    }).join('');
  }).join('');
}

function editerSymptome(id) {
  EDITION = { type: 'symptome', id };
  afficherSymptomes();
}

async function enregistrerSymptome(id) {
  const libelle = document.getElementById('edit_symptome_libelle_' + id).value.trim();
  const cause_probable = document.getElementById('edit_symptome_cause_' + id).value.trim();
  const orientation = document.getElementById('edit_symptome_orientation_' + id).value;

  const { error } = await supabaseClient.from('diag_symptomes').update({ libelle, cause_probable, orientation }).eq('id', id);
  if (error) {
    showToast("Erreur : " + error.message, true);
    return;
  }
  showToast("Diagnostic mis à jour.");
  EDITION = { type: null, id: null };
  await chargerTout();
}

async function supprimerSymptome(id, libelle) {
  if (!confirmerSuppression(`Supprimer le diagnostic « ${libelle} » ? Tous ses points de vérification associés seront également supprimés.`)) return;

  const { error } = await supabaseClient.from('diag_symptomes').delete().eq('id', id);
  if (error) {
    showToast("Erreur : " + error.message, true);
    return;
  }
  showToast("Diagnostic « " + libelle + " » supprimé.");
  await chargerTout();
}

/* ============ TESTS / POINTS DE VERIFICATION ============ */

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
        : testsDuSymptome.map(t => {
            if (EDITION.type === 'test' && EDITION.id === t.id) {
              return `
                <div class="admin-item admin-item-edit">
                  <div class="form-row"><input type="text" id="edit_test_${t.id}" value="${t.libelle.replace(/"/g, '&quot;')}"></div>
                  <div class="edit-actions">
                    <button class="btn btn-primary btn-sm" onclick="enregistrerTest('${t.id}')">✓ Enregistrer</button>
                    <button class="btn btn-secondary btn-sm" onclick="annulerEdition()">Annuler</button>
                  </div>
                </div>`;
            }
            return `
              <div class="admin-item admin-item-simple">
                <span>${t.libelle}</span>
                <div class="item-actions">
                  <button class="btn-icon" title="Modifier" onclick="editerTest('${t.id}')">✏️</button>
                  <button class="btn-icon btn-icon-danger" title="Supprimer" onclick="supprimerTest('${t.id}', '${t.libelle.replace(/'/g, "\\'")}')">🗑️</button>
                </div>
              </div>`;
          }).join(''));
  }).join('');
}

function editerTest(id) {
  EDITION = { type: 'test', id };
  afficherTestsExistants();
}

async function enregistrerTest(id) {
  const libelle = document.getElementById('edit_test_' + id).value.trim();

  const { error } = await supabaseClient.from('diag_tests').update({ libelle }).eq('id', id);
  if (error) {
    showToast("Erreur : " + error.message, true);
    return;
  }
  showToast("Point de vérification mis à jour.");
  EDITION = { type: null, id: null };
  await chargerTout();
}

async function supprimerTest(id, libelle) {
  if (!confirmerSuppression(`Supprimer le point de vérification « ${libelle} » ?`)) return;

  const { error } = await supabaseClient.from('diag_tests').delete().eq('id', id);
  if (error) {
    showToast("Erreur : " + error.message, true);
    return;
  }
  showToast("Point de vérification supprimé.");
  await chargerTout();
}

/* ============ FORMULAIRES D'AJOUT ============ */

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

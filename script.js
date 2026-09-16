/* =========================================================
   B'EXPERT SAV - Logique applicative
   Les donnees (familles, symptomes, tests) sont chargees
   depuis Firestore (projet B'Expert) au demarrage.
   ========================================================= */


let REFERENTIEL = { familles: [] };
let state = { categorie: "Tous", familleId: null, appareil: null, symptomeIndex: null, symptomeIndexes: [], checked: {} };


const ORIENTATIONS_INFO = {
  atelier: {
    label: "Panne confirmée",
    desc: "",
    cls: "atelier"
  },
  echange: {
    label: "Panne confirmée",
    desc: "",
    cls: "atelier"
  },
  hors_garantie: {
    label: "Panne confirmée",
    desc: "",
    cls: "hors_garantie"
  }
};


/* =========================================================
   Correspondance icônes par mots-clés (familles et appareils)
   Fonctionne sur les données existantes ET les nouvelles
   familles/appareils ajoutés depuis l'administration.
   ========================================================= */
const ICONES_MOTSCLES = [
  { mots: ['froid', 'réfrigérat', 'refrigerat', 'congélat', 'congelat', 'cave à vin', 'cave a vin'], icone: '❄️' },
  { mots: ['lavage', 'lave-linge', 'lave linge', 'sèche-linge', 'seche-linge', 'sèche linge'], icone: '🧺' },
  { mots: ['vaisselle'], icone: '🍽️' },
  { mots: ['cuisson', 'four', 'plaque', 'induction', 'vitrocéramique', 'vitroceramique', 'gaz', 'cuisinière', 'cuisiniere'], icone: '🔥' },
  { mots: ['hotte'], icone: '💨' },
  { mots: ['micro-ondes', 'micro ondes'], icone: '♨️' },
  { mots: ['aspirateur robot'], icone: '🤖' },
  { mots: ['petit électroménager', 'petit electromenager', 'robot', 'cafetière', 'cafetiere', 'expresso', 'bouilloire', 'mixeur', 'blender', 'grille-pain', 'grille pain', 'friteuse'], icone: '☕' },
  { mots: ['aspirateur'], icone: '🧹' },
  { mots: ['téléviseur', 'televiseur', 'tv led', 'tv oled', 'tv qled', 'vidéoprojecteur', 'videoprojecteur'], icone: '📺' },
  { mots: ['son', 'barre de son', 'enceinte', 'casque audio', 'hi-fi', 'hifi', 'ampli', 'home cinéma', 'home cinema'], icone: '🔊' },
  { mots: ['informatique', 'pc portable', 'pc fixe', 'ordinateur', 'écran pc', 'ecran pc'], icone: '💻' },
  { mots: ['imprimante'], icone: '🖨️' },
  { mots: ['tablette'], icone: '📱' },
  { mots: ['disque dur', 'ssd'], icone: '💾' },
  { mots: ['téléphonie', 'telephonie', 'smartphone', 'téléphone', 'telephone', 'dect'], icone: '📱' },
  { mots: ['montre connectée', 'montre connectee'], icone: '⌚' },
  { mots: ['casque gaming'], icone: '🎮' },
  { mots: ['casque', 'écouteurs', 'ecouteurs'], icone: '🎧' },
  { mots: ['climatisation', 'climatiseur', 'sèche-serviettes', 'seche-serviettes'], icone: '🌡️' },
  { mots: ['déshumidificateur', 'deshumidificateur'], icone: '💧' },
  { mots: ['chauffage', 'radiateur'], icone: '🔥' },
  { mots: ['gaming', 'console', 'manette', 'volant', 'casque gaming'], icone: '🎮' },
  { mots: ['hybride', 'reflex'], icone: '📷' },
  { mots: ['drone'], icone: '🚁' },
  { mots: ['ipad'], icone: '📱' },
  { mots: ['liseuse'], icone: '📖' },
  { mots: ['photo', 'appareil photo', 'caméra', 'camera', 'compact'], icone: '📷' },
  { mots: ['domotique', 'connecté', 'connecte'], icone: '🏠' }
];


const ICONE_DEFAUT_FAMILLE = '🔧';
const ICONE_DEFAUT_APPAREIL = '📦';


function trouverIcone(libelle, defaut) {
  const l = libelle.toLowerCase();
  for (const entry of ICONES_MOTSCLES) {
    if (entry.mots.some(mot => l.includes(mot))) return entry.icone;
  }
  return defaut;
}


function iconeFamille(nom) {
  return trouverIcone(nom, ICONE_DEFAUT_FAMILLE);
}


function iconeAppareil(nom) {
  return trouverIcone(nom, ICONE_DEFAUT_APPAREIL);
}


const REF_CACHE_KEY = 'bexpert_referentiel_v1';

function lireCacheReferentiel() {
  try {
    const raw = localStorage.getItem(REF_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.version !== 'number' || !Array.isArray(parsed.familles)) return null;
    return parsed;
  } catch (e) {
    return null;
  }
}

function ecrireCacheReferentiel(version, familles, symptomes, tests) {
  try {
    localStorage.setItem(REF_CACHE_KEY, JSON.stringify({ version, familles, symptomes, tests }));
  } catch (e) { /* stockage plein ou indisponible : on ignore */ }
}

function appliquerReferentiel(familles, symptomes, tests) {
  REFERENTIEL.familles = familles.map(fam => ({
    id: fam.id,
    code: fam.code,
    nom: fam.nom,
    categorie: fam.categorie === 'Electromenager' ? 'Électroménager' : 'Multimédia',
    produits: fam.produits || [],
    symptomes: symptomes
      .filter(s => s.famille_id === fam.id)
      .map(s => ({
        id: s.id,
        symptome: s.libelle,
        cause: s.cause_probable,
        orientation: s.orientation,
        tests: tests
          .filter(t => t.symptome_id === s.id)
          .map(t => t.libelle)
      }))
  }));


  renderCatTabs();
  renderFamilyGrid();
}


async function chargerReferentiel() {
  const grid = document.getElementById('familyGrid');
  grid.innerHTML = Array.from({ length: 8 }, () => `
    <div class="dg-skel"><i class="sk-icon"></i>
      <div class="sk-lines"><i class="sk-l1"></i><i class="sk-l2"></i></div>
    </div>`).join('');

  // 1. Affichage immédiat depuis le cache local (0 lecture Firestore).
  const cache = lireCacheReferentiel();
  if (cache) {
    appliquerReferentiel(cache.familles, cache.symptomes, cache.tests);
  }

  try {
    // 2. Une seule lecture : la version. Si inchangée, le cache suffit.
    const metaSnap = await db.collection('meta').doc('referentiel').get();
    const version = (metaSnap.exists && typeof metaSnap.data().version === 'number')
      ? metaSnap.data().version : 0;
    if (cache && cache.version === version) return;

    // 3. Version différente (ou pas de cache) : rechargement complet.
    const [famSnap, sympSnap, testsSnap] = await Promise.all([
      db.collection('familles').orderBy('ordre').get(),
      db.collection('symptomes').orderBy('ordre').get(),
      db.collection('tests').orderBy('ordre').get()
    ]);
    const familles = famSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const symptomes = sympSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const tests = testsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    ecrireCacheReferentiel(version, familles, symptomes, tests);
    appliquerReferentiel(familles, symptomes, tests);
  } catch (err) {
    if (!cache) {
      grid.innerHTML = '<div class="empty-state">Erreur de chargement du référentiel. Vérifiez la connexion.</div>';
    }
    console.error(err);
  }
}


function goToStep(step) {
  document.querySelectorAll('.step').forEach(s => s.classList.remove('active'));
  document.getElementById('step-' + step).classList.add('active');
  updateBreadcrumb(step);
  renderStepper(step);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}


const DG_STEPS = ['famille', 'appareil', 'symptome', 'checklist', 'result'];

function renderStepper(step) {
  const stepper = document.getElementById('stepper');
  if (!stepper) return;
  const currentIdx = DG_STEPS.indexOf(step);
  stepper.querySelectorAll('li').forEach(li => {
    const liIdx = DG_STEPS.indexOf(li.dataset.step);
    li.classList.toggle('is-current', li.dataset.step === step);
    li.classList.toggle('is-done', liIdx !== -1 && liIdx < currentIdx);
    const dot = li.querySelector('.dg-step-dot');
    if (dot) dot.textContent = (liIdx !== -1 && liIdx < currentIdx) ? '✓' : (liIdx + 1);
  });
}


function updateBreadcrumb(step) {
  const bc = document.getElementById('breadcrumb');
  const famille = REFERENTIEL.familles.find(f => f.id === state.familleId);
  let parts = [{ key: 'famille', label: '1. Famille produit' }];
  if (famille) parts.push({ key: 'appareil', label: '2. ' + famille.nom });
  if (state.appareil) parts.push({ key: 'symptome', label: '3. ' + state.appareil });
  if (state.symptomeIndex !== null && famille) parts.push({ key: 'checklist', label: '4. ' + famille.symptomes[state.symptomeIndex].symptome });
  if (step === 'result') parts.push({ key: 'result', label: '5. Résultat' });
  bc.innerHTML = parts.map(p => `<span class="${p.key === step ? 'active' : ''}">${p.label}</span>`).join('');
}


function renderCatTabs() {
  const cats = ["Tous", "Électroménager", "Multimédia"];
  document.getElementById('catTabs').innerHTML = cats.map(c =>
    `<div class="cat-tab ${state.categorie === c ? 'active' : ''}" onclick="setCategorie('${c}')">${c}</div>`
  ).join('');
}


function setCategorie(c) {
  state.categorie = c;
  renderCatTabs();
  renderFamilyGrid();
}


function renderFamilyGrid(filter = "") {
  const grid = document.getElementById('familyGrid');
  const f = filter.trim().toLowerCase();
  let familles = REFERENTIEL.familles.filter(fam => state.categorie === "Tous" || fam.categorie === state.categorie);
  if (f) {
    familles = familles.filter(fam =>
      fam.nom.toLowerCase().includes(f) ||
      fam.produits.some(p => p.toLowerCase().includes(f))
    );
  }
  if (familles.length === 0) {
    grid.innerHTML = `<div class="empty-state">Aucune famille ne correspond à votre recherche.</div>`;
    return;
  }
  grid.innerHTML = familles.map(fam => {
    return `
    <div class="card" onclick="selectFamille('${fam.id}')">
      <div class="card-icon">${iconeFamille(fam.nom)}</div>
      <div class="dg-card-body">
        <h3>${fam.nom}</h3>
      </div>
      <span class="dg-card-chevron">→</span>
    </div>
  `;}).join('');
}


document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('familySearch').addEventListener('input', e => renderFamilyGrid(e.target.value));
  renderStepper('famille');
  chargerReferentiel();
});


function selectFamille(id) {
  state.familleId = id;
  state.appareil = null;
  state.symptomeIndex = null;
  const famille = REFERENTIEL.familles.find(f => f.id === id);


  document.getElementById('appareilTitle').textContent = famille.nom;
  document.getElementById('appareilGrid').innerHTML = famille.produits.map(p => `
    <div class="card" onclick="selectAppareil('${p.replace(/'/g, "\\'")}')">
      <div class="dg-card-body">
        <h3>${p}</h3>
      </div>
      <span class="dg-card-chevron">→</span>
    </div>
  `).join('');


  goToStep('appareil');
}


function selectAppareil(nom) {
  state.appareil = nom;
  const famille = REFERENTIEL.familles.find(f => f.id === state.familleId);
  // Symptômes applicables à cet appareil : champ `appareils` vide/absent = tous.
  state.symptomeIndexes = famille.symptomes
    .map((s, i) => i)
    .filter(i => {
      const a = famille.symptomes[i].appareils;
      return !Array.isArray(a) || a.length === 0 || a.includes(nom);
    });
  document.getElementById('symptomTitle').textContent = famille.nom + " — " + nom;
  document.getElementById('symptomSub').textContent = "Appareil sélectionné : " + nom;
  document.getElementById('symptomList').innerHTML = state.symptomeIndexes.length === 0
    ? `<div class="empty-state">Aucun symptôme pour cet appareil. Utilise la recherche IA ci-dessus.</div>`
    : state.symptomeIndexes.map((realIdx, i) => {
      const s = famille.symptomes[realIdx];
      return `
    <div class="symptom-item" onclick="selectSymptome(${realIdx})">
      <span class="dg-sym-num">${i + 1}</span>
      <span>${s.symptome}</span>
      <span class="arrow">→</span>
    </div>
  `;}).join('');
  goToStep('symptome');
}


function selectSymptome(index) {
  state.symptomeIndex = index;
  state.checked = {};
  const famille = REFERENTIEL.familles.find(f => f.id === state.familleId);
  const symptome = famille.symptomes[index];
  if (!Array.isArray(symptome._aiTests)) symptome._aiTests = [];
  document.getElementById('checklistTitle').textContent = symptome.symptome;
  document.getElementById('aiTestsResult').innerHTML = '';
  const btn = document.getElementById('aiTestsBtn');
  if (btn) {
    btn.disabled = false;
    btn.classList.remove('is-loading');
    btn.textContent = symptome._aiTests.length > 0 ? '✨ Suggérer à nouveau' : '✨ Suggérer des vérifications';
  }
  renderChecklist();
  document.getElementById('confirmBreakdown').disabled = true;
  updateCheckProgress();
  goToStep('checklist');
}


function renderChecklist() {
  const famille = REFERENTIEL.familles.find(f => f.id === state.familleId);
  const symptome = famille.symptomes[state.symptomeIndex];
  const nbIA = symptome._aiTests.length;
  const debutIA = symptome.tests.length - nbIA;
  document.getElementById('checklistItems').innerHTML = symptome.tests.map((t, i) => {
    const estIA = i >= debutIA;
    return `
    <li class="check-item${state.checked[i] ? ' checked' : ''}${estIA ? ' ai-test' : ''}" id="check-${i}" onclick="toggleCheck(${i})">
      <div class="check-box">✓</div>
      <div class="check-label">${t}${estIA ? ' <span class="ai-test-badge">✨ IA</span>' : ''}</div>
    </li>
  `;}).join('');
}


async function suggererTestsIA() {
  const famille = REFERENTIEL.familles.find(f => f.id === state.familleId);
  const symptome = famille.symptomes[state.symptomeIndex];
  const btn = document.getElementById('aiTestsBtn');
  const resultEl = document.getElementById('aiTestsResult');

  btn.disabled = true;
  btn.classList.add('is-loading');
  resultEl.innerHTML = '<p class="ai-tests-loading">Analyse de la panne en cours...</p>';

  try {
    const response = await fetch('/api/suggest-tests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        appareil: state.appareil,
        symptome: symptome.symptome,
        cause: symptome.cause || '',
        tests: symptome.tests
      })
    });
    const data = await response.json();

    if (!data.ok || !Array.isArray(data.tests) || data.tests.length === 0) {
      resultEl.innerHTML = `<p class="ai-tests-error">${data.error || 'Aucune suggestion pour le moment.'}</p>`;
      return;
    }

    const existants = new Set(symptome.tests.map(t => t.trim().toLowerCase()));
    const nouvelles = data.tests
      .map(t => (typeof t === 'string' ? t.trim() : ''))
      .filter(t => t && !existants.has(t.toLowerCase()));

    if (nouvelles.length === 0) {
      resultEl.innerHTML = '<p class="ai-tests-empty">Le référentiel couvre déjà cette panne, rien à ajouter.</p>';
      return;
    }

    nouvelles.forEach(t => {
      symptome.tests.push(t);
      symptome._aiTests.push(t);
    });
    renderChecklist();
    updateCheckProgress();
    resultEl.innerHTML = `<p class="ai-tests-ok">✓ ${nouvelles.length} vérification${nouvelles.length > 1 ? 's' : ''} ajoutée${nouvelles.length > 1 ? 's' : ''} à la liste.</p>`;
  } catch (err) {
    console.error('Erreur suggestions tests:', err);
    resultEl.innerHTML = '<p class="ai-tests-error">Erreur de connexion. Réessayez.</p>';
  } finally {
    btn.disabled = false;
    btn.classList.remove('is-loading');
    btn.textContent = '✨ Suggérer à nouveau';
  }
}


function updateCheckProgress() {
  const famille = REFERENTIEL.familles.find(f => f.id === state.familleId);
  const total = famille ? famille.symptomes[state.symptomeIndex].tests.length : 0;
  const done = Object.values(state.checked).filter(Boolean).length;
  const fill = document.getElementById('checkProgressFill');
  const label = document.getElementById('checkProgressLabel');
  if (fill) {
    fill.style.width = total ? Math.round((done / total) * 100) + '%' : '0';
    fill.classList.toggle('is-ready', done > 0);
  }
  if (label) label.textContent = done === 0
    ? 'Aucun test coché'
    : done + ' test' + (done > 1 ? 's' : '') + ' réalisé' + (done > 1 ? 's' : '') + ' sur ' + total;
}


function toggleCheck(i) {
  state.checked[i] = !state.checked[i];
  document.getElementById('check-' + i).classList.toggle('checked', state.checked[i]);
  const doneCount = Object.values(state.checked).filter(Boolean).length;
  document.getElementById('confirmBreakdown').disabled = doneCount < 1;
  updateCheckProgress();
}


function markResolved() {
  renderResult(true);
  goToStep('result');
}


function showResult() {
  renderResult(false);
  goToStep('result');
}


function formatDateFr() {
  const d = new Date();
  return d.toLocaleDateString('fr-FR') + ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}


function getTestsRealises(symptome) {
  return symptome.tests.filter((t, i) => state.checked[i]);
}


function buildDiagnosticTexteResolu(famille, appareil, symptome, commentaire) {
  let texte = `DIAGNOSTIC B'EXPERT SAV — ${formatDateFr()}\n`;
  texte += `================================================\n\n`;
  texte += `Appareil : ${appareil} (${famille.nom})\n`;
  texte += `Libellé de la panne : ${symptome.symptome}\n\n`;
  texte += `Vérification technique :\n`;
  symptome.tests.forEach((t, i) => {
    texte += `  ${i + 1}. ${t}\n`;
  });
  texte += `\nPanne constatée : NON — résolue lors du pré-diagnostic en magasin\n`;
  texte += `Conclusion : aucune panne avérée, dossier à classer en résolu \n`;
  if (commentaire && commentaire.trim()) {
    texte += `\nCommentaire : ${commentaire.trim()}\n`;
  }
  return texte;
}


function buildDiagnosticTextePanne(famille, appareil, symptome, commentaire) {
  const testsRealises = getTestsRealises(symptome);
  let texte = `DIAGNOSTIC B'EXPERT SAV — ${formatDateFr()}\n`;
  texte += `================================================\n\n`;
  texte += `Appareil : ${appareil} (${famille.nom})\n`;
  texte += `Libellé de la panne : ${symptome.symptome}\n\n`;
  texte += `Vérification technique (tests réalisés n'ayant pas résolu le problème) :\n`;
  testsRealises.forEach((t, i) => {
    texte += `  ${i + 1}. ${t}\n`;
  });
  texte += `\nPanne constatée : OUI — confirmée après réalisation des tests de pré-diagnostic ci-dessus\n`;
  if (commentaire && commentaire.trim()) {
    texte += `\nCommentaire : ${commentaire.trim()}\n`;
  }
  return texte;
}


function renderResult(resolved) {
  const famille = REFERENTIEL.familles.find(f => f.id === state.familleId);
  const symptome = famille.symptomes[state.symptomeIndex];
  const appareil = state.appareil;
  const container = document.getElementById('resultContent');


  if (resolved) {
    const texteInitial = buildDiagnosticTexteResolu(famille, appareil, symptome, '');
    container.innerHTML = `
      <div class="result-box resolved">
        <span class="result-badge resolved">✓ Résolu</span>
        <h2>Problème résolu sans SAV</h2>
        <p>Un des tests de pré-diagnostic a permis de résoudre le problème du client. Aucune panne n'est constatée : ce diagnostic peut être copié dans votre logiciel pour la gestion des NFF et dossiers résolus.</p>
      </div>
      <div class="summary-box">
        <strong>Récapitulatif</strong>
        <div style="margin-top:8px">Famille : ${famille.nom}<br>Appareil : ${appareil}<br>Symptôme initial : ${symptome.symptome}</div>
      </div>
      <textarea id="notes" placeholder="Commentaire optionnel (précisions sur la résolution, remarques client...)" oninput="rafraichirApercu(false)"></textarea>
      <div class="copy-preview" id="copyPreview">${texteInitial}</div>
      <p class="dg-next-step"><span>📋</span> Copie / Colle le compte rendu dans le dossier du produit puis passe-le en résolu.</p>
      <div class="action-row">
        <button class="btn btn-copy" id="copyBtn" onclick="copierDiagnostic(false)">📋 Copier le diagnostic</button>
        <button class="btn btn-primary" onclick="resetAll()">Nouveau diagnostic</button>
      </div>
    `;
    return;
  }


  const info = ORIENTATIONS_INFO[symptome.orientation];
  const testsRealises = getTestsRealises(symptome);
  const testsFaits = testsRealises.map(t => `<li>${t}</li>`).join('');
  const texteInitial = buildDiagnosticTextePanne(famille, appareil, symptome, '');


  container.innerHTML = `
    <div class="result-box ${info.cls}">
      <span class="result-badge ${info.cls}">⚠ Panne confirmée</span>
      <h2>${info.label}</h2>
      <p class="cause">Diagnostic probable : ${symptome.cause}</p>
    </div>
    <div class="summary-box">
      <strong>Récapitulatif du diagnostic</strong>
      <div style="margin-top:8px">
        Famille : ${famille.nom}<br>
        Appareil : ${appareil}<br>
        Symptôme : ${symptome.symptome}<br>
        Tests réalisés n'ayant pas résolu le problème :
      </div>
      <ul>${testsFaits}</ul>
    </div>
    <textarea id="notes" placeholder="Commentaire optionnel (numéro de série, remarques client...)" oninput="rafraichirApercu(true)"></textarea>
    <div class="copy-preview" id="copyPreview">${texteInitial}</div>
    <p class="dg-next-step"><span>📋</span> Copie / Colle le compte rendu dans le dossier du produit puis déclenche le SAV.</p>
    <div class="action-row">
      <button class="btn btn-secondary" onclick="resetAll()">Annuler</button>
      <button class="btn btn-copy" id="copyBtn" onclick="copierDiagnostic(true)">📋 Copier le diagnostic</button>
    </div>
  `;
}


function rafraichirApercu(panneConstatee) {
  const famille = REFERENTIEL.familles.find(f => f.id === state.familleId);
  const symptome = famille.symptomes[state.symptomeIndex];
  const commentaire = document.getElementById('notes') ? document.getElementById('notes').value : '';
  const texte = panneConstatee
    ? buildDiagnosticTextePanne(famille, state.appareil, symptome, commentaire)
    : buildDiagnosticTexteResolu(famille, state.appareil, symptome, commentaire);
  document.getElementById('copyPreview').textContent = texte;
}


function copierDiagnostic(panneConstatee) {
  const famille = REFERENTIEL.familles.find(f => f.id === state.familleId);
  const symptome = famille.symptomes[state.symptomeIndex];
  const commentaire = document.getElementById('notes') ? document.getElementById('notes').value : '';
  const texte = panneConstatee
    ? buildDiagnosticTextePanne(famille, state.appareil, symptome, commentaire)
    : buildDiagnosticTexteResolu(famille, state.appareil, symptome, commentaire);


  navigator.clipboard.writeText(texte).then(() => {
    const btn = document.getElementById('copyBtn');
    const original = btn.textContent;
    btn.textContent = '✓ Copié dans le presse-papiers';
    btn.classList.add('copied');
    setTimeout(() => {
      btn.textContent = original;
      btn.classList.remove('copied');
    }, 2000);
  }).catch(err => {
    console.error('Erreur copie presse-papiers:', err);
    alert("Impossible de copier automatiquement. Sélectionnez le texte manuellement.");
  });
}


function resetAll() {
  state = { categorie: "Tous", familleId: null, appareil: null, symptomeIndex: null, symptomeIndexes: [], checked: {} };
  document.getElementById('familySearch').value = '';
  renderCatTabs();
  renderFamilyGrid();
  goToStep('famille');
}

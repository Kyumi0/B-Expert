/* =========================================================
   B'EXPERT SAV — Aide au diagnostic par IA (Groq)
   Appel via la fonction serverless Vercel /api/suggest-symptom
   qui protege la cle API Groq (jamais exposee au client).
   ========================================================= */

async function suggererSymptomeIA() {
  const description = document.getElementById('aiDescription').value.trim();
  const resultEl = document.getElementById('aiResult');
  const btn = document.getElementById('aiSuggestBtn');

  if (!description) {
    resultEl.innerHTML = '<p class="ai-error">Décrivez la panne avant de lancer la suggestion.</p>';
    return;
  }

  const famille = REFERENTIEL.familles.find(f => f.id === state.familleId);
  if (!famille || famille.symptomes.length === 0) {
    resultEl.innerHTML = '<p class="ai-error">Aucun symptôme disponible pour cette famille.</p>';
    return;
  }

  const symptomesLibelles = famille.symptomes.map(s => s.symptome);

  btn.disabled = true;
  btn.textContent = 'Analyse...';
  resultEl.innerHTML = '<p class="ai-loading">🤖 Analyse de la description en cours...</p>';

  try {
    const response = await fetch('/api/suggest-symptom', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description, symptomes: symptomesLibelles })
    });

    const data = await response.json();

    if (!data.ok) {
      resultEl.innerHTML = `<p class="ai-error">Erreur : ${data.error || 'suggestion indisponible'}</p>`;
      return;
    }

    const { index, confiance, explication, piste } = data.suggestion;

    const symptomeValide = index !== undefined && index !== null && index >= 0 && index < symptomesLibelles.length;

    if (symptomeValide) {
      const symptomeSuggere = symptomesLibelles[index];
      const niveauConfiance = confiance || 'moyenne';

      resultEl.innerHTML = `
        <div class="ai-suggestion ${niveauConfiance}">
          <div class="ai-suggestion-text">
            <div class="ai-suggestion-title">${symptomeSuggere} <span class="ai-confidence-badge ${niveauConfiance}">${niveauConfiance}</span></div>
            <div class="ai-suggestion-meta">${explication || ''}</div>
          </div>
          <button class="btn btn-primary btn-sm" onclick="selectSymptome(${index})">Utiliser ce symptôme →</button>
        </div>
      `;
      return;
    }

    if (piste && piste.cause_probable) {
      renderPisteIA(piste, explication, resultEl);
      return;
    }

    resultEl.innerHTML = `<p class="ai-empty">Aucun symptôme existant ne correspond clairement. ${explication || ''} Parcourez la liste ci-dessous ou reformulez la description.</p>`;
  } catch (err) {
    console.error('Erreur suggestion IA:', err);
    resultEl.innerHTML = '<p class="ai-error">Erreur de connexion au service IA. Réessayez ou parcourez la liste manuellement.</p>';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Suggérer';
  }
}

function renderPisteIA(piste, explication, resultEl) {
  const tests = Array.isArray(piste.tests) ? piste.tests : [];
  const orientation = piste.orientation || 'indetermine';
  const orientationLabel = orientation === 'atelier' ? 'Piste atelier'
    : orientation === 'echange' ? 'Piste échange'
    : 'Orientation indéterminée';

  window.__pisteIA = {
    cause_probable: piste.cause_probable,
    tests: tests,
    orientation: orientation
  };

  resultEl.innerHTML = `
    <div class="ai-piste">
      <div class="ai-piste-header">
        <span class="ai-piste-badge">Non référencé — piste IA à valider</span>
        <span class="ai-confidence-badge ${orientation === 'indetermine' ? 'moyenne' : orientation}">${orientationLabel}</span>
      </div>
      <p class="ai-piste-explication">${explication || 'Aucun symptôme existant ne correspond à cette description.'}</p>
      <p class="ai-piste-cause"><strong>Cause probable suggérée :</strong> ${piste.cause_probable}</p>
      ${tests.length ? `
        <p class="ai-piste-tests-label"><strong>Tests suggérés :</strong></p>
        <ul class="ai-piste-tests" id="aiPisteTestsList">
          ${tests.map((t, i) => `
            <li>
              <label class="ai-piste-test-item">
                <input type="checkbox" data-idx="${i}" onchange="toggleTestIA(${i})">
                <span>${t}</span>
              </label>
            </li>
          `).join('')}
        </ul>
      ` : ''}
      <p class="ai-piste-warning">⚠️ Cette piste est générée par l'IA et n'est pas validée dans le référentiel officiel. Cochez les tests réalisés qui n'ont pas résolu le problème, puis confirmez si besoin.</p>
      <div class="ai-piste-actions">
        <button class="btn btn-secondary btn-sm" onclick="resoluParTestIA()">✓ Résolu par un test</button>
        <button class="btn btn-primary btn-sm" id="aiConfirmPisteBtn" onclick="confirmerPisteIA()" disabled>Confirmer cette piste →</button>
      </div>
    </div>
  `;

  window.__pisteTestsCoches = new Set();
}

function toggleTestIA(idx) {
  if (!window.__pisteTestsCoches) window.__pisteTestsCoches = new Set();
  if (window.__pisteTestsCoches.has(idx)) {
    window.__pisteTestsCoches.delete(idx);
  } else {
    window.__pisteTestsCoches.add(idx);
  }
  const btn = document.getElementById('aiConfirmPisteBtn');
  if (btn) btn.disabled = window.__pisteTestsCoches.size === 0;
}

function resoluParTestIA() {
  const resultEl = document.getElementById('aiResult');
  resultEl.innerHTML = '<p class="ai-empty">✓ Problème résolu grâce à un test suggéré par l\'IA. Aucune panne à enregistrer.</p>';
  window.__pisteIA = null;
  window.__pisteTestsCoches = null;
}

function confirmerPisteIA() {
  if (!window.__pisteIA || !window.__pisteTestsCoches || window.__pisteTestsCoches.size === 0) return;

  const piste = window.__pisteIA;
  const testsCoches = Array.from(window.__pisteTestsCoches).map(i => piste.tests[i]);
  const description = document.getElementById('aiDescription').value.trim();
  const famille = REFERENTIEL.familles.find(f => f.id === state.familleId);
  const appareil = famille?.appareils?.find(a => a.id === state.appareilId);

  const orientationLabel = piste.orientation === 'atelier' ? 'Atelier recommandé'
    : piste.orientation === 'echange' ? 'Échange recommandé'
    : 'Orientation à déterminer par le SAV';

  const texte = `DIAGNOSTIC (piste IA - non référencée)
Famille : ${famille?.nom || ''}
Appareil : ${appareil?.nom || ''}
Symptôme décrit : ${description}
Cause probable (IA) : ${piste.cause_probable}
Tests réalisés sans résolution :
${testsCoches.map(t => '- ' + t).join('\n')}
Orientation suggérée : ${orientationLabel}
Diagnostic généré par IA, non présent dans le référentiel officiel - à valider par un technicien.`;

  const resultEl = document.getElementById('aiResult');
  resultEl.innerHTML = `
    <div class="ai-piste">
      <div class="ai-piste-header">
        <span class="ai-piste-badge">Piste IA confirmée</span>
      </div>
      <pre class="ai-piste-final-text">${texte}</pre>
      <button class="btn btn-primary btn-sm" onclick="copierPisteIA(this)">📋 Copier le texte</button>
    </div>
  `;
  resultEl.dataset.texteFinal = texte;
}

function copierPisteIA(btn) {
  const resultEl = document.getElementById('aiResult');
  const texte = resultEl.dataset.texteFinal || '';
  navigator.clipboard.writeText(texte).then(() => {
    const original = btn.textContent;
    btn.textContent = '✓ Copié !';
    setTimeout(() => { btn.textContent = original; }, 1500);
  });
}

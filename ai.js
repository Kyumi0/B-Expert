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

    const { index, confiance, explication } = data.suggestion;

    if (index === -1 || index === undefined || index < 0 || index >= symptomesLibelles.length) {
      resultEl.innerHTML = `<p class="ai-empty">Aucun symptôme existant ne correspond clairement. ${explication || ''} Parcourez la liste ci-dessous ou reformulez la description.</p>`;
      return;
    }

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
  } catch (err) {
    console.error('Erreur suggestion IA:', err);
    resultEl.innerHTML = '<p class="ai-error">Erreur de connexion au service IA. Réessayez ou parcourez la liste manuellement.</p>';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Suggérer';
  }
}

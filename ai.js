/* =========================================================
   B'EXPERT SAV — Recherche assistee de symptome
   Appel via la fonction serverless Vercel /api/suggest-symptom
   qui protege la cle API cote serveur (jamais exposee au client).
   Le resultat s'integre au flux normal (selectSymptome / showResult)
   pour produire un diagnostic strictement identique aux diagnostics
   references, y compris quand le symptome n'existe pas encore.
   ========================================================= */

document.addEventListener('DOMContentLoaded', () => {
  const input = document.getElementById('aiDescription');
  if (input) {
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        suggererSymptomeIA();
      }
    });
  }
});

async function suggererSymptomeIA() {
  const description = document.getElementById('aiDescription').value.trim();
  const resultEl = document.getElementById('aiResult');
  const btn = document.getElementById('aiSuggestBtn');

  if (!description) {
    resultEl.innerHTML = '<p class="ai-error">Décrivez la panne avant de lancer la recherche.</p>';
    return;
  }

  const famille = REFERENTIEL.familles.find(f => f.id === state.familleId);
  if (!famille || famille.symptomes.length === 0) {
    resultEl.innerHTML = '<p class="ai-error">Aucun symptôme disponible pour cette famille.</p>';
    return;
  }

  const symptomesLibelles = famille.symptomes.map(s => s.symptome);

  btn.disabled = true;
  btn.classList.add('is-loading');
  btn.textContent = 'Recherche...';
  resultEl.innerHTML = '<p class="ai-loading">Recherche du symptôme correspondant...</p>';

  try {
    const response = await fetch('/api/suggest-symptom', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description, symptomes: symptomesLibelles })
    });

    const data = await response.json();

    if (!data.ok) {
      resultEl.innerHTML = `<p class="ai-error">${data.error || 'Recherche indisponible pour le moment.'}</p>`;
      return;
    }

    const { index, piste } = data.suggestion;
    const symptomeValide = index !== undefined && index !== null && index >= 0 && index < symptomesLibelles.length;

    if (symptomeValide) {
      resultEl.innerHTML = '';
      selectSymptome(index);
      return;
    }

    if (piste && piste.cause_probable) {
      const testsPiste = Array.isArray(piste.tests) ? piste.tests : [];
      const orientationPiste = ['atelier', 'echange', 'hors_garantie'].includes(piste.orientation)
        ? piste.orientation
        : 'atelier';

      const symptomeGenere = {
        id: null,
        symptome: description.charAt(0).toUpperCase() + description.slice(1),
        cause: piste.cause_probable,
        orientation: orientationPiste,
        tests: testsPiste
      };

      const indexGenere = famille.symptomes.length;
      famille.symptomes.push(symptomeGenere);

      resultEl.innerHTML = '';
      selectSymptome(indexGenere);
      return;
    }

    resultEl.innerHTML = '<p class="ai-empty">Aucun symptôme correspondant trouvé. Parcourez la liste ci-dessous ou reformulez la description.</p>';
  } catch (err) {
    console.error('Erreur recherche symptome:', err);
    resultEl.innerHTML = '<p class="ai-error">Erreur de connexion. Réessayez ou parcourez la liste manuellement.</p>';
  } finally {
    btn.disabled = false;
    btn.classList.remove('is-loading');
    btn.textContent = 'Suggérer';
  }
}

const tenseOrder = ['Présent', 'Imparfait', 'Passé composé', 'Futur simple'];
const personOrder = ['io', 'tu', 'lui', 'noi', 'voi', 'loro'];
const questionCounts = [10, 20, 30, 50];

const tenseMap = { Présent: 'Présent', Imparfait: 'Imparfait', 'Passé composé': 'Passé composé', 'Futur simple': 'Futur simple' };
const personMap = { io: 'io', tu: 'tu', lui: 'lui', noi: 'noi', voi: 'voi', loro: 'loro' };
const allPersons = Object.keys(personMap);
let allTenses = Object.keys(tenseMap);

let categoryMeta = {};
let verbData = [];
let verbGroups = [];

function getPersonKeyFromForm(form) {
  if (!form || typeof form !== 'object') {
    return 'lui';
  }

  const personValue = Number(form.person ?? 0);
  const numberValue = String(form.number || '').toLowerCase();
  const genderValue = String(form.gender || '').toLowerCase();

  if (personValue === 1 || form.person === '1') return numberValue === 'plural' ? 'noi' : 'io';
  if (personValue === 2 || form.person === '2') return numberValue === 'plural' ? 'voi' : 'tu';
  if (personValue === 3 || form.person === '3') return genderValue === 'f' ? 'lei' : 'lui';
  if (personValue === 4 || form.person === '4') return 'noi';
  if (personValue === 5 || form.person === '5') return 'voi';
  if (personValue === 6 || form.person === '6') return genderValue === 'f' ? 'loro_f' : 'loro';

  const text = String(form.person || '').toLowerCase();
  if (text === 'io' || text === 'je') return 'io';
  if (text === 'tu') return 'tu';
  if (text === 'lui') return 'lui';
  if (text === 'lei') return 'lei';
  if (text === 'noi') return 'noi';
  if (text === 'voi') return 'voi';
  if (text === 'loro') return 'loro';
  if (text === 'loro_f') return 'loro_f';

  return numberValue === 'plural' ? 'loro' : 'lui';
}

function normalizeLinguisticData(rawData) {
  if (!rawData || !Array.isArray(rawData.verbs) || rawData.verbs.length === 0) {
    return null;
  }

  const normalizedCategories = Array.isArray(rawData.categories) && rawData.categories.length > 0
    ? rawData.categories.reduce((accumulator, category) => {
        accumulator[category.id] = { label: category.label, verbs: category.verbs || [] };
        return accumulator;
      }, {})
    : {};

  const processedVerbs = rawData.verbs.map((verb) => {
    const forms = (verb.forms || []).map((form) => ({
      ...form,
      person: Number(form.person ?? 0),
      number: String(form.number ?? 'singular'),
      gender: form.gender ?? null,
      tense: form.tense || 'Présent',
      verb: form.verb || verb.infinitive,
      italian: String(form.italian || ''),
      french: String(form.french || ''),
    }));

    const categoryId = verb.category || Object.keys(normalizedCategories).find((id) => (normalizedCategories[id].verbs || []).includes(verb.infinitive)) || 'uncategorized';

    return {
      infinitive: verb.infinitive,
      italian: verb.italian || '',
      category: categoryId,
      forms,
    };
  });

  const mergedCategories = { ...normalizedCategories };
  processedVerbs.forEach((verb) => {
    if (!mergedCategories[verb.category]) {
      mergedCategories[verb.category] = { label: verb.category, verbs: [] };
    }
    if (!mergedCategories[verb.category].verbs.includes(verb.infinitive)) {
      mergedCategories[verb.category].verbs.push(verb.infinitive);
    }
  });

  const allTenseNames = Array.from(new Set(processedVerbs.flatMap((verb) => (verb.forms || []).map((form) => form.tense))));

  return {
    categoryMeta: mergedCategories,
    verbData: processedVerbs,
    verbGroups: Object.entries(mergedCategories).map(([id, metadata]) => ({
      id,
      label: metadata.label,
      verbs: processedVerbs.filter((verb) => verb.category === id).map((verb) => ({
        infinitive: verb.infinitive,
        italian: verb.italian,
        category: verb.category,
      })),
    })),
    allTenses: allTenseNames,
  };
}

function applyLinguisticData(rawData) {
  const normalized = normalizeLinguisticData(rawData);
  if (!normalized) {
    return false;
  }

  categoryMeta = normalized.categoryMeta;
  verbData = normalized.verbData;
  verbGroups = normalized.verbGroups;
  allTenses = normalized.allTenses;
  return true;
}

function loadLinguisticDataSync() {
  if (typeof require === 'function' && typeof module !== 'undefined' && module.exports) {
    const fs = require('node:fs');
    const path = require('node:path');
    const dataFilePath = path.join(__dirname, 'data', 'french-verbs.json');

    if (fs.existsSync(dataFilePath)) {
      return JSON.parse(fs.readFileSync(dataFilePath, 'utf8'));
    }
  }

  return null;
}

async function loadLinguisticDataAsync() {
  if (typeof fetch !== 'function') {
    return false;
  }

  try {
    const response = await fetch('./data/french-verbs.json');
    if (!response.ok) {
      return false;
    }
    const rawData = await response.json();
    return applyLinguisticData(rawData);
  } catch (error) {
    return false;
  }
}

const dataLoadResult = loadLinguisticDataSync();
if (dataLoadResult) {
  applyLinguisticData(dataLoadResult);
}

function ensureLoadedSelectionUI() {
  if (verbGroups.length > 0 && (!elements.verbGroupsContainer || elements.verbGroupsContainer.children.length === 0)) {
    initializeExerciseConfig();
    return;
  }

  if (verbGroups.length === 0 && typeof document !== 'undefined' && typeof fetch === 'function') {
    loadLinguisticDataAsync().then((loaded) => {
      if (loaded) {
        initializeExerciseConfig();
      }
    }).catch(() => {});
  }
}

const state = {
  selectedVerbIds: new Set(),
  selectedTenseNames: new Set(),
  selectedQuestionCount: 20,
  quizTotal: 20,
  quizQuestions: [],
  currentQuestionIndex: 0,
  score: 0,
  correctAnswers: 0,
  incorrectAnswers: 0,
  currentQuestion: null,
  isAnswered: false,
  answerSpeechPlayed: false,
  studyVerb: 'être',
  studyTense: 'Présent',
  isConjugationVisible: false,
};

const elements = {
  startExerciseButton: document.getElementById('startExerciseButton'),
learnSentencesButton: document.getElementById('learnSentencesButton'),
  verbGroupsContainer: typeof document !== 'undefined' ? document.getElementById('verbGroupsContainer') : null,
  tenseSelectionContainer: typeof document !== 'undefined' ? document.getElementById('tenseSelectionContainer') : null,
  questionCountContainer: typeof document !== 'undefined' ? document.getElementById('questionCountContainer') : null,
  startExerciseButton: typeof document !== 'undefined' ? document.getElementById('startExerciseButton') : null,
  homeScreen: typeof document !== 'undefined' ? document.getElementById('homeScreen') : null,
  quizScreen: typeof document !== 'undefined' ? document.getElementById('quizScreen') : null,
  resultsScreen: typeof document !== 'undefined' ? document.getElementById('resultsScreen') : null,
  studyScreen: typeof document !== 'undefined' ? document.getElementById('studyScreen') : null,
  backToHomeButton: typeof document !== 'undefined' ? document.getElementById('backToHomeButton') : null,
  openStudyScreenButton: typeof document !== 'undefined' ? document.getElementById('openStudyScreenButton') : null,
  studyBackButton: typeof document !== 'undefined' ? document.getElementById('studyBackButton') : null,
  questionCounter: typeof document !== 'undefined' ? document.getElementById('questionCounter') : null,
  questionTotal: typeof document !== 'undefined' ? document.getElementById('questionTotal') : null,
  scorePill: typeof document !== 'undefined' ? document.getElementById('scorePill') : null,
  questionPrompt: typeof document !== 'undefined' ? document.getElementById('questionPrompt') : null,
questionMeta: typeof document !== 'undefined' ? document.getElementById('questionMeta') : null,
  answerInput: typeof document !== 'undefined' ? document.getElementById('answerInput') : null,
  submitAnswerButton: typeof document !== 'undefined' ? document.getElementById('submitAnswerButton') : null,
  showConjugationButton: typeof document !== 'undefined' ? document.getElementById('showConjugationButton') : null,
  conjugationSheet: typeof document !== 'undefined' ? document.getElementById('conjugationSheet') : null,
  nextQuestionButton: typeof document !== 'undefined' ? document.getElementById('nextQuestionButton') : null,
  feedbackRow: typeof document !== 'undefined' ? document.getElementById('feedbackRow') : null,
  feedback: typeof document !== 'undefined' ? document.getElementById('feedback') : null,
  answerPronunciationButton: typeof document !== 'undefined' ? document.getElementById('answerPronunciationButton') : null,
  finalScore: typeof document !== 'undefined' ? document.getElementById('finalScore') : null,
  finalTotal: typeof document !== 'undefined' ? document.getElementById('finalTotal') : null,
  finalPercentage: typeof document !== 'undefined' ? document.getElementById('finalPercentage') : null,
  correctCount: typeof document !== 'undefined' ? document.getElementById('correctCount') : null,
  incorrectCount: typeof document !== 'undefined' ? document.getElementById('incorrectCount') : null,
  newExerciseButton: typeof document !== 'undefined' ? document.getElementById('newExerciseButton') : null,
  studyVerbSelect: typeof document !== 'undefined' ? document.getElementById('studyVerbSelect') : null,
  studyTenseSelect: typeof document !== 'undefined' ? document.getElementById('studyTenseSelect') : null,
  studyConjugationCard: typeof document !== 'undefined' ? document.getElementById('studyConjugationCard') : null,
};

const persons = [
  { key: 'io', italian: 'io' },
  { key: 'tu', italian: 'tu' },
  { key: 'lui', italian: 'lui' },
  { key: 'lei', italian: 'lei' },
  { key: 'noi', italian: 'noi' },
  { key: 'voi', italian: 'voi' },
  { key: 'loro', italian: 'loro' },
  { key: 'loro_f', italian: 'loro' },
];

const frenchPersonLabels = {
  io: 'je',
  tu: 'tu',
  lui: 'il',
  lei: 'elle',
  noi: 'nous',
  voi: 'vous',
  loro: 'ils',
  loro_f: 'elles',
};

function getCategories() {
  return verbGroups.map((group) => ({
    id: group.id,
    label: group.label,
    verbs: group.verbs.map((verb) => ({ id: verb.infinitive, infinitive: verb.infinitive, italian: verb.italian, category: verb.category }))
  }));
}

function getCategoryVerbIds(categoryId) {
  return verbData.filter((verb) => verb.category === categoryId).map((verb) => verb.infinitive);
}

function getVerbIdsByCategory(categoryId) {
  return getCategoryVerbIds(categoryId);
}

function getSelectedVerbIds() {
  return Array.from(state.selectedVerbIds);
}

function getSelectedTenses() {
  return Array.from(state.selectedTenseNames);
}

function getQuestionCount() {
  return state.selectedQuestionCount;
}

function getQuizTotal() {
  return Number.isInteger(state.quizTotal) && state.quizTotal > 0 ? state.quizTotal : Number(state.selectedQuestionCount) || 0;
}

function formatConjugationRow(personKey, formValue) {
  const cleanValue = String(formValue || '').trim();
  return cleanValue;
}

function getVerbData(verbInfinitive) {
  return verbData.find((entry) => entry.infinitive === verbInfinitive) || null;
}

function sortFormsForDisplay(forms) {
  return [...forms].sort((left, right) => {
    if (left.number !== right.number) {
      return left.number === 'singular' ? -1 : 1;
    }
    if (left.person !== right.person) {
      return left.person - right.person;
    }
    if ((left.gender || 'null') !== (right.gender || 'null')) {
      return String(left.gender || 'null').localeCompare(String(right.gender || 'null'));
    }
    return String(left.french || '').localeCompare(String(right.french || ''));
  });
}

function getConjugationRows(verbInfinitive, tenseName) {
  const verb = getVerbData(verbInfinitive);
  if (!verb) {
    return [];
  }

  const forms = sortFormsForDisplay((verb.forms || []).filter((form) => form.tense === tenseName));
  if (!forms.length) {
    return [];
  }

  return forms.map((form) => {
    const key = getPersonKeyFromForm(form);
    return {
      key,
      label: frenchPersonLabels[key] || form.italian || form.person,
      value: String(form.french || '').trim(),
      rawValue: String(form.french || '').trim(),
      italian: String(form.italian || '').trim(),
      french: String(form.french || '').trim(),
      gender: form.gender || null,
      form,
    };
  });
}

function getStudyCardData(verbInfinitive, tenseName) {
  const verb = getVerbData(verbInfinitive);
  if (!verb) {
    return null;
  }

  const rows = getConjugationRows(verbInfinitive, tenseName);

  return {
    infinitive: verb.infinitive,
    italian: verb.italian,
    tense: tenseName,
    rows,
  };
}

function setQuestionCount(value) {
  state.selectedQuestionCount = Number(value);
  state.quizTotal = state.selectedQuestionCount;
  renderQuestionCountSelection();
  updateStartButtonState();
}

function setSelectedVerbs(verbIds) {
  state.selectedVerbIds.clear();
  verbIds.forEach((id) => state.selectedVerbIds.add(id));
  renderVerbSelection();
  updateStartButtonState();
}

function setSelectedTenses(tenses) {
  state.selectedTenseNames.clear();
  tenses.forEach((tense) => state.selectedTenseNames.add(tense));
  renderTenseSelection();
  updateStartButtonState();
}

function getCategorySelectionState(categoryId) {
  const ids = getCategoryVerbIds(categoryId);
  const selectedInCategory = ids.filter((id) => state.selectedVerbIds.has(id));

  if (selectedInCategory.length === 0) return 'none';
  if (selectedInCategory.length === ids.length) return 'all';
  return 'partial';
}

function toggleCategory(categoryId) {
  const ids = getCategoryVerbIds(categoryId);
  const nextState = getCategorySelectionState(categoryId) === 'all' ? 'none' : 'all';

  if (nextState === 'none') {
    ids.forEach((id) => state.selectedVerbIds.delete(id));
  } else {
    ids.forEach((id) => state.selectedVerbIds.add(id));
  }

  renderVerbSelection();
  updateStartButtonState();
}

function toggleVerb(verbId) {
  if (state.selectedVerbIds.has(verbId)) {
    state.selectedVerbIds.delete(verbId);
  } else {
    state.selectedVerbIds.add(verbId);
  }

  renderVerbSelection();
  updateStartButtonState();
}

function renderVerbSelection() {
  if (!elements.verbGroupsContainer) return;

  elements.verbGroupsContainer.innerHTML = '';

  verbGroups.forEach((group) => {
    const groupCard = document.createElement('div');
    groupCard.className = 'group-card';

    const header = document.createElement('div');
    header.className = 'group-header';

    const title = document.createElement('span');
    title.className = 'group-label';
    title.textContent = group.label;

    const toggleButton = document.createElement('button');
    toggleButton.type = 'button';
    toggleButton.className = 'group-toggle';
    toggleButton.dataset.groupId = group.id;
    const selectionState = getCategorySelectionState(group.id);
    toggleButton.textContent = selectionState === 'all' ? 'Selected' : selectionState === 'partial' ? 'Partial' : 'Select';
    toggleButton.classList.toggle('is-selected', selectionState !== 'none');
    toggleButton.addEventListener('click', () => toggleCategory(group.id));

    header.appendChild(title);
    header.appendChild(toggleButton);
    groupCard.appendChild(header);

    const verbList = document.createElement('div');
    verbList.className = 'verb-list';

    group.verbs.forEach((verb) => {
      const tagButton = document.createElement('button');
      tagButton.type = 'button';
      tagButton.className = 'tag-btn';
      tagButton.textContent = verb.infinitive;
      tagButton.dataset.verbId = verb.infinitive;
      tagButton.classList.toggle('is-selected', state.selectedVerbIds.has(verb.infinitive));
      tagButton.addEventListener('click', () => toggleVerb(verb.infinitive));
      verbList.appendChild(tagButton);
    });

    groupCard.appendChild(verbList);
    elements.verbGroupsContainer.appendChild(groupCard);
  });
}

function renderTenseSelection() {
  if (!elements.tenseSelectionContainer) return;

  elements.tenseSelectionContainer.innerHTML = '';

  allTenses.forEach((tense) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tense-btn';
    button.dataset.tense = tense;
    button.textContent = tense;
    button.setAttribute('aria-pressed', String(state.selectedTenseNames.has(tense)));
    button.classList.toggle('is-selected', state.selectedTenseNames.has(tense));
    button.addEventListener('click', () => {
      if (state.selectedTenseNames.has(tense)) {
        state.selectedTenseNames.delete(tense);
      } else {
        state.selectedTenseNames.add(tense);
      }
      renderTenseSelection();
      updateStartButtonState();
    });
    elements.tenseSelectionContainer.appendChild(button);
  });
}

function renderQuestionCountSelection() {
  if (!elements.questionCountContainer) return;

  elements.questionCountContainer.innerHTML = '';

  questionCounts.forEach((count) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'count-btn';
    button.textContent = String(count);
    button.classList.toggle('is-selected', count === state.selectedQuestionCount);
    button.addEventListener('click', () => {
      setQuestionCount(count);
    });
    elements.questionCountContainer.appendChild(button);
  });
}

function updateStartButtonState() {
  const hasVerbSelection = getSelectedVerbIds().length > 0;
  const hasTenseSelection = getSelectedTenses().length > 0;
  const validQuestionCount = Number.isInteger(state.selectedQuestionCount) && state.selectedQuestionCount > 0;

  if (elements.startExerciseButton) {
    elements.startExerciseButton.disabled = !(hasVerbSelection && hasTenseSelection && validQuestionCount);
  }
}

function initializeExerciseConfig() {
  state.selectedVerbIds.clear();
  state.selectedTenseNames.clear();
  state.selectedQuestionCount = 20;
  state.quizTotal = state.selectedQuestionCount;

  verbGroups.forEach((group) => {
    group.verbs.forEach((verb) => state.selectedVerbIds.add(verb.infinitive));
  });
  allTenses.forEach((tense) => state.selectedTenseNames.add(tense));

  renderVerbSelection();
  renderTenseSelection();
  renderQuestionCountSelection();
  updateStartButtonState();
}

function randomFrom(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function buildQuizQuestions({
  questionCount = state.selectedQuestionCount,
  selectedVerbIds = getSelectedVerbIds(),
  selectedTenses = getSelectedTenses(),
} = {}) {
  const verbPool = verbData.filter((verb) => selectedVerbIds.includes(verb.infinitive));
  if (!verbPool.length || !selectedTenses.length || !questionCount) {
    return [];
  }

  const totalQuestions = Number(questionCount);
  const questions = [];
  const usedCombinations = new Set();

  for (let index = 0; index < totalQuestions; index += 1) {
    let selectedVerb = null;
    let selectedTense = null;
    let selectedPerson = null;
    let attempts = 0;

    while (!selectedVerb && attempts < 200) {
      const candidateVerb = randomFrom(verbPool);
      const candidateTense = randomFrom(selectedTenses);
      const candidatePerson = randomFrom(persons);
      const combinationKey = `${candidateVerb.infinitive}|${candidateTense}|${candidatePerson.key}`;

      if (!usedCombinations.has(combinationKey) || attempts > 80) {
        selectedVerb = candidateVerb;
        selectedTense = candidateTense;
        selectedPerson = candidatePerson;
      }
      attempts += 1;
    }

    if (!selectedVerb || !selectedTense || !selectedPerson) {
      const fallbackVerb = randomFrom(verbPool);
      const fallbackTense = randomFrom(selectedTenses);
      const fallbackPerson = randomFrom(persons);
      selectedVerb = fallbackVerb;
      selectedTense = fallbackTense;
      selectedPerson = fallbackPerson;
    }

    const formRecord = selectedVerb.forms.find((form) => form.tense === selectedTense && getPersonKeyFromForm(form) === selectedPerson.key);
    const answer = formRecord ? formRecord.french : '';
    const validAnswers = answer ? [answer] : [];
    const fullAnswer = answer;
    const question = {
      verb: { ...selectedVerb, id: selectedVerb.infinitive },
      tense: selectedTense,
      person: selectedPerson,
      answer,
      fullAnswer,
      validAnswers,
      prompt: formRecord ? formRecord.italian : `${selectedPerson.italian} ...`,
      key: formRecord ? `${selectedVerb.infinitive}|${selectedTense}|${selectedPerson.key}|${formRecord.gender || 'null'}` : `${selectedVerb.infinitive}|${selectedTense}|${selectedPerson.key}`,
      form: formRecord || null,
    };

    questions.push(question);
    usedCombinations.add(question.key);
  }

  return questions;
}

function normalizeText(value) {
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[’‘]/g, "'");
}

function getSpeechText(value) {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[’‘]/g, "'");
}

function escapeHtmlAttribute(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function startsWithVowelOrH(str) {
  const firstChar = String(str || '').trim().charAt(0).toLowerCase();
  return /[aeiouhàâäéèêëïîôöùûüœæ]/.test(firstChar);
}

function buildValidAnswers(personKey, conjugatedForm) {
  const value = String(conjugatedForm || '').trim();
  return value ? [value] : [];
}

function buildFullFrenchAnswer(personKey, conjugatedForm) {
  const value = String(conjugatedForm || '').trim();
  return value;
}

function canUseSpeechSynthesis() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function');
}

function getPreferredFrenchVoice() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;

  const voices = (window.speechSynthesis.getVoices && window.speechSynthesis.getVoices()) || [];
  if (voices.length === 0) return null;

  // First pass: find exact fr-FR voice
  const frFrVoice = voices.find((voice) => {
    const lang = (voice.lang || '').toLowerCase();
    return lang === 'fr-fr' || lang === 'fr_fr';
  });
  if (frFrVoice) return frFrVoice;

  // Second pass: find any fr-* voice
  const frenchVoice = voices.find((voice) => {
    const lang = (voice.lang || '').toLowerCase();
    return lang.startsWith('fr');
  });
  if (frenchVoice) return frenchVoice;

  // No French voice found
  return null;
}

function createFrenchSpeechUtterance(answerText) {
  const text = getSpeechText(answerText);

  return {
    text,
    lang: 'fr-FR',
    rate: 0.95,
    pitch: 1,
    volume: 1,
  };
}

function speakFrenchText(text) {
  const fullAnswerText = getSpeechText(text);
  if (!fullAnswerText) return false;
  if (!canUseSpeechSynthesis()) return false;

  const utterance = new window.SpeechSynthesisUtterance(createFrenchSpeechUtterance(fullAnswerText).text);
  utterance.lang = 'fr-FR';
  utterance.rate = 0.95;
  utterance.pitch = 1;
  utterance.volume = 1;

  const preferredVoice = getPreferredFrenchVoice();
  if (preferredVoice) {
    utterance.voice = preferredVoice;
  }

  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
  return true;
}

function speakCurrentAnswer({ force = false } = {}) {
  if (!state.currentQuestion) return;

  const fullAnswerText = getSpeechText(state.currentQuestion.fullAnswer);
  if (!fullAnswerText) return;
  if (!canUseSpeechSynthesis()) return;
  if (!force && state.answerSpeechPlayed) return;

  if (speakFrenchText(fullAnswerText)) {
    state.answerSpeechPlayed = true;
  }
}

function resetQuizState() {
  state.quizQuestions = [];
  state.currentQuestionIndex = 0;
  state.score = 0;
  state.correctAnswers = 0;
  state.incorrectAnswers = 0;
  state.currentQuestion = null;
  state.isAnswered = false;
}

function showScreen(screen) {
  elements.homeScreen.classList.toggle('active', screen === 'home');
  elements.quizScreen.classList.toggle('active', screen === 'quiz');
  elements.resultsScreen.classList.toggle('active', screen === 'results');
  elements.studyScreen.classList.toggle('active', screen === 'study');

  elements.homeScreen.classList.toggle('hidden', screen !== 'home');
  elements.quizScreen.classList.toggle('hidden', screen !== 'quiz');
  elements.resultsScreen.classList.toggle('hidden', screen !== 'results');
  elements.studyScreen.classList.toggle('hidden', screen !== 'study');
}

function resetQuestionState() {
  state.isAnswered = false;
  state.isConjugationVisible = false;
  state.answerSpeechPlayed = false;
  elements.answerInput.value = '';
  elements.answerInput.disabled = false;
  if (elements.feedbackRow) {
    elements.feedbackRow.classList.add('hidden');
  }
  if (elements.feedback) {
    elements.feedback.classList.remove('correct', 'incorrect');
  }
  if (elements.answerPronunciationButton) {
    elements.answerPronunciationButton.classList.add('hidden');
  }
  if (elements.showConjugationButton) {
    elements.showConjugationButton.classList.add('hidden');
  }
  if (elements.conjugationSheet) {
    elements.conjugationSheet.classList.add('hidden');
    elements.conjugationSheet.innerHTML = '';
  }
  if (elements.nextQuestionButton) {
    elements.nextQuestionButton.classList.add('hidden');
  }
  if (elements.submitAnswerButton) {
    elements.submitAnswerButton.classList.remove('hidden');
  }
}

function renderQuestion() {
  if (!state.quizQuestions.length) return;

  state.currentQuestion = state.quizQuestions[state.currentQuestionIndex];
  elements.questionCounter.textContent = String(state.currentQuestionIndex + 1);
  if (elements.questionTotal) {
    elements.questionTotal.textContent = String(getQuizTotal());
  }
  elements.scorePill.textContent = String(state.score);
elements.questionPrompt.textContent = state.currentQuestion.prompt;
elements.questionMeta.innerHTML = `Verb: <button class="hint-lightbulb" type="button" aria-label="Show verb hint">💡</button> • Tense: ${state.currentQuestion.tense}`;

elements.questionMeta.querySelector('.hint-lightbulb').addEventListener('click', () => {
  elements.questionMeta.innerHTML = `Verb: ${state.currentQuestion.verb.infinitive} • Tense: ${state.currentQuestion.tense}`;
});

resetQuestionState();
  elements.answerInput.focus();
}

function buildConjugationTableMarkup(verbInfinitive, tenseName, activePersonKey = null) {
  const rows = getConjugationRows(verbInfinitive, tenseName);

  if (!rows.length) {
    return '<p class="study-empty">Coniugazione non disponibile per questo verbo e tempo.</p>';
  }

  const tableRows = rows.map((row) => {
    const highlightClass = activePersonKey && row.key === activePersonKey ? 'is-highlighted' : '';
    return `
      <tr class="${highlightClass}">
        <td>${row.italian || ''}</td>
        <td>
          <strong class="study-row-french" data-speech-text="${escapeHtmlAttribute(row.french || row.value)}">${row.french || row.value}</strong>
        </td>
      </tr>
    `;
  }).join('');

  return `
    <div class="conjugation-header">
      <strong>${verbInfinitive}</strong>
      <span>${tenseName}</span>
    </div>
    <table class="conjugation-table">
      <thead>
        <tr>
          <th>Italian</th>
          <th>French</th>
        </tr>
      </thead>
      <tbody>
        ${tableRows}
      </tbody>
    </table>
  `;
}

function renderConjugationSheet(verbInfinitive, tenseName, activePersonKey = null) {
  elements.conjugationSheet.innerHTML = buildConjugationTableMarkup(verbInfinitive, tenseName, activePersonKey);
  elements.conjugationSheet.classList.remove('hidden');
}

function checkAnswer() {
  if (!state.currentQuestion) return;

  if (!elements.answerInput.value.trim()) {
    if (elements.feedback) {
      elements.feedback.classList.remove('hidden');
      elements.feedback.classList.remove('correct', 'incorrect');
      elements.feedback.textContent = 'Please type an answer before submitting.';
    }
    if (elements.feedbackRow) {
      elements.feedbackRow.classList.remove('hidden');
    }
    if (elements.answerPronunciationButton) {
      elements.answerPronunciationButton.classList.add('hidden');
    }
    return;
  }

  const userAnswer = normalizeText(elements.answerInput.value);
  const isCorrect = state.currentQuestion.validAnswers.some(
    (validAnswer) => normalizeText(validAnswer) === userAnswer
  );

  state.isAnswered = true;
  if (elements.answerInput) {
    elements.answerInput.disabled = true;
  }
  if (elements.submitAnswerButton) {
    elements.submitAnswerButton.classList.add('hidden');
  }
  if (elements.feedbackRow) {
    elements.feedbackRow.classList.remove('hidden');
  }

  if (isCorrect) {
    state.score += 1;
    state.correctAnswers += 1;
    if (elements.feedback) {
      elements.feedback.classList.remove('hidden');
      elements.feedback.classList.add('correct');
      elements.feedback.classList.remove('incorrect');
      elements.feedback.textContent = `Correct! ${state.currentQuestion.verb.infinitive} in ${state.currentQuestion.tense} for ${state.currentQuestion.person.italian} is "${state.currentQuestion.fullAnswer}".`;
    }
    if (elements.scorePill) {
      elements.scorePill.textContent = String(state.score);
    }
    if (elements.showConjugationButton) {
      elements.showConjugationButton.classList.remove('hidden');
    }
  } else {
    state.incorrectAnswers += 1;
    if (elements.feedback) {
      elements.feedback.classList.remove('hidden');
      elements.feedback.classList.add('incorrect');
      elements.feedback.classList.remove('correct');
      const correctAnswer = state.currentQuestion.fullAnswer;
      elements.feedback.textContent = `❌ Incorrect. Correct answer: ${correctAnswer}`;
    }
    if (elements.showConjugationButton) {
      elements.showConjugationButton.classList.remove('hidden');
    }
  }

  if (elements.answerPronunciationButton) {
    if (canUseSpeechSynthesis()) {
      elements.answerPronunciationButton.classList.remove('hidden');
      elements.answerPronunciationButton.disabled = false;
      speakCurrentAnswer();
    } else {
      elements.answerPronunciationButton.classList.add('hidden');
    }
  }

  if (elements.nextQuestionButton) {
    elements.nextQuestionButton.classList.remove('hidden');
  }
}

function moveToNextQuestion() {
  state.currentQuestionIndex += 1;

  if (state.currentQuestionIndex >= state.quizQuestions.length) {
    showResults();
    return;
  }

  renderQuestion();
}

function showResults() {
  const totalQuestions = getQuizTotal();
  const percentage = Math.round((state.score / totalQuestions) * 100);

  elements.finalScore.textContent = String(state.score);
  if (elements.finalTotal) {
    elements.finalTotal.textContent = String(totalQuestions);
  }
  elements.finalPercentage.textContent = `${percentage}%`;
  elements.correctCount.textContent = String(state.correctAnswers);
  elements.incorrectCount.textContent = String(state.incorrectAnswers);
  showScreen('results');
}

function startExercise() {
  const selectedVerbs = getSelectedVerbIds();
  const selectedTenses = getSelectedTenses();

  if (selectedVerbs.length === 0 || selectedTenses.length === 0 || !state.selectedQuestionCount) {
    return;
  }

  state.quizTotal = state.selectedQuestionCount;
  resetQuizState();
  state.quizQuestions = buildQuizQuestions({
    questionCount: state.selectedQuestionCount,
    selectedVerbIds: selectedVerbs,
    selectedTenses,
  });

  if (!state.quizQuestions.length) {
    return;
  }

  showScreen('quiz');
  renderQuestion();
}

function resetExerciseConfig() {
  state.selectedVerbIds.clear();
  state.selectedTenseNames.clear();
  state.selectedQuestionCount = 20;
  state.quizTotal = state.selectedQuestionCount;

  verbGroups.forEach((group) => {
    group.verbs.forEach((verb) => state.selectedVerbIds.add(verb.infinitive));
  });
  allTenses.forEach((tense) => state.selectedTenseNames.add(tense));

  renderVerbSelection();
  renderTenseSelection();
  renderQuestionCountSelection();
  updateStartButtonState();
}

function renderStudyScreen() {
  if (!elements.studyVerbSelect || !elements.studyTenseSelect || !elements.studyConjugationCard) return;

  const sortedVerbs = [...verbData].sort((a, b) => a.infinitive.localeCompare(b.infinitive, 'fr'));
  const verbOptions = sortedVerbs
    .map((verb) => `<option value="${verb.infinitive}">${verb.infinitive}</option>`)
    .join('');

  elements.studyVerbSelect.innerHTML = verbOptions;
  elements.studyVerbSelect.value = state.studyVerb;

  const tenseOptions = allTenses
    .map((tense) => `<option value="${tense}">${tense}</option>`)
    .join('');

  elements.studyTenseSelect.innerHTML = tenseOptions;
  elements.studyTenseSelect.value = state.studyTense;

  const studyCard = getStudyCardData(state.studyVerb, state.studyTense);
  if (!studyCard) {
    elements.studyConjugationCard.innerHTML = '<div class="study-empty">Coniugazione non disponibile.</div>';
    return;
  }

  const tableRows = studyCard.rows.length
    ? studyCard.rows.map((row) => `
      <tr>
        <td>${row.italian || ''}</td>
        <td>
<div class="study-row-main">
  <strong class="study-row-french" data-speech-text="${escapeHtmlAttribute(row.french || row.value)}">${row.french || row.value}</strong>
</div>
        </td>
      </tr>
    `).join('')
    : '<tr><td colspan="2">Coniugazione non disponibile.</td></tr>';

  elements.studyConjugationCard.innerHTML = `
    <div class="study-header">
      <div>
        <p class="study-label">${studyCard.infinitive}</p>
        <h3>${studyCard.infinitive}</h3>
      </div>
      <span class="study-translation">${studyCard.italian}</span>
    </div>
    <div class="study-tense">${studyCard.tense}</div>
    <table class="conjugation-table study-table">
      <thead>
        <tr>
          <th>Italian</th>
          <th>French</th>
        </tr>
      </thead>
      <tbody>
        ${tableRows}
      </tbody>
    </table>
  `;
}

if (typeof module !== 'undefined') {
  module.exports = {
    getCategories,
    getCategoryVerbIds,
    getSelectedVerbIds,
    getSelectedTenses,
    getQuestionCount,
    getQuizTotal,
    getConjugationRows,
    getStudyCardData,
    buildConjugationTableMarkup,
    startsWithVowelOrH,
    buildValidAnswers,
    buildFullFrenchAnswer,
    getPreferredFrenchVoice,
    createFrenchSpeechUtterance,
    speakFrenchText,
    canUseSpeechSynthesis,
    speakCurrentAnswer,
    setQuestionCount,
    setSelectedVerbs,
    setSelectedTenses,
    buildQuizQuestions,
    getVerbIdsByCategory,
    toggleCategory,
    toggleVerb,
    getCategorySelectionState,
    resetExerciseConfig,
  };
}

if (verbGroups.length > 0) {
  initializeExerciseConfig();
} else if (typeof document !== 'undefined' && typeof fetch === 'function') {
  loadLinguisticDataAsync().then((loaded) => {
    if (loaded) {
      initializeExerciseConfig();
    }
  }).catch(() => {});
}

if (typeof document !== 'undefined') {
  if (elements.startExerciseButton) {
    elements.startExerciseButton.addEventListener('click', startExercise);
  }
  if (elements.openStudyScreenButton) {
    elements.openStudyScreenButton.addEventListener('click', () => {
      renderStudyScreen();
      showScreen('study');
    });
  }

  if (elements.learnSentencesButton) {
    elements.learnSentencesButton.addEventListener('click', () => {
      window.location.href = 'sentences.html';
    });
  }

  if (elements.studyBackButton) {
    elements.studyBackButton.addEventListener('click', () => {
      showScreen('home');
    });
  }

  if (elements.studyVerbSelect) {
    elements.studyVerbSelect.addEventListener('change', (event) => {
      state.studyVerb = event.target.value;
      renderStudyScreen();
    });
  }

  if (elements.studyTenseSelect) {
    elements.studyTenseSelect.addEventListener('change', (event) => {
      state.studyTense = event.target.value;
      renderStudyScreen();
    });
  }

// fix to have pronunciation when you click on the french item

if (elements.studyConjugationCard) {
  elements.studyConjugationCard.addEventListener('click', (event) => {
    const frenchPhrase = event.target.closest('.study-row-french');
    if (!frenchPhrase) return;

    event.preventDefault();
    event.stopPropagation();
    speakFrenchText(frenchPhrase.dataset.speechText);
  });
}

// fix to have pronunciation in the "conjugation page"
if (elements.conjugationSheet) {
  elements.conjugationSheet.addEventListener('click', (event) => {
    const frenchPhrase = event.target.closest('.study-row-french');
    if (!frenchPhrase) return;

    event.preventDefault();
    event.stopPropagation();
    speakFrenchText(frenchPhrase.dataset.speechText);
  });
}

if (elements.submitAnswerButton) {
  elements.submitAnswerButton.addEventListener('click', () => {
    if (!state.isAnswered) {
      checkAnswer();
    }
  });
}

  if (elements.answerPronunciationButton) {
    elements.answerPronunciationButton.addEventListener('click', () => {
      if (canUseSpeechSynthesis()) {
        speakCurrentAnswer({ force: true });
      }
    });
  }



  if (elements.showConjugationButton) {
    elements.showConjugationButton.addEventListener('click', () => {
      if (!state.currentQuestion) return;
      elements.showConjugationButton.classList.add('hidden');
      renderConjugationSheet(state.currentQuestion.verb.infinitive, state.currentQuestion.tense, state.currentQuestion.person.key);
    });
  }

  if (elements.answerInput) {
    elements.answerInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !state.isAnswered) {
        checkAnswer();
      }
    });
  }

  if (elements.nextQuestionButton) {
    elements.nextQuestionButton.addEventListener('click', () => {
      moveToNextQuestion();
    });
  }

  if (elements.backToHomeButton) {
    elements.backToHomeButton.addEventListener('click', () => {
      resetQuizState();
      showScreen('home');
      if (elements.answerInput) {
        elements.answerInput.value = '';
      }
      if (elements.feedback) {
        elements.feedback.classList.add('hidden');
      }
      if (elements.nextQuestionButton) {
        elements.nextQuestionButton.classList.add('hidden');
      }
      if (elements.submitAnswerButton) {
        elements.submitAnswerButton.classList.remove('hidden');
      }
      if (elements.scorePill) {
        elements.scorePill.textContent = '0';
      }
    });
  }

  if (elements.newExerciseButton) {
    elements.newExerciseButton.addEventListener('click', () => {
      resetQuizState();
      showScreen('home');
      if (elements.answerInput) {
        elements.answerInput.value = '';
      }
      if (elements.feedback) {
        elements.feedback.classList.add('hidden');
      }
      if (elements.nextQuestionButton) {
        elements.nextQuestionButton.classList.add('hidden');
      }
      if (elements.submitAnswerButton) {
        elements.submitAnswerButton.classList.remove('hidden');
      }
      if (elements.scorePill) {
        elements.scorePill.textContent = '0';
      }
    });
  }

  renderStudyScreen();
  showScreen('home');
}

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./service-worker.js')
      .then((registration) => {
        console.log(
          'French Verbs service worker registered:',
          registration.scope
        );
      })
      .catch((error) => {
        console.error(
          'French Verbs service worker registration failed:',
          error
        );
      });
  });
}
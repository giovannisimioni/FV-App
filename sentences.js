let sentences = [];
let currentSentence = null;

const elements = {
italian: document.getElementById('sentenceItalian'),
french: document.getElementById('sentenceFrench'),
learnButton: document.getElementById('learnSentenceButton'),
nextButton: document.getElementById('nextSentenceButton'),
};

function randomFrom(items) {
return items[Math.floor(Math.random() * items.length)];
}

function getSpeechText(value) {
return String(value || '')
.trim()
.replace(/\s+/g, ' ')
.replace(/[’‘]/g, "'");
}

function canUseSpeechSynthesis() {
return Boolean(
window.speechSynthesis &&
typeof window.SpeechSynthesisUtterance === 'function'
);
}

function getPreferredFrenchVoice() {
if (!window.speechSynthesis) return null;

const voices = window.speechSynthesis.getVoices() || [];

const frFrVoice = voices.find((voice) => {
const lang = (voice.lang || '').toLowerCase();
return lang === 'fr-fr' || lang === 'fr_fr';
});

if (frFrVoice) return frFrVoice;

return voices.find((voice) => {
const lang = (voice.lang || '').toLowerCase();
return lang.startsWith('fr');
}) || null;
}

function speakFrenchText(text) {
const speechText = getSpeechText(text);

if (!speechText || !canUseSpeechSynthesis()) {
return false;
}

const utterance = new SpeechSynthesisUtterance(speechText);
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

function showNewSentence() {
currentSentence = randomFrom(sentences);

elements.italian.textContent = currentSentence.italian;

elements.french.textContent = '';
elements.french.classList.add('hidden');

elements.learnButton.classList.remove('hidden');
elements.nextButton.classList.add('hidden');
}

function revealSentence() {
if (!currentSentence) return;

elements.french.textContent = currentSentence.french;
elements.french.classList.remove('hidden');

elements.learnButton.classList.add('hidden');
elements.nextButton.classList.remove('hidden');

speakFrenchText(currentSentence.french);
}

async function loadSentences() {
try {
const response = await fetch('./data/french-sentences.json');
if (!response.ok) {
  throw new Error('Unable to load sentence data.');
}

sentences = await response.json();

if (!Array.isArray(sentences) || sentences.length === 0) {
  throw new Error('No sentences available.');
}

showNewSentence();


 } catch (error) {
    console.error('Sentence loading error:', error);
    elements.italian.textContent = 'Unable to load sentences.';
    elements.learnButton.disabled = true;
  }
}

elements.learnButton.addEventListener('click', revealSentence);

elements.nextButton.addEventListener('click', showNewSentence);

elements.french.addEventListener('click', () => {
if (currentSentence) {
speakFrenchText(currentSentence.french);
}
});

loadSentences();
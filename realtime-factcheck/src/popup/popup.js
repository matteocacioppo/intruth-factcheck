// popup.js

const toggleBtn      = document.getElementById('toggleBtn');
const statusEl       = document.getElementById('status');
const anthropicEl    = document.getElementById('anthropicKey');
const keyHint        = document.getElementById('keyHint');
const keysSection    = document.getElementById('keysSection');
const languageEl     = document.getElementById('languageSelect');
const langFlagEl     = document.getElementById('langFlag');
const providerEl     = document.getElementById('providerSelect');
const anthropicField = document.getElementById('anthropicField');
const ollamaField    = document.getElementById('ollamaField');
const ollamaUrlEl    = document.getElementById('ollamaUrl');
const ollamaModelEl  = document.getElementById('ollamaModel');

const LANG_FLAGS = {
  en: '🇺🇸', es: '🇪🇸', fr: '🇫🇷', de: '🇩🇪', it: '🇮🇹',
  pt: '🇧🇷', nl: '🇳🇱', hi: '🇮🇳', ja: '🇯🇵', zh: '🇨🇳',
  ar: '🇸🇦', ko: '🇰🇷', ru: '🇷🇺', pl: '🇵🇱', sv: '🇸🇪', tr: '🇹🇷',
};

function updateFlag() {
  langFlagEl.textContent = LANG_FLAGS[languageEl.value] || '🌐';
}

let isActive = false;

// ── Load saved provider config and language ───────────────────────────────────

chrome.storage.local.get(
  ['anthropicKey', 'transcriptLanguage', 'llmProvider', 'ollamaUrl', 'ollamaModel'],
  (data) => {
    if (data.anthropicKey) { anthropicEl.value = data.anthropicKey; anthropicEl.classList.add('saved'); }
    if (data.transcriptLanguage) languageEl.value = data.transcriptLanguage;
    providerEl.value    = data.llmProvider || 'anthropic';
    ollamaUrlEl.value   = data.ollamaUrl   || 'http://localhost:11434';
    ollamaModelEl.value = data.ollamaModel || '';
    updateProviderFields();
    updateFlag();
    updateHint();
  }
);

// ── Provider toggle ───────────────────────────────────────────────────────────

function updateProviderFields() {
  const isOllama = providerEl.value === 'ollama';
  anthropicField.style.display = isOllama ? 'none' : 'flex';
  ollamaField.style.display    = isOllama ? 'flex' : 'none';
}

providerEl.addEventListener('change', () => {
  chrome.storage.local.set({ llmProvider: providerEl.value });
  updateProviderFields();
  updateHint();
});

// ── Save key on change ────────────────────────────────────────────────────────

anthropicEl.addEventListener('input', () => { anthropicEl.classList.remove('saved'); updateHint(); });
anthropicEl.addEventListener('change', () => {
  chrome.storage.local.set({ anthropicKey: anthropicEl.value.trim() });
  anthropicEl.classList.add('saved');
  updateHint();
});

// ── Save Ollama config on change ──────────────────────────────────────────────

ollamaUrlEl.addEventListener('change', () => {
  chrome.storage.local.set({ ollamaUrl: ollamaUrlEl.value.trim() || 'http://localhost:11434' });
});
ollamaModelEl.addEventListener('input', () => updateHint());
ollamaModelEl.addEventListener('change', () => {
  chrome.storage.local.set({ ollamaModel: ollamaModelEl.value.trim() });
});

// ── Save language on change ───────────────────────────────────────────────────

languageEl.addEventListener('change', () => {
  chrome.storage.local.set({ transcriptLanguage: languageEl.value });
  updateFlag();
});

function updateHint() {
  if (providerEl.value === 'ollama') {
    if (!ollamaModelEl.value.trim()) {
      keyHint.textContent = 'Enter the Ollama model name to start (e.g. llama3.1).';
      keyHint.className = 'key-hint';
      toggleBtn.disabled = isActive ? false : true;
    } else {
      keyHint.textContent = 'Using local Ollama — make sure `ollama serve` is running.';
      keyHint.className = 'key-hint ok';
      toggleBtn.disabled = false;
    }
    return;
  }

  if (!anthropicEl.value.trim()) {
    keyHint.textContent = 'Enter your Anthropic API key to start.';
    keyHint.className = 'key-hint';
    toggleBtn.disabled = isActive ? false : true;
  } else {
    keyHint.textContent = 'Key saved.';
    keyHint.className = 'key-hint ok';
    toggleBtn.disabled = false;
  }
}

// ── Status ────────────────────────────────────────────────────────────────────

chrome.runtime.sendMessage({ type: 'GET_STATUS' }, (res) => {
  if (res?.isCapturing) setActive(true);
});

function setActive(active) {
  isActive = active;
  toggleBtn.textContent  = active ? 'Stop Fact-Checking' : 'Start Fact-Checking';
  toggleBtn.className    = 'toggle-btn' + (active ? ' active' : '');
  statusEl.textContent   = active ? 'Live • Fact-checking active' : 'Inactive';
  statusEl.className     = 'status' + (active ? ' active' : '');
  keysSection.style.display = active ? 'none' : 'flex';
  if (!active) updateHint();
}

// ── Toggle ────────────────────────────────────────────────────────────────────

toggleBtn.addEventListener('click', async () => {
  if (isActive) {
    chrome.runtime.sendMessage({ type: 'STOP_FACTCHECK' });
    setActive(false);
    return;
  }

  const provider = providerEl.value;
  const config   = { llmProvider: provider, transcriptLanguage: languageEl.value };

  if (provider === 'ollama') {
    const ollamaModel = ollamaModelEl.value.trim();
    if (!ollamaModel) {
      keyHint.textContent = 'Please enter the Ollama model name.';
      keyHint.className   = 'key-hint error';
      return;
    }
    config.ollamaModel = ollamaModel;
    config.ollamaUrl   = ollamaUrlEl.value.trim() || 'http://localhost:11434';
  } else {
    const anthropicKey = anthropicEl.value.trim();
    if (!anthropicKey) {
      keyHint.textContent = 'Please enter your Anthropic API key.';
      keyHint.className   = 'key-hint error';
      return;
    }
    config.anthropicKey = anthropicKey;
  }

  await new Promise(r => chrome.storage.local.set(config, r));

  chrome.runtime.sendMessage({ type: 'START_FACTCHECK' }, (res) => {
    if (res?.ok) {
      setActive(true);
    } else {
      keyHint.textContent = 'Failed to start: ' + (res?.error || 'unknown error');
      keyHint.className   = 'key-hint error';
    }
  });
});
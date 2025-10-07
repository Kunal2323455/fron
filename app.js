const fileInput = document.getElementById('fileInput');
const dropzone = document.getElementById('dropzone');
const browseBtn = document.getElementById('browseBtn');
const predictBtn = document.getElementById('predictBtn');
const clearBtn = document.getElementById('clearBtn');
const preview = document.getElementById('preview');
const resultSection = document.getElementById('resultSection');
const summary = document.getElementById('summary');
const probs = document.getElementById('probs');
const recommendation = document.getElementById('recommendation');
const loading = document.getElementById('loading');
const toasts = document.getElementById('toasts');
const themeToggle = document.getElementById('themeToggle');
const confidencePill = document.getElementById('confidencePill');
const modelSelect = document.getElementById('modelSelect'); 

let selectedFile = null;

async function loadModels() {
    try {
        const res = await fetch((window.API_BASE || '') + '/models');
        if (!res.ok) throw new Error('Could not load models.');
        const data = await res.json();
        
        modelSelect.innerHTML = '';
        data.models.forEach(model_key => {
            const option = document.createElement('option');
            option.value = model_key;
            option.textContent = model_key.replace(/_/g, ' ').replace('cnn', 'CNN').replace(/\b\w/g, l => l.toUpperCase());
            modelSelect.appendChild(option);
        });
    } catch (err) {
        modelSelect.innerHTML = '<option value="">Error loading models</option>';
        toast(err.message, true);
    }
}

window.addEventListener('load', () => {
    showLoading(false);
    loadModels();
});

function resetResults(){
    resultSection.classList.add('hidden');
    summary.innerHTML = '';
    probs.innerHTML = '';
    recommendation.textContent = '';
    confidencePill.classList.add('hidden');
}

function setPreview(file){
    const url = URL.createObjectURL(file);
    preview.src = url;
    preview.classList.remove('hidden');
    dropzone.querySelector('.placeholder').classList.add('hidden');
    predictBtn.disabled = false;
    clearBtn.disabled = false;
    preview.addEventListener('load', () => URL.revokeObjectURL(url), { once: true });
}

dropzone.addEventListener('click', () => fileInput.click());
browseBtn.addEventListener('click', (e) => { e.preventDefault(); fileInput.click(); });

dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if(file && file.type.startsWith('image/')){
        selectedFile = file;
        setPreview(file);
        resetResults();
    }
});

fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if(file && file.type.startsWith('image/')){
        selectedFile = file;
        setPreview(file);
        resetResults();
    } else if(file){
        toast('Please select a valid image file', true);
    }
});

clearBtn.addEventListener('click', () => {
    selectedFile = null;
    fileInput.value = '';
    preview.classList.add('hidden');
    dropzone.querySelector('.placeholder').classList.remove('hidden');
    predictBtn.disabled = true;
    clearBtn.disabled = true;
    resetResults();
});

async function predict(){
    if(!selectedFile){
        toast('Please select an image first');
        return;
    }
    const selectedModel = modelSelect.value;
    if (!selectedModel) {
        toast('Please wait for models to load or select one.', true);
        return;
    }

    predictBtn.disabled = true;
    clearBtn.disabled = true;
    showLoading(true);
    try{
        const form = new FormData();
        form.append('file', selectedFile);
        form.append('model_name', selectedModel);

        const res = await fetch((window.API_BASE || '') + '/predict', { method:'POST', body: form });
        if(!res.ok){
            const err = await res.json().catch(()=>({detail:'Server error'}));
            throw new Error(err.detail || 'Prediction failed');
        }
        const data = await res.json();
        renderResult(data);
        toast('Analysis complete');
    }catch(err){
        toast(err.message || 'Prediction failed', true);
    }finally{
        showLoading(false);
        predictBtn.disabled = false;
        clearBtn.disabled = false;
    }
}

function renderResult(data){
    resultSection.classList.remove('hidden');
    const pred = data.prediction || {};
    const disease = pred.predicted_disease;
    const conf = Number(pred.confidence || 0);
    const confPct = (conf * 100).toFixed(1) + '%';
    const isHealthy = !!pred.is_healthy;
    const modelUsed = (data.model_used || 'N/A').toUpperCase().replace('_', ' ');

    let askAIButtonHTML = '';
    if (!isHealthy && disease) {
        // Add a button that will pre-fill the chatbot with a question
        askAIButtonHTML = `<button id="askAIButton" class="link" style="margin-left: 10px;">Ask AI Assistant</button>`;
    }
    
    summary.innerHTML = `Diagnosis: <strong>${disease || '-'}</strong> <span class="model-tag">via ${modelUsed}</span>${askAIButtonHTML}`;
    
    if (!isHealthy && disease) {
        document.getElementById('askAIButton').addEventListener('click', () => {
            chatbotContainer.classList.remove('hidden');
            const question = `Tell me more about ${disease} in Tulsi plants.`;
            chatbotInput.value = question;
            handleUserMessage(); // Automatically send the pre-filled question
        });
    }

    confidencePill.textContent = `Confidence: ${confPct}`;
    confidencePill.classList.remove('hidden');

    const probsObj = pred.all_class_probabilities || {};
    probs.innerHTML = '';
    Object.entries(probsObj).sort((a,b)=>b[1]-a[1]).forEach(([cls, p])=>{
        const pct = Math.round(p*100);
        const row = document.createElement('div');
        row.className = 'prob-item';
        row.innerHTML = `
            <span>${cls}</span>
            <div class="bar"><span style="width: ${pct}%"></span></div>
            <span>${pct}%</span>
        `;
        probs.appendChild(row);
    });

    recommendation.textContent = data.recommendation || '';
    resultSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

predictBtn.addEventListener('click', predict);

function showLoading(show){
    loading.style.display = show ? 'grid' : 'none';
    loading.setAttribute('aria-hidden', String(!show));
}

function toast(message, isError=false){
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    if(isError) el.style.borderColor = '#7a1f2a';
    toasts.appendChild(el);
    setTimeout(() => el.remove(), 3500);
}

recommendation.addEventListener('click', async () => {
    const text = recommendation.textContent || '';
    if(!text.trim()) return;
    try{
        await navigator.clipboard.writeText(text);
        toast('Recommendation copied to clipboard');
    }catch{
        toast('Copy failed', true);
    }
});

// --- NEW CHATBOT JAVASCRIPT ---

const chatbotToggle = document.getElementById('chatbotToggle');
const chatbotContainer = document.getElementById('chatbotContainer');
const closeChatbot = document.getElementById('closeChatbot');
const chatbotMessages = document.getElementById('chatbotMessages');
const chatbotInput = document.getElementById('chatbotInput');
const chatbotSendBtn = document.getElementById('chatbotSendBtn');

chatbotToggle.addEventListener('click', () => chatbotContainer.classList.toggle('hidden'));
closeChatbot.addEventListener('click', () => chatbotContainer.classList.add('hidden'));
chatbotSendBtn.addEventListener('click', handleUserMessage);
chatbotInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleUserMessage();
});

function addMessage(text, sender, isLoading = false) {
    const messageEl = document.createElement('div');
    messageEl.classList.add('chat-message', sender);
    if (isLoading) {
        messageEl.classList.add('loading');
        messageEl.innerHTML = '<div class="dot-flashing"></div>';
    } else {
        messageEl.textContent = text;
    }
    chatbotMessages.appendChild(messageEl);
    chatbotMessages.scrollTop = chatbotMessages.scrollHeight;
    return messageEl;
}

async function handleUserMessage() {
    const userText = chatbotInput.value.trim();
    if (!userText) return;

    addMessage(userText, 'user');
    chatbotInput.value = '';
    const loadingMessage = addMessage('', 'bot', true);

    try {
        // IMPORTANT: Replace `mockGeminiAPI` with your actual backend API call
        const botResponse = await mockGeminiAPI(userText);
        loadingMessage.remove();
        addMessage(botResponse, 'bot');
    } catch (error) {
        loadingMessage.remove();
        addMessage("Sorry, I couldn't get a response. Please try again.", 'bot');
        console.error("Error fetching from Gemini API:", error);
    }
}

/**
 * MOCK GEMINI API FUNCTION - REPLACE THIS
 * This function simulates a call to the Gemini API. You should replace its
 * content with a `fetch` call to your own backend server, which then
 * securely calls the Google Gemini API with the user's question.
 */
async function mockGeminiAPI(question) {
    console.log(`Sending to mock Gemini API: "${question}"`);
    await new Promise(resolve => setTimeout(resolve, 1500)); // Simulate delay

    const q = question.toLowerCase();
    if (q.includes('powdery mildew')) {
        return "Powdery Mildew on Tulsi appears as white, powdery spots on leaves and stems. It thrives in high humidity and moderate temperatures. To treat it, improve air circulation, avoid overhead watering, and apply neem oil or a suitable fungicide.";
    } else if (q.includes('downy mildew')) {
        return "Downy Mildew causes yellow spots on the upper surfaces of leaves and a greyish mold on the undersides. It is favored by cool, moist conditions. Remove infected leaves and apply a copper-based fungicide.";
    } else if (q.includes('black spot')) {
        return "Black Spot is a fungal disease presenting as black spots with yellow halos on leaves. To manage, remove and destroy infected foliage, ensure good spacing for air flow, and use a targeted fungicide.";
    } else {
        return "I can provide details on common Tulsi diseases. For the best advice, please ask about a specific disease detected by the image analysis.";
    }
}
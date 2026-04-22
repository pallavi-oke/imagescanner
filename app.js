document.addEventListener('DOMContentLoaded', () => {
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    const imagePreviewContainer = document.getElementById('image-preview-container');
    const imagePreview = document.getElementById('image-preview');
    const removeImgBtn = document.getElementById('remove-img');
    const chatMessages = document.getElementById('chat-messages');
    const userInput = document.getElementById('user-input');
    const sendBtn = document.getElementById('send-btn');
    const fileDetails = document.getElementById('file-details');
    const imageInfo = document.getElementById('image-info');
    
    // Settings elements
    const settingsBtn = document.getElementById('settings-btn');
    const settingsModal = document.getElementById('settings-modal');
    const closeSettings = document.getElementById('close-settings');
    const saveSettings = document.getElementById('save-settings');
    const apiKeyInput = document.getElementById('api-key');

    let currentImageBase64 = null;
    let apiKey = localStorage.getItem('gemini_api_key') || '';
    
    if (apiKey) {
        apiKeyInput.value = apiKey;
    } else {
        setTimeout(() => settingsModal.classList.add('active'), 500);
    }

    // --- Settings Logic ---
    settingsBtn.addEventListener('click', () => settingsModal.classList.add('active'));
    closeSettings.addEventListener('click', () => settingsModal.classList.remove('active'));
    saveSettings.addEventListener('click', () => {
        apiKey = apiKeyInput.value.trim();
        if (apiKey) {
            localStorage.setItem('gemini_api_key', apiKey);
            settingsModal.classList.remove('active');
            addMessage('System', 'API Key saved successfully.', 'ai-message');
        } else {
            alert('Please enter a valid API key.');
        }
    });

    // --- File Handling ---
    dropZone.addEventListener('click', () => fileInput.click());

    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => dropZone.classList.remove('dragover'));
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        const files = e.dataTransfer.files;
        if (files.length > 0) handleFile(files[0]);
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) handleFile(e.target.files[0]);
    });

    function handleFile(file) {
        if (!file.type.startsWith('image/')) {
            addMessage('System', 'Please upload a valid image file.', 'ai-message');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            imagePreview.src = e.target.result;
            // Store base64 without the data:image/...;base64, prefix for Gemini
            currentImageBase64 = e.target.result.split(',')[1];
            
            dropZone.style.display = 'none';
            imagePreviewContainer.style.display = 'block';
            imageInfo.style.display = 'block';
            fileDetails.textContent = `${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
            
            userInput.disabled = false;
            sendBtn.disabled = false;
            userInput.focus();
            
            addMessage('AI', 'Image received! What would you like to know about it?', 'ai-message');
        };
        reader.readAsDataURL(file);
    }

    removeImgBtn.addEventListener('click', () => {
        currentImageBase64 = null;
        imagePreview.src = '';
        dropZone.style.display = 'flex';
        imagePreviewContainer.style.display = 'none';
        imageInfo.style.display = 'none';
        userInput.disabled = true;
        sendBtn.disabled = true;
        userInput.value = '';
    });

    // --- Chat Logic ---
    function addMessage(sender, text, className) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${className}`;
        
        // Simple markdown parsing for bold text
        const formattedText = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        messageDiv.innerHTML = formattedText;
        
        chatMessages.appendChild(messageDiv);
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function addTypingIndicator() {
        const typingDiv = document.createElement('div');
        typingDiv.className = 'message ai-message typing';
        typingDiv.id = 'typing-indicator';
        typingDiv.innerHTML = '<div class="dot"></div><div class="dot"></div><div class="dot"></div>';
        chatMessages.appendChild(typingDiv);
        chatMessages.scrollTop = chatMessages.scrollHeight;
        return typingDiv;
    }

    async function handleSend() {
        if (!apiKey) {
            settingsModal.classList.add('active');
            return;
        }

        const text = userInput.value.trim();
        if (!text) return;

        addMessage('User', text, 'user-message');
        userInput.value = '';
        
        const indicator = addTypingIndicator();

        try {
            const response = await callGeminiVisionAPI(text);
            indicator.remove();
            addMessage('AI', response, 'ai-message');
        } catch (error) {
            indicator.remove();
            addMessage('System', `Error analyzing image: ${error.message}`, 'ai-message');
        }
    }

    sendBtn.addEventListener('click', handleSend);
    userInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleSend();
    });

    // --- Gemini API Integration ---
    async function callGeminiVisionAPI(prompt) {
        if (!currentImageBase64) {
            throw new Error("No image loaded.");
        }

        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${apiKey}`;
        
        const payload = {
            contents: [{
                parts: [
                    { text: prompt },
                    {
                        inlineData: {
                            mimeType: "image/jpeg", // Gemini accepts most image types here
                            data: currentImageBase64
                        }
                    }
                ]
            }],
            generationConfig: {
                temperature: 0.1, // Keep it factual
            }
        };

        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error?.message || "Failed to communicate with Gemini API.");
        }

        if (data.candidates && data.candidates.length > 0) {
            return data.candidates[0].content.parts[0].text;
        } else {
            throw new Error("Received empty response from Gemini.");
        }
    }
});

document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('chat-form');
    const inputField = document.getElementById('chat-input');
    const chatContainer = document.getElementById('chat-container');
    const brandTitle = document.querySelector('.brand-title');
    const uploadBtn = document.getElementById('upload-btn');
    const pdfInput = document.getElementById('pdf-input');
    const attachmentIndicator = document.getElementById('attachment-indicator');
    const attachmentName = document.getElementById('attachment-name');
    const removeAttachmentBtn = document.getElementById('remove-attachment-btn');

    uploadBtn.addEventListener('click', () => {
        pdfInput.click();
    });

    removeAttachmentBtn.addEventListener('click', () => {
        pdfInput.value = '';
        attachmentIndicator.style.display = 'none';
        // Note: A true robust system might notify the server to clear the context here
    });

    pdfInput.addEventListener('change', async () => {
        if (pdfInput.files.length > 0) {
            const file = pdfInput.files[0];
            attachmentName.textContent = file.name;
            attachmentIndicator.style.display = 'flex';
            
            const formData = new FormData();
            formData.append('pdf', file);
            
            try {
                const uploadLoaderId = appendLoading(); // Show thinking state
                const response = await fetch('/api/upload', {
                    method: 'POST',
                    body: formData
                });
                document.getElementById(uploadLoaderId).remove();
                
                const data = await response.json();
                if (data.error) {
                    alert('Error uploading PDF: ' + data.error);
                }
            } catch (err) {
                alert('Upload failed: ' + err.message);
            }
        }
    });


    // Automatically transition layout on first message
    let isFirstMessage = true;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const message = inputField.value.trim();
        if (!message) return;

        // Visual adjustment for the first search
        if (isFirstMessage) {
            if (brandTitle) brandTitle.style.display = 'none'; // Hide big logo
            chatContainer.style.display = 'flex'; // Show the chat area
            chatContainer.style.marginTop = '2rem';
            isFirstMessage = false;
        }

        // Add User Message to Chat
        appendMessage(message, 'user-msg');
        inputField.value = ''; // clear input

        // Show a loading indicator
        const loadingId = appendLoading();

        try {
            // Post to backend
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ message: message })
            });

            const data = await response.json();
            
            // Remove loading
            document.getElementById(loadingId).remove();

            if (data.error) {
                appendMessage(`**Error:** ${data.error}`, 'bot-msg');
            } else {
                // We use marked.js to render Markdown format returned by Gemini
                const formattedHtml = marked.parse(data.response);
                appendMessageHtml(formattedHtml, 'bot-msg');
            }
        } catch (error) {
            document.getElementById(loadingId).remove();
            appendMessage(`**Connection Error:** Failed to reach server. ${error.message}`, 'bot-msg');
        }
        
        // Scroll to bottom
        window.scrollTo({
            top: document.body.scrollHeight,
            behavior: 'smooth'
        });
    });

    // Helper to append raw text/markdown (will parse locally if needed, but here simple text)
    function appendMessage(text, className) {
        const msgDiv = document.createElement('div');
        msgDiv.className = className;
        
        // if user message, just text. if bot, maybe marked? we'll use appendMessageHtml for bot specifically to render HTML
        if(className === 'user-msg') {
            msgDiv.textContent = text;
        } else {
            msgDiv.innerHTML = marked.parse(text);
        }
        
        chatContainer.appendChild(msgDiv);
    }

    // Helper to append pre-parsed HTML
    function appendMessageHtml(htmlString, className) {
        const msgDiv = document.createElement('div');
        msgDiv.className = className;
        msgDiv.innerHTML = htmlString;
        chatContainer.appendChild(msgDiv);
    }

    // Add a simple loading state
    function appendLoading() {
        const id = 'loader-' + Date.now();
        const msgDiv = document.createElement('div');
        msgDiv.id = id;
        msgDiv.className = 'bot-msg';
        msgDiv.innerHTML = '<span style="color: #6c757d; font-style: italic;">Thinking...</span>';
        chatContainer.appendChild(msgDiv);
        return id;
    }
});

/**
 * Healthcare Chatbot Client Logic
 * Pure Vanilla JavaScript for beginner-friendly implementation
 */

let conversations = [];
let activeConversationId = null;

// DOM Elements
const newChatBtn = document.getElementById('new-chat-btn');
const startChatBtn = document.getElementById('start-chat-btn');
const conversationsContainer = document.getElementById('conversations-container');
const messagesContainer = document.getElementById('messages-container');
const chatInput = document.getElementById('chat-input');
const chatForm = document.getElementById('chat-form');
const sendBtn = document.getElementById('send-btn');
const welcomeView = document.getElementById('welcome-view');
const chatWorkspace = document.getElementById('chat-workspace');
const activeChatTitle = document.getElementById('active-chat-title');
const errorBanner = document.getElementById('error-banner');
const errorText = document.getElementById('error-text');
const closeErrorBtn = document.getElementById('close-error-btn');
const editActiveChatBtn = document.getElementById('edit-active-chat-btn');
const deleteActiveChatBtn = document.getElementById('delete-active-chat-btn');

// Initialize application
document.addEventListener('DOMContentLoaded', () => {
    init();
});

function init() {
    // Load conversations list
    loadConversations();

    // Event listeners
    newChatBtn.addEventListener('click', createConversation);
    startChatBtn.addEventListener('click', createConversation);
    
    chatForm.addEventListener('submit', (e) => {
        e.preventDefault();
        sendMessage();
    });

    chatInput.addEventListener('keydown', (e) => {
        // Send on Enter, allow line breaks on Shift+Enter
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            chatForm.dispatchEvent(new Event('submit'));
        }
    });

    closeErrorBtn.addEventListener('click', hideError);

    editActiveChatBtn.addEventListener('click', () => {
        if (activeConversationId) {
            const activeItem = document.querySelector(`.conversation-item[data-id="${activeConversationId}"]`);
            if (activeItem) {
                const titleSpan = activeItem.querySelector('.conv-title');
                startRenameConversation(activeConversationId, titleSpan, activeItem);
            }
        }
    });

    deleteActiveChatBtn.addEventListener('click', () => {
        if (activeConversationId) {
            deleteConversation(activeConversationId);
        }
    });

    // Textarea Auto-grow helper
    chatInput.addEventListener('input', function() {
        this.style.height = 'auto';
        this.style.height = (this.scrollHeight) + 'px';
        if (this.value === '') {
            this.style.height = 'auto';
        }
    });
}

// Show global banner error
function showError(msg) {
    errorText.innerText = msg;
    errorBanner.classList.remove('hidden');
    // Auto-hide error after 8 seconds
    setTimeout(hideError, 8000);
}

function hideError() {
    errorBanner.classList.add('hidden');
}

// Fetch all conversations from backend SQLite
async function loadConversations() {
    try {
        const response = await fetch('/api/conversations');
        if (!response.ok) throw new Error('Could not fetch conversations.');
        conversations = await response.json();
        renderConversationsList();
    } catch (err) {
        showError(err.message);
        conversationsContainer.innerHTML = '<div class="sidebar-empty">Failed to load chat history.</div>';
    }
}

// Inject conversations list into sidebar DOM
function renderConversationsList() {
    if (conversations.length === 0) {
        conversationsContainer.innerHTML = '<div class="sidebar-empty">No past chats.</div>';
        return;
    }

    conversationsContainer.innerHTML = '';
    conversations.forEach(conv => {
        const item = document.createElement('div');
        item.className = `conversation-item ${activeConversationId === conv.id ? 'active' : ''}`;
        item.dataset.id = conv.id;
        
        // Switch chat handler
        item.addEventListener('click', () => {
            loadConversationDetails(conv.id);
        });

        const titleWrapper = document.createElement('div');
        titleWrapper.className = 'conv-title-wrapper';

        const icon = document.createElement('span');
        icon.className = 'chat-bubble-icon';
        icon.innerText = '💬';

        const title = document.createElement('span');
        title.className = 'conv-title';
        title.innerText = conv.title;

        titleWrapper.appendChild(icon);
        titleWrapper.appendChild(title);

        const actionsContainer = document.createElement('div');
        actionsContainer.className = 'item-actions';

        const editBtn = document.createElement('button');
        editBtn.className = 'btn-edit-conv';
        editBtn.innerHTML = `<svg class="action-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>`;
        editBtn.title = 'Rename Chat';
        editBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            startRenameConversation(conv.id, title, item);
        });

        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'btn-delete-conv';
        deleteBtn.innerHTML = `<svg class="action-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path></svg>`;
        deleteBtn.title = 'Delete Chat';
        
        // Delete handler
        deleteBtn.addEventListener('click', (e) => {
            e.stopPropagation(); // Avoid switching chat when deleting
            deleteConversation(conv.id);
        });

        actionsContainer.appendChild(editBtn);
        actionsContainer.appendChild(deleteBtn);

        item.appendChild(titleWrapper);
        item.appendChild(actionsContainer);
        conversationsContainer.appendChild(item);
    });
}

// Create new conversation
async function createConversation() {
    hideError();
    try {
        const response = await fetch('/api/conversations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });
        if (!response.ok) throw new Error('Failed to create a new conversation.');
        const newConv = await response.json();
        
        activeConversationId = newConv.id;
        
        // Reload list and highlight active item
        await loadConversations();
        
        // Clear message viewport and show chat workspace
        messagesContainer.innerHTML = '';
        activeChatTitle.innerText = newConv.title;
        
        welcomeView.style.display = 'none';
        chatWorkspace.classList.remove('hidden');
        
        chatInput.value = '';
        chatInput.style.height = 'auto';
        chatInput.focus();
    } catch (err) {
        showError(err.message);
    }
}

// Load message history for chosen session
async function loadConversationDetails(id) {
    hideError();
    try {
        const response = await fetch(`/api/conversations/${id}`);
        if (!response.ok) throw new Error('Failed to fetch conversation history.');
        const data = await response.json();
        
        activeConversationId = id;
        activeChatTitle.innerText = data.title;
        
        // Render history in sidebar active state
        renderConversationsList();
        
        // Inject messages
        messagesContainer.innerHTML = '';
        if (data.messages && data.messages.length > 0) {
            data.messages.forEach(msg => {
                appendMessageBubble(msg.role, msg.content, msg.timestamp);
            });
        }
        
        welcomeView.style.display = 'none';
        chatWorkspace.classList.remove('hidden');
        
        scrollToBottom();
        chatInput.focus();
    } catch (err) {
        showError(err.message);
    }
}

// Delete conversation
async function deleteConversation(id) {
    if (!confirm('Are you sure you want to delete this chat session?')) return;
    
    hideError();
    try {
        const response = await fetch(`/api/conversations/${id}`, {
            method: 'DELETE'
        });
        if (!response.ok) throw new Error('Failed to delete conversation.');
        
        // If we deleted the active one, show welcome screen
        if (activeConversationId === id) {
            activeConversationId = null;
            chatWorkspace.classList.add('hidden');
            welcomeView.style.display = 'flex';
        }
        
        await loadConversations();
    } catch (err) {
        showError(err.message);
    }
}

// Send user message
async function sendMessage() {
    const text = chatInput.value.trim();
    if (!text || !activeConversationId) return;
    
    hideError();
    
    // Clear input
    chatInput.value = '';
    chatInput.style.height = 'auto';
    
    const timestamp = new Date().toISOString();
    
    // 1. Add user message locally instantly
    appendMessageBubble('user', text, timestamp);
    scrollToBottom();
    
    // 2. Add loader "Thinking..." state
    const loaderId = appendThinkingBubble();
    scrollToBottom();
    
    // Disable inputs while loading
    chatInput.disabled = true;
    sendBtn.disabled = true;
    
    try {
        const response = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                message: text,
                conversation_id: activeConversationId
            })
        });
        
        const data = await response.json();
        
        // Remove thinking loader bubble
        removeThinkingBubble(loaderId);
        
        if (!response.ok) {
            throw new Error(data.error || 'Server error while waiting for AI.');
        }
        
        // 3. Render Assistant reply
        appendMessageBubble('assistant', data.reply, new Date().toISOString());
        scrollToBottom();
        
        // 4. Refresh sidebar titles (since first user message updates "New Chat" title)
        await loadConversations();
    } catch (err) {
        removeThinkingBubble(loaderId);
        showError(err.message);
    } finally {
        chatInput.disabled = false;
        sendBtn.disabled = false;
        chatInput.focus();
    }
}

// Create and inject a message bubble
function appendMessageBubble(role, content, isoTimestamp) {
    const wrapper = document.createElement('div');
    wrapper.className = `message-wrapper ${role === 'user' ? 'user' : 'assistant'}`;
    
    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    if (role === 'user') {
        avatar.innerText = 'U';
    } else {
        const avatarImg = document.createElement('img');
        avatarImg.src = '/static/logo.png';
        avatarImg.alt = 'AI';
        avatarImg.className = 'bot-avatar-img';
        avatar.appendChild(avatarImg);
    }
    
    const contentBox = document.createElement('div');
    contentBox.className = 'message-content-box';
    
    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';
    bubble.innerText = content;
    
    const time = document.createElement('span');
    time.className = 'message-time';
    time.innerText = formatTime(isoTimestamp);
    
    contentBox.appendChild(bubble);
    contentBox.appendChild(time);
    
    wrapper.appendChild(avatar);
    wrapper.appendChild(contentBox);
    messagesContainer.appendChild(wrapper);
}

// Render "Thinking..." placeholder bubble
function appendThinkingBubble() {
    const loaderId = 'loader-' + Date.now();
    
    const wrapper = document.createElement('div');
    wrapper.className = 'message-wrapper assistant';
    wrapper.id = loaderId;
    
    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    const avatarImg = document.createElement('img');
    avatarImg.src = '/static/logo.png';
    avatarImg.alt = 'AI';
    avatarImg.className = 'bot-avatar-img';
    avatar.appendChild(avatarImg);
    
    const contentBox = document.createElement('div');
    contentBox.className = 'message-content-box';
    
    const bubble = document.createElement('div');
    bubble.className = 'typing-bubble';
    
    // 3 animated bouncing dots
    bubble.innerHTML = `
        <span class="dot"></span>
        <span class="dot"></span>
        <span class="dot"></span>
    `;
    
    contentBox.appendChild(bubble);
    wrapper.appendChild(avatar);
    wrapper.appendChild(contentBox);
    messagesContainer.appendChild(wrapper);
    
    return loaderId;
}

function removeThinkingBubble(id) {
    const loader = document.getElementById(id);
    if (loader) {
        loader.remove();
    }
}

// Format Date / time
function formatTime(isoString) {
    if (!isoString) return '';
    try {
        const date = new Date(isoString);
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (e) {
        return '';
    }
}

// Auto scroll to bottom
function scrollToBottom() {
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// Inline Rename conversation logic
function startRenameConversation(id, titleSpan, item) {
    if (item.querySelector('.rename-input')) return;
    
    const currentTitle = titleSpan.innerText;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'rename-input';
    input.value = currentTitle;
    
    // Hide title span and action buttons while editing
    const titleWrapper = item.querySelector('.conv-title-wrapper');
    titleSpan.style.display = 'none';
    titleWrapper.appendChild(input);
    
    const actions = item.querySelectorAll('.btn-edit-conv, .btn-delete-conv');
    actions.forEach(btn => btn.style.display = 'none');
    
    input.focus();
    input.select();
    
    let isSaved = false;
    
    const saveRename = async () => {
        if (isSaved) return;
        isSaved = true;
        
        const newTitle = input.value.trim();
        if (newTitle && newTitle !== currentTitle) {
            try {
                const response = await fetch(`/api/conversations/${id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ title: newTitle })
                });
                if (!response.ok) throw new Error('Failed to rename conversation.');
                const updated = await response.json();
                
                // Update local data
                titleSpan.innerText = updated.title;
                const convIndex = conversations.findIndex(c => c.id === id);
                if (convIndex !== -1) conversations[convIndex].title = updated.title;
                
                // If it's the active conversation, update the header title
                if (activeConversationId === id) {
                    activeChatTitle.innerText = updated.title;
                }
            } catch (err) {
                showError(err.message);
            }
        }
        
        // Cleanup
        input.remove();
        titleSpan.style.display = '';
        actions.forEach(btn => btn.style.display = '');
    };
    
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            saveRename();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            isSaved = true; // prevent saving on blur after cancel
            input.remove();
            titleSpan.style.display = '';
            actions.forEach(btn => btn.style.display = '');
        }
    });
    
    input.addEventListener('blur', () => {
        saveRename();
    });
    
    input.addEventListener('click', (e) => {
        e.stopPropagation();
    });
}

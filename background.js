// Background script for auto-save functionality
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'loginAttemptDetected') {
        handleLoginAttempt(request.credentials);
    }
});

async function handleLoginAttempt(credentials) {
    if (!credentials.username && !credentials.password) {
        return; // No credentials to save
    }

    try {
        // Check if password already exists for this website
        const result = await chrome.storage.local.get(['userData']);
        const userData = result.userData;
        
        if (userData && userData.passwords) {
            const existingPassword = userData.passwords.find(p => p.website === credentials.url);
            
            if (!existingPassword) {
                // Password doesn't exist, show auto-save prompt
                showAutoSavePrompt(credentials);
            }
        } else {
            // No passwords saved yet, show auto-save prompt
            showAutoSavePrompt(credentials);
        }
    } catch (error) {
        console.error('Error handling login attempt:', error);
    }
}

function showAutoSavePrompt(credentials) {
    // Create notification
    chrome.notifications.create({
        type: 'basic',
        iconUrl: 'icon48.png',
        title: 'Password Manager',
        message: `Save password for ${new URL(credentials.url).hostname}?`,
        buttons: [
            { title: 'Save' },
            { title: 'Not Now' }
        ],
        priority: 2
    });

    // Store credentials temporarily
    chrome.storage.local.set({ pendingAutoSave: credentials });
}

// Handle notification clicks
chrome.notifications.onButtonClicked.addListener(async (notificationId, buttonIndex) => {
    if (buttonIndex === 0) { // Save button
        const result = await chrome.storage.local.get(['pendingAutoSave', 'userData']);
        const credentials = result.pendingAutoSave;
        const userData = result.userData || { passwords: [] };
        
        if (credentials) {
            // Encrypt and save the password
            const encryptedPassword = await encryptPassword(credentials.password);
            
            const passwordEntry = {
                website: credentials.url,
                userID: credentials.username,
                password: encryptedPassword,
                timestamp: new Date().toISOString(),
                length: credentials.password.length,
                type: 'auto-save'
            };
            
            // Remove existing entry if any
            userData.passwords = userData.passwords.filter(p => p.website !== credentials.url);
            userData.passwords.unshift(passwordEntry);
            
            await chrome.storage.local.set({ userData });
            await chrome.storage.local.remove(['pendingAutoSave']);
            
            // Show success notification
            chrome.notifications.create({
                type: 'basic',
                iconUrl: 'icon48.png',
                title: 'Password Saved',
                message: `Password saved for ${new URL(credentials.url).hostname}`,
                priority: 1
            });
        }
    } else if (buttonIndex === 1) { // Not Now button
        chrome.storage.local.remove(['pendingAutoSave']);
    }
    
    chrome.notifications.clear(notificationId);
});

// Simple encryption function (for demo purposes)
async function encryptPassword(password) {
    // In a real extension, use proper encryption
    return btoa(unescape(encodeURIComponent(password)));
}

async function decryptPassword(encryptedPassword) {
    // In a real extension, use proper decryption
    return decodeURIComponent(escape(atob(encryptedPassword)));
}
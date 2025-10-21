// Add to the message listener in background.js
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  // ... existing message handling ...
  
  if (request.action === 'saveDetectedCredentials') {
    chrome.storage.local.get(['userData'], (result) => {
      const userData = result.userData || { passwords: [] };
      
      // Remove existing entry for this website
      userData.passwords = userData.passwords.filter(p => 
        p.website !== request.credentials.website
      );
      
      // Add new entry (password will be encrypted in the popup)
      userData.passwords.unshift({
        ...request.credentials,
        type: 'auto-detected',
        length: request.credentials.password.length
      });
      
      chrome.storage.local.set({ userData }, () => {
        sendResponse({ success: true });
        
        // Notify all tabs about the update
        chrome.tabs.query({}, (tabs) => {
          tabs.forEach(tab => {
            try {
              chrome.tabs.sendMessage(tab.id, {
                action: 'credentialsUpdated'
              });
            } catch (e) {
              // Tab might not have content script
            }
          });
        });
      });
    });
    return true;
  }
});
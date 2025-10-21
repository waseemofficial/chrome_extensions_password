// Enhanced background service worker with security features

chrome.runtime.onInstalled.addListener(() => {
  console.log('Advanced Password Manager Pro extension installed');
  
  // Set up default storage
  chrome.storage.local.get(['userData', 'settings'], (result) => {
    if (!result.settings) {
      chrome.storage.local.set({
        settings: {
          autoFill: true,
          security: {
            clearClipboard: true,
            timeout: 300
          }
        }
      });
    }
  });
});

// Enhanced auto-fill on page load
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    // Delay to ensure page is fully loaded
    setTimeout(() => {
      chrome.storage.local.get(['userData', 'settings'], (result) => {
        if (result.settings?.autoFill && result.userData?.passwords) {
          const savedPassword = result.userData.passwords.find(p => p.website === tab.url);
          
          if (savedPassword) {
            chrome.tabs.sendMessage(tabId, {
              action: 'autoFillExact',
              password: savedPassword.password, // Still encrypted, will be decrypted in content script
              username: savedPassword.userID
            }).catch(() => {
              // Content script might not be ready, ignore
            });
          }
        }
      });
    }, 1500);
  }
});

// Handle HTTP authentication requests
chrome.webRequest.onAuthRequired.addListener(
  (details, callback) => {
    // This is a basic implementation - in production, you'd want more sophisticated auth handling
    chrome.storage.local.get(['userData'], (result) => {
      if (result.userData && result.userData.passwords) {
        const savedPassword = result.userData.passwords.find(p => 
          p.website.includes(details.challenger.host)
        );
        
        if (savedPassword) {
          callback({
            authCredentials: {
              username: savedPassword.userID,
              password: savedPassword.password // Note: This would need decryption
            }
          });
          return;
        }
      }
      
      // Continue with normal auth prompt
      callback({});
    });
  },
  { urls: ["<all_urls>"] },
  ['blocking']
);

// Enhanced message handling
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getUserData') {
    chrome.storage.local.get(['userData'], (result) => {
      sendResponse({ userData: result.userData });
    });
    return true;
  }
  
  if (request.action === 'savePassword') {
    chrome.storage.local.get(['userData'], (result) => {
      const userData = result.userData || { passwords: [] };
      
      userData.passwords = userData.passwords.filter(p => p.website !== request.passwordEntry.website);
      userData.passwords.unshift(request.passwordEntry);
      
      chrome.storage.local.set({ userData }, () => {
        sendResponse({ success: true });
      });
    });
    return true;
  }
  
  if (request.action === 'checkAutoFill') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'canAutoFill' }, (response) => {
          sendResponse(response);
        });
      }
    });
    return true;
  }
});
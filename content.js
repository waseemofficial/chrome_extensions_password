class AdvancedPasswordAutoFiller {
  constructor() {
    this.init();
  }

  init() {
    this.setupMessageListener();
    this.enhancePasswordFields();
    this.attemptAutoFillOnPageLoad();
    this.setupPopupLoginDetection();
    this.setupHttpAuthDetection();
  }

  setupMessageListener() {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      if (request.action === 'autoFillExact') {
        const success = this.autoFillForm(request.username, request.password);
        sendResponse({ success });
      }
      return true;
    });
  }

  setupHttpAuthDetection() {
    // Listen for HTTP authentication dialogs
    this.injectAuthOverlayHandler();
  }

  injectAuthOverlayHandler() {
    // This attempts to handle basic auth popups by monitoring page changes
    let authAttempts = 0;
    
    const checkForAuth = () => {
      // Look for common auth indicators
      const pageText = document.body.innerText.toLowerCase();
      const isAuthPage = pageText.includes('authentication required') || 
                         pageText.includes('401') ||
                         pageText.includes('basic auth') ||
                         document.title.toLowerCase().includes('auth');
      
      if (isAuthPage && authAttempts < 3) {
        authAttempts++;
        this.attemptAutoFillOnPageLoad();
      }
    };
    
    // Check initially and after delays
    setTimeout(checkForAuth, 1000);
    setTimeout(checkForAuth, 3000);
    setTimeout(checkForAuth, 5000);
  }

  setupPopupLoginDetection() {
    this.injectPopupLoginHandler();
    this.observeForLoginModals();
  }

  injectPopupLoginHandler() {
    // Override window.open to detect login popups
    const originalWindowOpen = window.open;
    window.open = function(...args) {
      const newWindow = originalWindowOpen.apply(this, args);
      if (newWindow) {
        setTimeout(() => {
          try {
            newWindow.postMessage({ action: 'attemptAutoFill' }, '*');
          } catch (e) {
            // Cross-origin restriction, ignore
          }
        }, 1000);
      }
      return newWindow;
    };

    // Listen for auto-fill requests
    window.addEventListener('message', (event) => {
      if (event.data.action === 'attemptAutoFill') {
        this.attemptAutoFillOnPageLoad();
      }
    });
  }

  observeForLoginModals() {
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === 1) {
            this.checkForLoginModal(node);
          }
        });
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  checkForLoginModal(element) {
    const modalSelectors = [
      '.modal', '.login-modal', '.auth-modal', '.signin-modal',
      '[class*="modal"]', '[class*="login"]', '[class*="auth"]',
      '#loginModal', '#authModal', '#signinModal',
      '.basic-auth', '[class*="basic"]', '[class*="auth"]'
    ];

    const isModal = modalSelectors.some(selector => 
      element.matches?.(selector) || element.querySelector?.(selector)
    );

    if (isModal) {
      setTimeout(() => {
        this.enhancePasswordFields();
        this.attemptAutoFillInElement(element);
      }, 500);
    }
  }

  attemptAutoFillInElement(element) {
    const passwordFields = element.querySelectorAll?.('input[type="password"]') || [];
    if (passwordFields.length > 0) {
      this.attemptAutoFillOnPageLoad();
    }
  }

  async attemptAutoFillOnPageLoad() {
    const website = window.location.href;
    
    const data = await new Promise(resolve => {
      chrome.storage.local.get(['userData'], resolve);
    });
    
    if (data.userData && data.userData.passwords) {
      const savedPassword = data.userData.passwords.find(p => p.website === website);
      
      if (savedPassword) {
        console.log('Auto-filling saved password for:', website);
        this.autoFillForm(savedPassword.userID, savedPassword.password);
      } else {
        // Try domain match for basic auth pages
        const domainMatch = data.userData.passwords.find(p => {
          try {
            const savedUrl = new URL(p.website);
            const currentUrl = new URL(website);
            return savedUrl.hostname === currentUrl.hostname;
          } catch {
            return false;
          }
        });
        
        if (domainMatch) {
          console.log('Auto-filling domain match for:', website);
          this.autoFillForm(domainMatch.userID, domainMatch.password);
        }
      }
    }
  }

  enhancePasswordFields() {
    this.markPasswordFields();
    this.addAutoFillButtons();
    
    const observer = new MutationObserver(() => {
      this.markPasswordFields();
      this.addAutoFillButtons();
    });
    
    observer.observe(document.body, { childList: true, subtree: true });
  }

  markPasswordFields() {
    const passwordFields = document.querySelectorAll('input[type="password"]');
    
    passwordFields.forEach(field => {
      if (!field.hasAttribute('data-password-gen-enhanced')) {
        field.setAttribute('data-password-gen-enhanced', 'true');
        
        field.style.borderLeft = '3px solid #4CAF50';
        field.style.paddingLeft = '8px';
        
        field.addEventListener('focus', () => {
          field.style.borderLeftColor = '#2196F3';
        });
        
        field.addEventListener('blur', () => {
          field.style.borderLeftColor = '#4CAF50';
        });
      }
    });
  }

  addAutoFillButtons() {
    document.querySelectorAll('.password-gen-auto-fill-btn').forEach(btn => btn.remove());
    
    const passwordFields = document.querySelectorAll('input[type="password"]');
    
    passwordFields.forEach(passwordField => {
      const usernameField = this.findUsernameField(passwordField);
      
      if (usernameField) {
        this.createAutoFillButton(passwordField, usernameField);
      }
    });
  }

  findUsernameField(passwordField) {
    // Look in the same form first
    const form = passwordField.closest('form');
    if (form) {
      const usernameSelectors = [
        'input[type="text"]', 'input[type="email"]',
        'input[name*="user"]', 'input[name*="login"]', 'input[name*="email"]',
        'input[id*="user"]', 'input[id*="login"]', 'input[id*="email"]'
      ];
      
      for (const selector of usernameSelectors) {
        const field = form.querySelector(selector);
        if (field && field.type !== 'password' && field.offsetParent !== null) {
          return field;
        }
      }
    }
    
    // If not found in form, look nearby
    const container = passwordField.closest('div, section, .container, .form-group') || document.body;
    const nearbyFields = container.querySelectorAll('input[type="text"], input[type="email"]');
    
    for (const field of nearbyFields) {
      if (field.offsetParent !== null && field !== passwordField) {
        return field;
      }
    }
    
    return null;
  }

  createAutoFillButton(passwordField, usernameField) {
    const button = document.createElement('button');
    button.className = 'password-gen-auto-fill-btn';
    button.innerHTML = '🔐 Auto-Fill';
    button.type = 'button';
    
    Object.assign(button.style, {
      position: 'absolute',
      background: '#4CAF50',
      color: 'white',
      border: 'none',
      borderRadius: '4px',
      padding: '4px 8px',
      fontSize: '11px',
      cursor: 'pointer',
      zIndex: '10000',
      marginLeft: '5px'
    });
    
    const passwordRect = passwordField.getBoundingClientRect();
    button.style.left = (passwordRect.right + window.scrollX + 5) + 'px';
    button.style.top = (passwordRect.top + window.scrollY) + 'px';
    
    button.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      
      const website = window.location.href;
      const data = await new Promise(resolve => {
        chrome.storage.local.get(['userData'], resolve);
      });
      
      if (data.userData && data.userData.passwords) {
        const savedPassword = data.userData.passwords.find(p => p.website === website);
        
        if (savedPassword) {
          this.fillField(usernameField, savedPassword.userID);
          this.fillField(passwordField, savedPassword.password);
          this.showAutoFillSuccess(passwordField);
        } else {
          this.showAutoFillError(passwordField, 'No saved password for this exact URL');
        }
      }
    });
    
    document.body.appendChild(button);
  }

  autoFillForm(username, password) {
    let filled = false;
    
    // Method 1: Find forms
    const forms = document.querySelectorAll('form');
    forms.forEach(form => {
      const usernameField = this.findUsernameField(form.querySelector('input[type="password"]'));
      const passwordField = form.querySelector('input[type="password"]');
      
      if (usernameField && passwordField) {
        this.fillField(usernameField, username);
        this.fillField(passwordField, password);
        this.showAutoFillSuccess(passwordField);
        filled = true;
      }
    });
    
    // Method 2: Find standalone fields
    if (!filled) {
      const passwordFields = document.querySelectorAll('input[type="password"]');
      passwordFields.forEach(passwordField => {
        const usernameField = this.findUsernameField(passwordField);
        if (usernameField) {
          this.fillField(usernameField, username);
          this.fillField(passwordField, password);
          this.showAutoFillSuccess(passwordField);
          filled = true;
        }
      });
    }
    
    // Method 3: Try common field names (especially for basic auth-like pages)
    if (!filled) {
      const commonUsernameFields = [
        'input[name="username"]', 'input[name="email"]', 'input[name="login"]', 'input[name="user"]',
        'input[id="username"]', 'input[id="email"]', 'input[autocomplete="username"]', 'input[autocomplete="email"]',
        'input[type="text"]:first-of-type' // First text input on page
      ];
      
      const commonPasswordFields = [
        'input[name="password"]', 'input[id="password"]', 'input[autocomplete="current-password"]',
        'input[type="password"]:first-of-type' // First password input on page
      ];
      
      for (const userSelector of commonUsernameFields) {
        for (const passSelector of commonPasswordFields) {
          const userField = document.querySelector(userSelector);
          const passField = document.querySelector(passSelector);
          
          if (userField && passField) {
            this.fillField(userField, username);
            this.fillField(passField, password);
            this.showAutoFillSuccess(passField);
            filled = true;
            break;
          }
        }
        if (filled) break;
      }
    }
    
    return filled;
  }

  fillField(field, value) {
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  }

  showAutoFillSuccess(field) {
    const originalStyle = field.style.cssText;
    field.style.border = '2px solid #4CAF50';
    field.style.boxShadow = '0 0 8px rgba(76, 175, 80, 0.5)';
    
    setTimeout(() => {
      field.style.cssText = originalStyle;
    }, 2000);
  }

  showAutoFillError(field, message) {
    console.log('Auto-fill error:', message);
    field.style.border = '2px solid #f44336';
    
    setTimeout(() => {
      field.style.border = '';
    }, 3000);
  }
}

// Initialize
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    new AdvancedPasswordAutoFiller();
  });
} else {
  new AdvancedPasswordAutoFiller();
}
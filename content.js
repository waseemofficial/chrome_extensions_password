// Add these methods to the AdvancedPasswordAutoFiller class

class AdvancedPasswordAutoFiller {
  constructor() {
    this.loginFields = {};
    this.loginActivityDetected = false;
    this.init();
  }

  // ... existing methods ...

  setupLoginDetection() {
    this.monitorFormSubmissions();
    this.monitorPasswordChanges();
    this.detectLoginForms();
  }

  monitorFormSubmissions() {
    document.addEventListener('submit', (e) => {
      const form = e.target;
      const passwordFields = form.querySelectorAll('input[type="password"]');
      
      if (passwordFields.length > 0) {
        this.loginActivityDetected = true;
        this.captureLoginFields(form);
        
        // Check if we should offer to save these credentials
        setTimeout(() => {
          this.checkIfCredentialsShouldBeSaved(form);
        }, 500);
      }
    }, true);
  }

  monitorPasswordChanges() {
    document.addEventListener('input', (e) => {
      if (e.target.type === 'password' && e.target.value) {
        this.loginActivityDetected = true;
        this.capturePasswordField(e.target);
      }
      
      if ((e.target.type === 'text' || e.target.type === 'email') && 
          this.isLikelyUsernameField(e.target)) {
        this.captureUsernameField(e.target);
      }
    }, true);
  }

  isLikelyUsernameField(field) {
    const fieldName = (field.name || '').toLowerCase();
    const fieldId = (field.id || '').toLowerCase();
    const placeholder = (field.placeholder || '').toLowerCase();
    
    const usernameIndicators = [
      'user', 'login', 'email', 'account', 'name', 'id'
    ];
    
    return usernameIndicators.some(indicator => 
      fieldName.includes(indicator) || 
      fieldId.includes(indicator) ||
      placeholder.includes(indicator)
    );
  }

  captureLoginFields(form) {
    const usernameField = this.findUsernameField(form.querySelector('input[type="password"]'));
    const passwordField = form.querySelector('input[type="password"]');
    
    if (usernameField) {
      this.loginFields.username = {
        element: usernameField,
        value: usernameField.value,
        name: usernameField.name || usernameField.id || 'username'
      };
    }
    
    if (passwordField) {
      this.loginFields.password = {
        element: passwordField,
        value: passwordField.value,
        name: passwordField.name || passwordField.id || 'password'
      };
    }
  }

  capturePasswordField(field) {
    this.loginFields.password = {
      element: field,
      value: field.value,
      name: field.name || field.id || 'password'
    };
  }

  captureUsernameField(field) {
    this.loginFields.username = {
      element: field,
      value: field.value,
      name: field.name || field.id || 'username'
    };
  }

  checkIfCredentialsShouldBeSaved(form) {
    const hasCredentials = this.loginFields.username?.value && this.loginFields.password?.value;
    const currentUrl = window.location.href;
    
    if (hasCredentials) {
      // Check if we already have credentials for this site
      chrome.storage.local.get(['userData'], (result) => {
        if (result.userData && result.userData.passwords) {
          const existingEntry = result.userData.passwords.find(p => p.website === currentUrl);
          
          if (!existingEntry) {
            // Show notification or badge that we can save these credentials
            this.showSavePrompt();
          }
        }
      });
    }
  }

  showSavePrompt() {
    // Create a subtle notification that credentials can be saved
    const prompt = document.createElement('div');
    prompt.innerHTML = `
      <div style="
        position: fixed;
        top: 20px;
        right: 20px;
        background: #4CAF50;
        color: white;
        padding: 12px 16px;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        z-index: 10000;
        font-size: 14px;
        max-width: 300px;
        animation: slideInRight 0.3s ease-out;
      ">
        <strong>💾 Save Login?</strong>
        <p style="margin: 5px 0; font-size: 12px;">Save these credentials to Password Manager?</p>
        <div style="display: flex; gap: 8px; margin-top: 8px;">
          <button id="saveCredsYes" style="
            background: white; 
            color: #4CAF50; 
            border: none; 
            padding: 6px 12px; 
            border-radius: 4px; 
            cursor: pointer;
            font-size: 12px;
            font-weight: bold;
          ">Save</button>
          <button id="saveCredsNo" style="
            background: transparent; 
            color: white; 
            border: 1px solid white; 
            padding: 6px 12px; 
            border-radius: 4px; 
            cursor: pointer;
            font-size: 12px;
          ">Not Now</button>
        </div>
      </div>
    `;
    
    document.body.appendChild(prompt);
    
    prompt.querySelector('#saveCredsYes').addEventListener('click', () => {
      this.saveDetectedCredentials();
      prompt.remove();
    });
    
    prompt.querySelector('#saveCredsNo').addEventListener('click', () => {
      prompt.remove();
    });
    
    // Auto-remove after 10 seconds
    setTimeout(() => {
      if (document.body.contains(prompt)) {
        prompt.remove();
      }
    }, 10000);
  }

  saveDetectedCredentials() {
    const credentials = {
      website: window.location.href,
      userID: this.loginFields.username?.value || '',
      password: this.loginFields.password?.value || '',
      timestamp: new Date().toISOString()
    };
    
    chrome.runtime.sendMessage({
      action: 'saveDetectedCredentials',
      credentials: credentials
    });
  }

  detectLoginForms() {
    // Look for common login form patterns
    const loginIndicators = [
      'form[action*="login"]',
      'form[action*="signin"]',
      'form[action*="auth"]',
      'form[id*="login"]',
      'form[id*="signin"]',
      'form[class*="login"]',
      'form[class*="signin"]'
    ];
    
    loginIndicators.forEach(selector => {
      const forms = document.querySelectorAll(selector);
      forms.forEach(form => {
        this.loginActivityDetected = true;
        this.captureLoginFields(form);
      });
    });
  }

  // Add message listener for new actions
  setupMessageListener() {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      if (request.action === 'autoFillExact') {
        const success = this.autoFillForm(request.username, request.password);
        sendResponse({ success });
      }
      
      if (request.action === 'getCurrentWebsite') {
        sendResponse({ website: window.location.hostname });
      }
      
      if (request.action === 'scanLoginFields') {
        const fields = {
          username: this.loginFields.username ? {
            value: this.loginFields.username.value,
            name: this.loginFields.username.name
          } : null,
          password: this.loginFields.password ? {
            value: this.loginFields.password.value,
            name: this.loginFields.password.name
          } : null
        };
        sendResponse({ fields });
      }
      
      if (request.action === 'checkLoginActivity') {
        const hasLoginActivity = this.loginActivityDetected;
        const fields = {
          username: this.loginFields.username ? {
            value: this.loginFields.username.value,
            name: this.loginFields.username.name
          } : null,
          password: this.loginFields.password ? {
            value: this.loginFields.password.value,
            name: this.loginFields.password.name
          } : null
        };
        sendResponse({ 
          hasLoginActivity,
          fields: (fields.username || fields.password) ? fields : null
        });
      }
      
      return true;
    });
  }

  // Update init method
  init() {
    this.setupMessageListener();
    this.enhancePasswordFields();
    this.attemptAutoFillOnPageLoad();
    this.setupPopupLoginDetection();
    this.setupHttpAuthDetection();
    this.setupLoginDetection(); // Add this line
  }
}
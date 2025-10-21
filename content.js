// Content script for password field detection and auto-save
(function() {
    'use strict';

    let detectedFields = {
        username: null,
        password: null
    };

    let loginButtonClicked = false;
    let credentialsUsed = false;

    // Detect password fields on page load
    function detectPasswordFields() {
        const passwordFields = document.querySelectorAll('input[type="password"]');
        const usernameFields = document.querySelectorAll('input[type="text"], input[type="email"], input[name*="user"], input[name*="email"], input[name*="login"]');
        
        detectedFields = {
            username: null,
            password: null
        };

        // Find the most likely username field
        if (usernameFields.length > 0) {
            detectedFields.username = {
                element: usernameFields[0],
                value: usernameFields[0].value,
                name: usernameFields[0].name || 'username',
                type: 'username'
            };
        }

        // Find password fields
        if (passwordFields.length > 0) {
            detectedFields.password = {
                element: passwordFields[0],
                value: passwordFields[0].value,
                name: passwordFields[0].name || 'password',
                type: 'password'
            };
        }

        return detectedFields;
    }

    // Detect login button clicks
    function detectLoginButtons() {
        const loginButtons = document.querySelectorAll(
            'button[type="submit"], input[type="submit"], ' +
            'button:contains("Sign In"), button:contains("Login"), ' +
            'button:contains("Log in"), button:contains("sign in"), ' +
            '[onclick*="login"], [onclick*="signin"], ' +
            'form button, form input[type="submit"]'
        );

        loginButtons.forEach(button => {
            button.addEventListener('click', function(e) {
                loginButtonClicked = true;
                const fields = detectPasswordFields();
                
                // Check if credentials were used
                if ((fields.username && fields.username.value) || (fields.password && fields.password.value)) {
                    credentialsUsed = true;
                    
                    // Send message to background script
                    chrome.runtime.sendMessage({
                        action: 'loginAttemptDetected',
                        credentials: {
                            username: fields.username ? fields.username.value : '',
                            password: fields.password ? fields.password.value : '',
                            url: window.location.href,
                            timestamp: new Date().toISOString()
                        }
                    });
                }
            }, true);
        });
    }

    // Monitor form submissions
    function monitorFormSubmissions() {
        const forms = document.querySelectorAll('form');
        
        forms.forEach(form => {
            form.addEventListener('submit', function(e) {
                const fields = detectPasswordFields();
                
                if ((fields.username && fields.username.value) || (fields.password && fields.password.value)) {
                    credentialsUsed = true;
                    
                    chrome.runtime.sendMessage({
                        action: 'loginAttemptDetected',
                        credentials: {
                            username: fields.username ? fields.username.value : '',
                            password: fields.password ? fields.password.value : '',
                            url: window.location.href,
                            timestamp: new Date().toISOString()
                        }
                    });
                }
            }, true);
        });
    }

    // Listen for messages from popup
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        switch (request.action) {
            case 'scanLoginFields':
                const fields = detectPasswordFields();
                sendResponse({ fields: fields });
                break;
                
            case 'checkLoginActivity':
                const currentFields = detectPasswordFields();
                const hasLoginActivity = loginButtonClicked || credentialsUsed;
                sendResponse({ 
                    hasLoginActivity: hasLoginActivity,
                    fields: currentFields
                });
                break;
                
            case 'autoFill':
                const fillFields = detectPasswordFields();
                if (fillFields.username && request.credentials.username) {
                    fillFields.username.element.value = request.credentials.username;
                    fillFields.username.element.dispatchEvent(new Event('input', { bubbles: true }));
                }
                if (fillFields.password && request.credentials.password) {
                    fillFields.password.element.value = request.credentials.password;
                    fillFields.password.element.dispatchEvent(new Event('input', { bubbles: true }));
                }
                sendResponse({ success: true });
                break;
                
            default:
                sendResponse({ error: 'Unknown action' });
        }
        
        return true; // Keep message channel open for async response
    });

    // Monitor input fields for changes
    function monitorInputFields() {
        const observer = new MutationObserver(function(mutations) {
            mutations.forEach(function(mutation) {
                if (mutation.type === 'attributes' && mutation.attributeName === 'value') {
                    detectPasswordFields();
                }
            });
        });

        const inputs = document.querySelectorAll('input[type="text"], input[type="email"], input[type="password"]');
        inputs.forEach(input => {
            observer.observe(input, { attributes: true, attributeFilter: ['value'] });
            
            // Also listen for input events
            input.addEventListener('input', function() {
                detectPasswordFields();
            });
        });
    }

    // Initialize
    function init() {
        detectPasswordFields();
        detectLoginButtons();
        monitorFormSubmissions();
        monitorInputFields();
        
        console.log('Password Manager content script loaded');
    }

    // Start when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
// Global variables
let userData = null;
let currentTabInfo = null;

// DOM Elements
const userSetup = document.getElementById('userSetup');
const mainInterface = document.getElementById('mainInterface');
const usernameInput = document.getElementById('username');
const saveUserBtn = document.getElementById('saveUser');
const currentUser = document.getElementById('currentUser');
const changeUserBtn = document.getElementById('changeUser');
const changeUserModal = document.getElementById('changeUserModal');
const newUsernameInput = document.getElementById('newUsername');
const confirmUserChange = document.getElementById('confirmUserChange');
const cancelUserChange = document.getElementById('cancelUserChange');

// Tab elements
const tabBtns = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');

// Generate Tab
const websiteInput = document.getElementById('website');
const customUserID = document.getElementById('customUserID');
const passwordLength = document.getElementById('passwordLength');
const passwordType = document.getElementById('passwordType');
const includeUppercase = document.getElementById('includeUppercase');
const includeLowercase = document.getElementById('includeLowercase');
const includeNumbers = document.getElementById('includeNumbers');
const includeSymbols = document.getElementById('includeSymbols');
const passwordDisplay = document.getElementById('passwordDisplay');
const generateBtn = document.getElementById('generateBtn');
const copyBtn = document.getElementById('copyBtn');
const saveGeneratedBtn = document.getElementById('saveGeneratedBtn');

// Manual Tab
const manualWebsite = document.getElementById('manualWebsite');
const manualUserID = document.getElementById('manualUserID');
const manualPassword = document.getElementById('manualPassword');
const passwordStrength = document.getElementById('passwordStrength');
const saveManualBtn = document.getElementById('saveManualBtn');
const generateForManualBtn = document.getElementById('generateForManualBtn');

// Alert Tab
const alertWebsite = document.getElementById('alertWebsite');
const alertUserID = document.getElementById('alertUserID');
const alertPassword = document.getElementById('alertPassword');
const detectedFieldsList = document.getElementById('detectedFieldsList');
const quickSaveBtn = document.getElementById('quickSaveBtn');
const scanPageBtn = document.getElementById('scanPageBtn');

// Action Buttons
const autoFillBtn = document.getElementById('autoFillBtn');
const viewPasswords = document.getElementById('viewPasswords');

// Current Page Info
const currentPageInfo = document.getElementById('currentPageInfo');
const savedPasswordInfo = document.getElementById('savedPasswordInfo');
const loginDetectionInfo = document.getElementById('loginDetectionInfo');
const passwordStatus = document.getElementById('passwordStatus');

// Modals
const quickSaveModal = document.getElementById('quickSaveModal');
const closeQuickSave = document.getElementById('closeQuickSave');

// Password Status Sections
const passwordGeneratorSection = document.getElementById('passwordGeneratorSection');
const passwordTypeSection = document.getElementById('passwordTypeSection');
const settingsGrid = document.getElementById('settingsGrid');

// Initialize the extension
document.addEventListener('DOMContentLoaded', function() {
    initializeExtension();
});

async function initializeExtension() {
    await loadUserData();
    await loadCurrentTabInfo();
    setupEventListeners();
    
    // Check for auto-save credentials
    await checkForAutoSave();
}

async function loadUserData() {
    const result = await chrome.storage.local.get(['userData']);
    userData = result.userData;
    
    if (!userData || !userData.username) {
        userSetup.classList.remove('hidden');
        mainInterface.classList.add('hidden');
    } else {
        userSetup.classList.add('hidden');
        mainInterface.classList.remove('hidden');
        currentUser.textContent = `User: ${userData.username}`;
        await checkForSavedPassword();
        await updatePasswordStatus();
        await checkForLoginActivity();
    }
}

async function loadCurrentTabInfo() {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab && tab.url) {
            currentTabInfo = tab;
            const url = new URL(tab.url);
            
            currentPageInfo.innerHTML = `
                <strong>URL:</strong> ${tab.url}<br>
                <strong>Domain:</strong> ${url.hostname}<br>
                <strong>Path:</strong> ${url.pathname}
            `;
            
            // Update all website inputs
            websiteInput.value = tab.url;
            manualWebsite.value = tab.url;
            alertWebsite.value = tab.url;
            
            await checkForSavedPassword();
            await updatePasswordStatus();
            await checkForLoginActivity();
            
            // Auto-generate password
            generatePassword();
        }
    } catch (error) {
        currentPageInfo.textContent = 'Cannot access current page';
        console.error('Error loading tab info:', error);
    }
}

function setupEventListeners() {
    // User setup
    saveUserBtn.addEventListener('click', saveUser);
    changeUserBtn.addEventListener('click', () => changeUserModal.classList.remove('hidden'));
    confirmUserChange.addEventListener('click', confirmUserChangeHandler);
    cancelUserChange.addEventListener('click', () => changeUserModal.classList.add('hidden'));
    
    // Tab system
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabName = btn.getAttribute('data-tab');
            switchTab(tabName);
        });
    });
    
    // Generate tab
    generateBtn.addEventListener('click', generatePassword);
    copyBtn.addEventListener('click', copyPassword);
    saveGeneratedBtn.addEventListener('click', saveGeneratedPassword);
    
    // Manual tab
    saveManualBtn.addEventListener('click', saveManualPassword);
    generateForManualBtn.addEventListener('click', generateForManual);
    manualPassword.addEventListener('input', checkPasswordStrength);
    
    // Alert tab
    quickSaveBtn.addEventListener('click', quickSavePassword);
    scanPageBtn.addEventListener('click', scanPageForFields);
    closeQuickSave.addEventListener('click', () => quickSaveModal.classList.add('hidden'));
    
    // Action buttons
    autoFillBtn.addEventListener('click', autoFillCurrentPage);
    viewPasswords.addEventListener('click', viewAllPasswords);
    
    // Password settings
    const settings = [includeUppercase, includeLowercase, includeNumbers, includeSymbols];
    settings.forEach(setting => {
        setting.addEventListener('change', generatePassword);
    });
    passwordLength.addEventListener('change', generatePassword);
    passwordType.addEventListener('change', generatePassword);
}

function switchTab(tabName) {
    // Update tab buttons
    tabBtns.forEach(btn => btn.classList.remove('active'));
    document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
    
    // Update tab content
    tabContents.forEach(content => content.classList.remove('active'));
    document.getElementById(`${tabName}Tab`).classList.add('active');
    
    // Tab-specific initialization
    if (tabName === 'alert' && currentTabInfo) {
        updateAlertFromCurrent();
    }
}

// User Management
async function saveUser() {
    const username = usernameInput.value.trim();
    if (!username) {
        alert('Please enter a username');
        return;
    }
    
    userData = {
        username: username,
        passwords: []
    };
    
    await chrome.storage.local.set({ userData });
    userSetup.classList.add('hidden');
    mainInterface.classList.remove('hidden');
    currentUser.textContent = `User: ${username}`;
    
    await checkForSavedPassword();
    await updatePasswordStatus();
}

async function confirmUserChangeHandler() {
    const newUsername = newUsernameInput.value.trim();
    if (!newUsername) {
        alert('Please enter a new username');
        return;
    }
    
    userData.username = newUsername;
    await chrome.storage.local.set({ userData });
    currentUser.textContent = `User: ${newUsername}`;
    changeUserModal.classList.add('hidden');
    newUsernameInput.value = '';
}

// Password Generation
function generatePassword() {
    const length = parseInt(passwordLength.value);
    const type = passwordType.value;
    
    let charset = '';
    
    if (includeLowercase.checked) charset += 'abcdefghijklmnopqrstuvwxyz';
    if (includeUppercase.checked) charset += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    if (includeNumbers.checked) charset += '0123456789';
    if (includeSymbols.checked) charset += '!@#$%^&*()_+-=[]{}|;:,.<>?';
    
    // If no character types selected, use all
    if (!charset) {
        charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
    }
    
    let password = '';
    for (let i = 0; i < length; i++) {
        password += charset.charAt(Math.floor(Math.random() * charset.length));
    }
    
    passwordDisplay.textContent = password;
    return password;
}

function copyPassword() {
    const password = passwordDisplay.textContent;
    if (password && password !== 'Click "Generate" to create a password') {
        navigator.clipboard.writeText(password).then(() => {
            copyBtn.textContent = 'Copied!';
            setTimeout(() => {
                copyBtn.textContent = 'Copy Password';
            }, 2000);
        });
    }
}

// Password Strength Check
function checkPasswordStrength() {
    const password = manualPassword.value;
    let strength = 0;
    let message = '';
    let color = '#dc3545';
    
    if (password.length === 0) {
        passwordStrength.textContent = '';
        return;
    }
    
    if (password.length >= 8) strength++;
    if (password.length >= 12) strength++;
    if (/[a-z]/.test(password)) strength++;
    if (/[A-Z]/.test(password)) strength++;
    if (/[0-9]/.test(password)) strength++;
    if (/[^A-Za-z0-9]/.test(password)) strength++;
    
    if (strength <= 2) {
        message = 'Weak';
        color = '#dc3545';
    } else if (strength <= 4) {
        message = 'Medium';
        color = '#ffc107';
    } else {
        message = 'Strong';
        color = '#28a745';
    }
    
    passwordStrength.innerHTML = `<span style="color: ${color}">${message}</span>`;
}

// Alert Tab Functions
function updateAlertFromCurrent() {
    if (currentTabInfo) {
        alertWebsite.value = currentTabInfo.url;
    }
    if (userData) {
        alertUserID.value = userData.username;
    }
    scanPageForFields();
}

async function scanPageForFields() {
    if (!currentTabInfo) return;
    
    try {
        const response = await chrome.tabs.sendMessage(currentTabInfo.id, {
            action: 'scanLoginFields'
        });
        
        if (response && response.fields) {
            displayDetectedFields(response.fields);
        } else {
            detectedFieldsList.innerHTML = '<div class="no-fields">No login fields detected on this page.</div>';
        }
    } catch (error) {
        detectedFieldsList.innerHTML = '<div class="scan-error">Could not scan page. Make sure you\'re on a login page.</div>';
    }
}

function displayDetectedFields(fields) {
    if (!fields.username && !fields.password) {
        detectedFieldsList.innerHTML = '<div class="no-fields">No username or password fields found.</div>';
        return;
    }
    
    let html = '<div class="detected-fields-grid">';
    
    if (fields.username) {
        html += `
            <div class="field-item">
                <span class="field-type">👤 Username:</span>
                <span class="field-value">${fields.username.value || 'Empty'}</span>
                <button class="btn-small btn-copy" data-type="username" data-value="${fields.username.value || ''}">Use</button>
            </div>
        `;
    }
    
    if (fields.password) {
        html += `
            <div class="field-item">
                <span class="field-type">🔒 Password:</span>
                <span class="field-value">${fields.password.value ? '••••••••' : 'Empty'}</span>
                <button class="btn-small btn-copy" data-type="password" data-value="${fields.password.value || ''}">Use</button>
            </div>
        `;
    }
    
    html += '</div>';
    detectedFieldsList.innerHTML = html;
    
    // Add event listeners to use buttons
    detectedFieldsList.querySelectorAll('.btn-copy').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const value = btn.getAttribute('data-value');
            const type = btn.getAttribute('data-type');
            
            if (type === 'username') {
                alertUserID.value = value;
            } else if (type === 'password') {
                alertPassword.value = value;
            }
            
            btn.textContent = '✓ Used';
            btn.disabled = true;
            setTimeout(() => {
                btn.textContent = 'Use';
                btn.disabled = false;
            }, 2000);
        });
    });
}

async function quickSavePassword() {
    const website = alertWebsite.value.trim();
    const userID = alertUserID.value.trim();
    const password = alertPassword.value.trim();
    
    if (!website || !userID || !password) {
        alert('Please fill in all fields for quick save');
        return;
    }
    
    try {
        new URL(website);
    } catch {
        alert('Please enter a valid URL');
        return;
    }
    
    const encryptedPassword = await encryptPassword(password);
    
    const passwordEntry = {
        website: website,
        userID: userID,
        password: encryptedPassword,
        timestamp: new Date().toISOString(),
        length: password.length,
        type: 'quick-save'
    };
    
    // Remove existing entry
    if (userData.passwords) {
        userData.passwords = userData.passwords.filter(p => p.website !== website);
    } else {
        userData.passwords = [];
    }
    
    userData.passwords.unshift(passwordEntry);
    await chrome.storage.local.set({ userData });
    
    quickSaveModal.classList.remove('hidden');
    alertPassword.value = '';
    
    await updatePasswordStatus();
    await checkForSavedPassword();
}

// Password Status Management
async function updatePasswordStatus() {
    if (!userData || !userData.passwords || !currentTabInfo) return;
    
    const currentUrl = currentTabInfo.url;
    const exactMatch = userData.passwords.find(p => p.website === currentUrl);
    
    if (exactMatch) {
        passwordStatus.innerHTML = `
            <div class="password-exists-indicator">
                <span class="exists-badge">✅</span>
                <div class="status-content">
                    <div class="status-title">Password already saved for this page</div>
                    <div class="status-description">User ID: ${exactMatch.userID}</div>
                </div>
            </div>
        `;
        
        // Hide generator sections
        passwordGeneratorSection.style.display = 'none';
        passwordTypeSection.style.display = 'none';
        settingsGrid.style.display = 'none';
        document.getElementById('generateBtn').style.display = 'none';
        
    } else {
        passwordStatus.innerHTML = `
            <div class="password-missing-indicator">
                <span class="missing-badge">⚠️</span>
                <div class="status-content">
                    <div class="status-title">No password saved for this page</div>
                    <div class="status-description">Generate a new password or enter one manually</div>
                </div>
            </div>
        `;
        
        // Show generator sections
        passwordGeneratorSection.style.display = 'block';
        passwordTypeSection.style.display = 'block';
        settingsGrid.style.display = 'grid';
        document.getElementById('generateBtn').style.display = 'block';
    }
}

async function checkForSavedPassword() {
    if (!userData || !userData.passwords || !currentTabInfo) return;
    
    const currentUrl = currentTabInfo.url;
    const exactMatch = userData.passwords.find(p => p.website === currentUrl);
    
    if (exactMatch) {
        const decryptedPassword = await decryptPassword(exactMatch.password);
        savedPasswordInfo.innerHTML = `
            <div class="saved-password-indicator exact">
                <strong>✓ Password saved for this page!</strong><br>
                User ID: ${exactMatch.userID}<br>
                Click "Auto-Fill" to populate fields
            </div>
        `;
        savedPasswordInfo.classList.remove('hidden');
        autoFillBtn.disabled = false;
        
        // Update user ID fields
        customUserID.value = exactMatch.userID;
        manualUserID.value = exactMatch.userID;
        alertUserID.value = exactMatch.userID;
    } else {
        savedPasswordInfo.classList.add('hidden');
        autoFillBtn.disabled = true;
    }
}

async function checkForLoginActivity() {
    if (!currentTabInfo) return;
    
    try {
        const response = await chrome.tabs.sendMessage(currentTabInfo.id, {
            action: 'checkLoginActivity'
        });
        
        if (response && response.hasLoginActivity) {
            loginDetectionInfo.innerHTML = `
                <div class="login-activity-indicator">
                    <span class="activity-badge">🔍</span>
                    <strong>Login activity detected!</strong>
                    <p>Use the "Quick Save" tab to save these credentials.</p>
                    ${response.fields ? `
                        <div class="detected-credentials">
                            <strong>Detected:</strong> 
                            ${response.fields.username ? `Username: ${response.fields.username.value}` : ''}
                            ${response.fields.password ? `Password: ••••••••` : ''}
                        </div>
                    ` : ''}
                </div>
            `;
            loginDetectionInfo.classList.remove('hidden');
            
            // Auto-switch to Quick Save tab if credentials detected
            if (response.fields && (response.fields.username?.value || response.fields.password?.value)) {
                setTimeout(() => {
                    document.querySelector('[data-tab="alert"]').click();
                }, 1000);
            }
        } else {
            loginDetectionInfo.classList.add('hidden');
        }
    } catch (error) {
        loginDetectionInfo.classList.add('hidden');
    }
}

// Auto-save functionality
async function checkForAutoSave() {
    const result = await chrome.storage.local.get(['pendingAutoSave']);
    const pendingSave = result.pendingAutoSave;
    
    if (pendingSave) {
        // Show auto-save prompt
        showAutoSavePrompt(pendingSave);
        await chrome.storage.local.remove(['pendingAutoSave']);
    }
}

function showAutoSavePrompt(credentials) {
    // Create a prompt element
    const prompt = document.createElement('div');
    prompt.className = 'auto-save-prompt';
    prompt.innerHTML = `
        <h4>Save Password?</h4>
        <p>Would you like to save the password for ${new URL(credentials.url).hostname}?</p>
        <div class="button-grid">
            <button id="confirmAutoSave" class="btn btn-success">Save Password</button>
            <button id="cancelAutoSave" class="btn btn-secondary">Not Now</button>
        </div>
    `;
    
    document.body.appendChild(prompt);
    
    // Add event listeners
    document.getElementById('confirmAutoSave').addEventListener('click', async () => {
        await saveAutoPassword(credentials);
        prompt.remove();
    });
    
    document.getElementById('cancelAutoSave').addEventListener('click', () => {
        prompt.remove();
    });
    
    // Auto-remove after 10 seconds
    setTimeout(() => {
        if (prompt.parentNode) {
            prompt.remove();
        }
    }, 10000);
}

async function saveAutoPassword(credentials) {
    const encryptedPassword = await encryptPassword(credentials.password);
    
    const passwordEntry = {
        website: credentials.url,
        userID: credentials.username,
        password: encryptedPassword,
        timestamp: new Date().toISOString(),
        length: credentials.password.length,
        type: 'auto-save'
    };
    
    if (!userData.passwords) userData.passwords = [];
    userData.passwords = userData.passwords.filter(p => p.website !== credentials.url);
    userData.passwords.unshift(passwordEntry);
    
    await chrome.storage.local.set({ userData });
    
    // Update UI
    await updatePasswordStatus();
    await checkForSavedPassword();
    
    // Show success message
    const success = document.createElement('div');
    success.className = 'auto-save-prompt';
    success.innerHTML = `
        <h4>✅ Password Saved!</h4>
        <p>Password saved for ${new URL(credentials.url).hostname}</p>
    `;
    success.style.background = '#4CAF50';
    
    document.body.appendChild(success);
    setTimeout(() => success.remove(), 3000);
}

// Encryption functions
async function encryptPassword(password) {
    return btoa(unescape(encodeURIComponent(password)));
}

async function decryptPassword(encryptedPassword) {
    return decodeURIComponent(escape(atob(encryptedPassword)));
}

// Additional functions
async function saveGeneratedPassword() {
    const website = websiteInput.value.trim();
    const userID = customUserID.value.trim() || userData.username;
    const password = passwordDisplay.textContent;
    
    if (!website || !password || password === 'Click "Generate" to create a password') {
        alert('Please generate a password first');
        return;
    }
    
    try {
        new URL(website);
    } catch {
        alert('Please enter a valid URL');
        return;
    }
    
    const encryptedPassword = await encryptPassword(password);
    
    const passwordEntry = {
        website: website,
        userID: userID,
        password: encryptedPassword,
        timestamp: new Date().toISOString(),
        length: password.length,
        type: 'generated'
    };
    
    if (!userData.passwords) userData.passwords = [];
    userData.passwords = userData.passwords.filter(p => p.website !== website);
    userData.passwords.unshift(passwordEntry);
    
    await chrome.storage.local.set({ userData });
    alert('Password saved successfully!');
    
    await updatePasswordStatus();
    await checkForSavedPassword();
}

async function saveManualPassword() {
    const website = manualWebsite.value.trim();
    const userID = manualUserID.value.trim();
    const password = manualPassword.value.trim();
    
    if (!website || !userID || !password) {
        alert('Please fill in all fields');
        return;
    }
    
    try {
        new URL(website);
    } catch {
        alert('Please enter a valid URL');
        return;
    }
    
    const encryptedPassword = await encryptPassword(password);
    
    const passwordEntry = {
        website: website,
        userID: userID,
        password: encryptedPassword,
        timestamp: new Date().toISOString(),
        length: password.length,
        type: 'manual'
    };
    
    if (!userData.passwords) userData.passwords = [];
    userData.passwords = userData.passwords.filter(p => p.website !== website);
    userData.passwords.unshift(passwordEntry);
    
    await chrome.storage.local.set({ userData });
    alert('Password saved successfully!');
    
    manualPassword.value = '';
    await updatePasswordStatus();
    await checkForSavedPassword();
}

function generateForManual() {
    const password = generatePassword();
    manualPassword.value = password;
    checkPasswordStrength();
}

async function autoFillCurrentPage() {
    if (!currentTabInfo) return;
    
    const currentUrl = currentTabInfo.url;
    const savedPassword = userData.passwords.find(p => p.website === currentUrl);
    
    if (!savedPassword) {
        alert('No password saved for this page');
        return;
    }
    
    try {
        const decryptedPassword = await decryptPassword(savedPassword.password);
        
        const response = await chrome.tabs.sendMessage(currentTabInfo.id, {
            action: 'autoFill',
            credentials: {
                username: savedPassword.userID,
                password: decryptedPassword
            }
        });
        
        if (response && response.success) {
            alert('Credentials auto-filled successfully!');
        } else {
            alert('Could not auto-fill credentials. Make sure you\'re on a login page.');
        }
    } catch (error) {
        alert('Error auto-filling credentials: ' + error.message);
    }
}

function viewAllPasswords() {
    chrome.tabs.create({ url: chrome.runtime.getURL('passwords.html') });
}
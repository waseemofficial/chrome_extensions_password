// DOM Elements
const userSetup = document.getElementById('userSetup');
const mainInterface = document.getElementById('mainInterface');
const usernameInput = document.getElementById('username');
const saveUserBtn = document.getElementById('saveUser');
const websiteInput = document.getElementById('website');
const customUserID = document.getElementById('customUserID');
const passwordLength = document.getElementById('passwordLength');
const passwordType = document.getElementById('passwordType');
const passwordDisplay = document.getElementById('passwordDisplay');
const generateBtn = document.getElementById('generateBtn');
const copyBtn = document.getElementById('copyBtn');
const saveGeneratedBtn = document.getElementById('saveGeneratedBtn');
const autoFillBtn = document.getElementById('autoFillBtn');
const viewPasswords = document.getElementById('viewPasswords');
const currentUser = document.getElementById('currentUser');
const changeUser = document.getElementById('changeUser');
const changeUserModal = document.getElementById('changeUserModal');
const newUsername = document.getElementById('newUsername');
const confirmUserChange = document.getElementById('confirmUserChange');
const cancelUserChange = document.getElementById('cancelUserChange');
const currentPageInfo = document.getElementById('currentPageInfo');
const savedPasswordInfo = document.getElementById('savedPasswordInfo');

// Manual Entry Elements
const manualWebsite = document.getElementById('manualWebsite');
const manualUserID = document.getElementById('manualUserID');
const manualPassword = document.getElementById('manualPassword');
const saveManualBtn = document.getElementById('saveManualBtn');
const generateForManualBtn = document.getElementById('generateForManualBtn');
const passwordStrength = document.getElementById('passwordStrength');

// Tab Elements
const tabBtns = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');

// Character sets
const charSets = {
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  numbers: '0123456789',
  symbols: '!@#$%^&*()_+-=[]{}|;:,.<>?'
};

let currentPassword = '';
let userData = null;
let currentTabInfo = null;

// Encryption key (in a real extension, this would be derived from a master password)
const ENCRYPTION_KEY = 'password-manager-secure-key-2024';

// Initialize the popup
document.addEventListener('DOMContentLoaded', async () => {
  await loadUserData();
  setupEventListeners();
  setupTabNavigation();
  await loadCurrentTabInfo();
});

async function loadUserData() {
  const result = await chrome.storage.local.get(['userData']);
  userData = result.userData;
  
  if (!userData || !userData.username) {
    userSetup.classList.remove('hidden');
  } else {
    mainInterface.classList.remove('hidden');
    currentUser.textContent = `User: ${userData.username}`;
    await checkForSavedPassword();
  }
}

function setupEventListeners() {
  saveUserBtn.addEventListener('click', saveUser);
  generateBtn.addEventListener('click', generatePassword);
  copyBtn.addEventListener('click', copyPassword);
  saveGeneratedBtn.addEventListener('click', () => savePassword('generated'));
  saveManualBtn.addEventListener('click', () => savePassword('manual'));
  autoFillBtn.addEventListener('click', autoFillCurrentPage);
  viewPasswords.addEventListener('click', viewAllPasswords);
  changeUser.addEventListener('click', showChangeUserModal);
  confirmUserChange.addEventListener('click', confirmUserChangeHandler);
  cancelUserChange.addEventListener('click', hideChangeUserModal);
  generateForManualBtn.addEventListener('click', generatePasswordForManual);
  manualPassword.addEventListener('input', checkPasswordStrength);
  
  websiteInput.addEventListener('input', checkAutoFillAvailability);
  customUserID.addEventListener('input', checkAutoFillAvailability);
  manualWebsite.addEventListener('input', updateManualFromCurrent);
}

function setupTabNavigation() {
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const tabName = btn.getAttribute('data-tab');
      
      // Update active tab button
      tabBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      
      // Show corresponding tab content
      tabContents.forEach(content => content.classList.remove('active'));
      document.getElementById(`${tabName}Tab`).classList.add('active');
      
      // Update manual tab with current page info
      if (tabName === 'manual' && currentTabInfo) {
        updateManualFromCurrent();
      }
    });
  });
}

function updateManualFromCurrent() {
  if (!manualWebsite.value && currentTabInfo) {
    manualWebsite.value = currentTabInfo.url;
  }
  if (!manualUserID.value && userData) {
    manualUserID.value = userData.username;
  }
}

async function loadCurrentTabInfo() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && tab.url) {
    currentTabInfo = tab;
    try {
      const url = new URL(tab.url);
      const fullUrl = url.href;
      const hostname = url.hostname;
      const pathname = url.pathname;
      
      currentPageInfo.innerHTML = `
        <strong>URL:</strong> ${fullUrl}<br>
        <strong>Domain:</strong> ${hostname}<br>
        <strong>Path:</strong> ${pathname}
      `;
      
      websiteInput.value = fullUrl;
      await checkForSavedPassword();
      generatePassword();
    } catch (e) {
      currentPageInfo.textContent = 'Invalid URL';
    }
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
    customUserID.value = exactMatch.userID;
    manualUserID.value = exactMatch.userID;
  } else {
    savedPasswordInfo.classList.add('hidden');
    autoFillBtn.disabled = true;
  }
}

function checkAutoFillAvailability() {
  const website = websiteInput.value.trim();
  if (!website) {
    autoFillBtn.disabled = true;
    return;
  }
  
  const hasSavedPassword = userData?.passwords?.some(p => p.website === website);
  autoFillBtn.disabled = !hasSavedPassword;
}

function checkPasswordStrength() {
  const password = manualPassword.value;
  if (!password) {
    passwordStrength.textContent = '';
    return;
  }
  
  let strength = 0;
  let feedback = [];
  
  // Length check
  if (password.length >= 8) strength += 1;
  else feedback.push('at least 8 characters');
  
  // Complexity checks
  if (/[a-z]/.test(password)) strength += 1;
  else feedback.push('lowercase letters');
  
  if (/[A-Z]/.test(password)) strength += 1;
  else feedback.push('uppercase letters');
  
  if (/[0-9]/.test(password)) strength += 1;
  else feedback.push('numbers');
  
  if (/[^a-zA-Z0-9]/.test(password)) strength += 1;
  else feedback.push('special characters');
  
  // Update strength indicator
  const strengthText = ['Very Weak', 'Weak', 'Fair', 'Strong', 'Very Strong'][strength] || 'Very Weak';
  const strengthColor = ['#ff4444', '#ff8800', '#ffbb33', '#00C851', '#007E33'][strength] || '#ff4444';
  
  passwordStrength.innerHTML = `
    <span style="color: ${strengthColor}">Strength: ${strengthText}</span>
    ${feedback.length > 0 ? `<br><small>Add: ${feedback.slice(0, 2).join(', ')}</small>` : ''}
  `;
}

async function saveUser() {
  const username = usernameInput.value.trim();
  if (!username) {
    alert('Please enter a username');
    return;
  }
  
  userData = {
    username: username,
    createdAt: new Date().toISOString(),
    passwords: []
  };
  
  await chrome.storage.local.set({ userData });
  userSetup.classList.add('hidden');
  mainInterface.classList.remove('hidden');
  currentUser.textContent = `User: ${username}`;
  await checkForSavedPassword();
}

function generatePassword() {
  const length = parseInt(passwordLength.value);
  const type = passwordType.value;
  
  let charset = '';
  const includeUppercase = document.getElementById('includeUppercase').checked;
  const includeLowercase = document.getElementById('includeLowercase').checked;
  const includeNumbers = document.getElementById('includeNumbers').checked;
  const includeSymbols = document.getElementById('includeSymbols').checked;
  
  if (type === 'mixed' || type === 'alphanumeric' || type === 'letters') {
    if (includeUppercase) charset += charSets.uppercase;
    if (includeLowercase) charset += charSets.lowercase;
  }
  
  if (type === 'mixed' || type === 'alphanumeric' || type === 'numbers') {
    if (includeNumbers) charset += charSets.numbers;
  }
  
  if (type === 'mixed') {
    if (includeSymbols) charset += charSets.symbols;
  }
  
  if (!charset) {
    charset = charSets.lowercase + charSets.uppercase + charSets.numbers;
  }
  
  let password = '';
  for (let i = 0; i < length; i++) {
    const randomIndex = Math.floor(Math.random() * charset.length);
    password += charset[randomIndex];
  }
  
  currentPassword = password;
  passwordDisplay.textContent = password;
  passwordDisplay.style.color = '#333';
  checkPasswordStrengthForGenerated(password);
}

function generatePasswordForManual() {
  generatePassword();
  manualPassword.value = currentPassword;
  checkPasswordStrength();
}

function checkPasswordStrengthForGenerated(password) {
  let strength = 0;
  if (password.length >= 8) strength += 1;
  if (/[a-z]/.test(password)) strength += 1;
  if (/[A-Z]/.test(password)) strength += 1;
  if (/[0-9]/.test(password)) strength += 1;
  if (/[^a-zA-Z0-9]/.test(password)) strength += 1;
  
  const strengthText = ['Very Weak', 'Weak', 'Fair', 'Strong', 'Very Strong'][strength] || 'Very Weak';
  const strengthColor = ['#ff4444', '#ff8800', '#ffbb33', '#00C851', '#007E33'][strength] || '#ff4444';
  
  passwordDisplay.innerHTML = `
    ${password}<br>
    <small style="color: ${strengthColor}">Strength: ${strengthText}</small>
  `;
}

async function copyPassword() {
  if (!currentPassword) {
    alert('Please generate a password first');
    return;
  }
  
  try {
    await navigator.clipboard.writeText(currentPassword);
    passwordDisplay.textContent = '✓ Copied to clipboard!';
    passwordDisplay.style.color = '#4CAF50';
    setTimeout(() => {
      passwordDisplay.textContent = currentPassword;
      passwordDisplay.style.color = '#333';
    }, 1500);
  } catch (err) {
    alert('Failed to copy password: ' + err);
  }
}

async function savePassword(type) {
  let website, userID, password;
  
  if (type === 'generated') {
    if (!currentPassword) {
      alert('Please generate a password first');
      return;
    }
    website = websiteInput.value.trim();
    userID = customUserID.value.trim() || userData.username;
    password = currentPassword;
  } else { // manual
    website = manualWebsite.value.trim();
    userID = manualUserID.value.trim();
    password = manualPassword.value.trim();
    
    if (!website || !userID || !password) {
      alert('Please fill in all fields');
      return;
    }
  }
  
  if (!website) {
    alert('Please enter a website URL');
    return;
  }
  
  try {
    new URL(website); // Validate URL format
  } catch {
    alert('Please enter a valid URL (include http:// or https://)');
    return;
  }
  
  if (!userID) {
    alert('Please enter a User ID');
    return;
  }
  
  // Encrypt the password before saving
  const encryptedPassword = await encryptPassword(password);
  
  const passwordEntry = {
    website: website,
    userID: userID,
    password: encryptedPassword, // Store encrypted
    timestamp: new Date().toISOString(),
    length: password.length,
    type: type === 'generated' ? passwordType.value : 'manual'
  };
  
  // Remove existing entry for this exact website if it exists
  userData.passwords = userData.passwords.filter(p => p.website !== website);
  
  // Add new entry
  userData.passwords.unshift(passwordEntry);
  
  await chrome.storage.local.set({ userData });
  
  if (type === 'generated') {
    passwordDisplay.textContent = '✓ Password saved!';
    passwordDisplay.style.color = '#4CAF50';
  } else {
    manualPassword.value = '';
    manualPassword.dispatchEvent(new Event('input'));
    alert('✓ Password saved successfully!');
  }
  
  checkAutoFillAvailability();
  await checkForSavedPassword();
}

// Simple encryption (in production, use more secure methods)
async function encryptPassword(password) {
  // Simple XOR encryption for demonstration
  // In production, use Web Crypto API with proper key derivation
  let encrypted = '';
  for (let i = 0; i < password.length; i++) {
    const keyChar = ENCRYPTION_KEY.charCodeAt(i % ENCRYPTION_KEY.length);
    const passChar = password.charCodeAt(i);
    encrypted += String.fromCharCode(passChar ^ keyChar);
  }
  return btoa(encrypted); // Base64 encode
}

async function decryptPassword(encryptedPassword) {
  try {
    const decoded = atob(encryptedPassword);
    let decrypted = '';
    for (let i = 0; i < decoded.length; i++) {
      const keyChar = ENCRYPTION_KEY.charCodeAt(i % ENCRYPTION_KEY.length);
      const encChar = decoded.charCodeAt(i);
      decrypted += String.fromCharCode(encChar ^ keyChar);
    }
    return decrypted;
  } catch (error) {
    console.error('Decryption error:', error);
    return '[Decryption Error]';
  }
}

async function autoFillCurrentPage() {
  if (!currentTabInfo) {
    alert('No active tab found');
    return;
  }
  
  const website = websiteInput.value.trim();
  const savedPassword = userData.passwords.find(p => p.website === website);
  
  if (!savedPassword) {
    alert('No saved password found for this exact URL');
    return;
  }
  
  try {
    const decryptedPassword = await decryptPassword(savedPassword.password);
    await chrome.tabs.sendMessage(currentTabInfo.id, {
      action: 'autoFillExact',
      password: decryptedPassword,
      username: savedPassword.userID
    });
    
    passwordDisplay.textContent = '✓ Auto-fill sent!';
    passwordDisplay.style.color = '#4CAF50';
    
    // Close popup after successful auto-fill
    setTimeout(() => window.close(), 1000);
  } catch (error) {
    alert('Auto-fill failed. The page might not be ready or might be restricted.');
  }
}

function viewAllPasswords() {
  chrome.tabs.create({ url: chrome.runtime.getURL('passwords.html') });
}

function showChangeUserModal() {
  newUsername.value = userData.username;
  changeUserModal.classList.remove('hidden');
}

function hideChangeUserModal() {
  changeUserModal.classList.add('hidden');
}

async function confirmUserChangeHandler() {
  const newUser = newUsername.value.trim();
  if (!newUser) {
    alert('Please enter a username');
    return;
  }
  
  userData.username = newUser;
  await chrome.storage.local.set({ userData });
  currentUser.textContent = `User: ${newUser}`;
  hideChangeUserModal();
}
// DOM Elements
const passwordsList = document.getElementById('passwordsList');
const emptyState = document.getElementById('emptyState');
const searchPasswords = document.getElementById('searchPasswords');
const clearSearch = document.getElementById('clearSearch');
const backToMain = document.getElementById('backToMain');
const exportPasswords = document.getElementById('exportPasswords');
const importPasswords = document.getElementById('importPasswords');
const deleteAllPasswords = document.getElementById('deleteAllPasswords');
const editPasswordModal = document.getElementById('editPasswordModal');
const editWebsite = document.getElementById('editWebsite');
const editUserID = document.getElementById('editUserID');
const editPassword = document.getElementById('editPassword');
const generateNewPassword = document.getElementById('generateNewPassword');
const savePasswordEdit = document.getElementById('savePasswordEdit');
const cancelPasswordEdit = document.getElementById('cancelPasswordEdit');
const deletePassword = document.getElementById('deletePassword');

let userData = null;
let currentEditIndex = -1;
let originalWebsite = '';

// Encryption key (must match the one in popup.js)
const ENCRYPTION_KEY = 'password-manager-secure-key-2024';

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  await loadUserData();
  setupEventListeners();
  renderPasswordsList();
});

async function loadUserData() {
  const result = await chrome.storage.local.get(['userData']);
  userData = result.userData;
}

function setupEventListeners() {
  backToMain.addEventListener('click', () => window.close());
  searchPasswords.addEventListener('input', renderPasswordsList);
  clearSearch.addEventListener('click', () => {
    searchPasswords.value = '';
    renderPasswordsList();
  });
  exportPasswords.addEventListener('click', exportPasswordsHandler);
  importPasswords.addEventListener('click', importPasswordsHandler);
  deleteAllPasswords.addEventListener('click', deleteAllPasswordsHandler);
  generateNewPassword.addEventListener('click', generateNewPasswordHandler);
  savePasswordEdit.addEventListener('click', savePasswordEditHandler);
  cancelPasswordEdit.addEventListener('click', cancelPasswordEditHandler);
  deletePassword.addEventListener('click', deletePasswordHandler);
}

async function renderPasswordsList() {
  if (!userData || !userData.passwords || userData.passwords.length === 0) {
    emptyState.classList.remove('hidden');
    passwordsList.innerHTML = '';
    return;
  }

  const searchTerm = searchPasswords.value.toLowerCase();
  const filteredPasswords = userData.passwords.filter(p => 
    p.website.toLowerCase().includes(searchTerm) ||
    p.userID.toLowerCase().includes(searchTerm)
  );

  if (filteredPasswords.length === 0) {
    emptyState.classList.remove('hidden');
    passwordsList.innerHTML = '';
    return;
  }

  emptyState.classList.add('hidden');
  
  passwordsList.innerHTML = await Promise.all(filteredPasswords.map(async (password, index) => {
    const decryptedPassword = await decryptPassword(password.password);
    
    return `
      <div class="password-item" data-index="${index}">
        <div class="password-website">${password.website}</div>
        <div class="password-details">
          <span class="password-user">User: ${password.userID}</span>
          <span class="password-value">Password: ${'•'.repeat(password.length)}</span>
        </div>
        <div class="password-meta">
          <span class="password-date">${new Date(password.timestamp).toLocaleDateString()}</span>
          <span class="password-type">${password.type}</span>
        </div>
        <div class="password-actions">
          <button class="btn-small btn-copy" data-password="${decryptedPassword}">Copy</button>
          <button class="btn-small btn-success" data-website="${password.website}">Auto-Fill</button>
          <button class="btn-small btn-info" data-index="${index}">Edit</button>
          <button class="btn-small btn-warning show-password" data-password="${decryptedPassword}">Show</button>
        </div>
      </div>
    `;
  })).then(html => html.join(''));

  // Add event listeners to dynamically created buttons
  document.querySelectorAll('.btn-copy').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const password = btn.getAttribute('data-password');
      navigator.clipboard.writeText(password).then(() => {
        btn.textContent = '✓ Copied';
        setTimeout(() => btn.textContent = 'Copy', 2000);
      });
    });
  });

  document.querySelectorAll('.btn-success').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const website = btn.getAttribute('data-website');
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) {
          chrome.tabs.update(tabs[0].id, { url: website });
        }
      });
    });
  });

  document.querySelectorAll('.btn-info').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const index = parseInt(btn.getAttribute('data-index'));
      editPasswordEntry(index);
    });
  });

  document.querySelectorAll('.show-password').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const password = btn.getAttribute('data-password');
      const isShowing = btn.textContent === 'Hide';
      
      if (isShowing) {
        btn.textContent = 'Show';
        btn.closest('.password-item').querySelector('.password-value').textContent = 
          `Password: ${'•'.repeat(password.length)}`;
      } else {
        btn.textContent = 'Hide';
        btn.closest('.password-item').querySelector('.password-value').textContent = 
          `Password: ${password}`;
      }
    });
  });
}

async function editPasswordEntry(index) {
  const passwordEntry = userData.passwords[index];
  currentEditIndex = index;
  originalWebsite = passwordEntry.website;
  
  const decryptedPassword = await decryptPassword(passwordEntry.password);
  
  editWebsite.value = passwordEntry.website;
  editUserID.value = passwordEntry.userID;
  editPassword.value = decryptedPassword;
  
  editPasswordModal.classList.remove('hidden');
}

function generateNewPasswordHandler() {
  const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
  let newPassword = '';
  for (let i = 0; i < 16; i++) {
    newPassword += charset[Math.floor(Math.random() * charset.length)];
  }
  editPassword.value = newPassword;
}

async function savePasswordEditHandler() {
  if (currentEditIndex === -1) return;
  
  const website = editWebsite.value.trim();
  const userID = editUserID.value.trim();
  const password = editPassword.value.trim();
  
  if (!website || !userID || !password) {
    alert('Please fill in all fields');
    return;
  }
  
  // Encrypt the password before saving
  const encryptedPassword = await encryptPassword(password);
  
  // If website changed, remove old entry and add new one
  if (website !== originalWebsite) {
    userData.passwords = userData.passwords.filter(p => p.website !== originalWebsite);
    userData.passwords.unshift({
      website: website,
      userID: userID,
      password: encryptedPassword,
      timestamp: new Date().toISOString(),
      length: password.length,
      type: 'manual'
    });
  } else {
    // Update existing entry
    userData.passwords[currentEditIndex] = {
      ...userData.passwords[currentEditIndex],
      userID,
      password: encryptedPassword,
      timestamp: new Date().toISOString(),
      length: password.length
    };
  }
  
  await chrome.storage.local.set({ userData });
  editPasswordModal.classList.add('hidden');
  currentEditIndex = -1;
  originalWebsite = '';
  await renderPasswordsList();
}

function cancelPasswordEditHandler() {
  editPasswordModal.classList.add('hidden');
  currentEditIndex = -1;
  originalWebsite = '';
}

async function deletePasswordHandler() {
  if (currentEditIndex === -1) return;
  
  if (confirm('Are you sure you want to delete this password?')) {
    userData.passwords.splice(currentEditIndex, 1);
    await chrome.storage.local.set({ userData });
    editPasswordModal.classList.add('hidden');
    currentEditIndex = -1;
    originalWebsite = '';
    await renderPasswordsList();
  }
}

// Encryption functions (must match popup.js)
async function encryptPassword(password) {
  let encrypted = '';
  for (let i = 0; i < password.length; i++) {
    const keyChar = ENCRYPTION_KEY.charCodeAt(i % ENCRYPTION_KEY.length);
    const passChar = password.charCodeAt(i);
    encrypted += String.fromCharCode(passChar ^ keyChar);
  }
  return btoa(encrypted);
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

function exportPasswordsHandler() {
  if (!userData || !userData.passwords || userData.passwords.length === 0) {
    alert('No passwords to export');
    return;
  }
  
  const exportData = {
    version: '1.0',
    exportDate: new Date().toISOString(),
    passwords: userData.passwords
  };
  
  const dataStr = JSON.stringify(exportData, null, 2);
  const dataBlob = new Blob([dataStr], { type: 'application/json' });
  
  const url = URL.createObjectURL(dataBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'passwords-backup.json';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function importPasswordsHandler() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  
  input.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    try {
      const text = await file.text();
      const importData = JSON.parse(text);
      
      if (!importData.passwords || !Array.isArray(importData.passwords)) {
        throw new Error('Invalid file format');
      }
      
      // Validate each password entry
      for (const entry of importData.passwords) {
        if (!entry.website || !entry.userID || !entry.password) {
          throw new Error('Invalid password entry format');
        }
      }
      
      // Merge with existing passwords
      userData.passwords = [...importData.passwords, ...userData.passwords];
      
      // Remove duplicates based on website
      const seen = new Set();
      userData.passwords = userData.passwords.filter(p => {
        if (seen.has(p.website)) return false;
        seen.add(p.website);
        return true;
      });
      
      await chrome.storage.local.set({ userData });
      await renderPasswordsList();
      alert('Passwords imported successfully!');
    } catch (error) {
      alert('Error importing passwords: ' + error.message);
    }
  };
  
  input.click();
}

async function deleteAllPasswordsHandler() {
  if (confirm('Are you sure you want to delete ALL passwords? This action cannot be undone.')) {
    userData.passwords = [];
    await chrome.storage.local.set({ userData });
    await renderPasswordsList();
  }
}
// Add these DOM elements to the existing ones
const alertTab = document.getElementById('alertTab');
const alertWebsite = document.getElementById('alertWebsite');
const alertUserID = document.getElementById('alertUserID');
const alertPassword = document.getElementById('alertPassword');
const quickSaveBtn = document.getElementById('quickSaveBtn');
const scanPageBtn = document.getElementById('scanPageBtn');
const detectedFields = document.getElementById('detectedFields');
const detectedFieldsList = document.getElementById('detectedFieldsList');
const quickSaveModal = document.getElementById('quickSaveModal');
const closeQuickSave = document.getElementById('closeQuickSave');
const passwordStatus = document.getElementById('passwordStatus');
const passwordGeneratorSection = document.getElementById('passwordGeneratorSection');
const passwordTypeSection = document.getElementById('passwordTypeSection');
const settingsGrid = document.getElementById('settingsGrid');
const loginDetectionInfo = document.getElementById('loginDetectionInfo');

// Add to existing setupEventListeners function
function setupEventListeners() {
  // ... existing event listeners ...
  
  quickSaveBtn.addEventListener('click', quickSavePassword);
  scanPageBtn.addEventListener('click', scanPageForFields);
  closeQuickSave.addEventListener('click', () => quickSaveModal.classList.add('hidden'));
  
  // Add tab button for alert tab
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tabName = btn.getAttribute('data-tab');
      
      tabBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      
      tabContents.forEach(content => content.classList.remove('active'));
      document.getElementById(`${tabName}Tab`).classList.add('active');
      
      if (tabName === 'manual' && currentTabInfo) {
        updateManualFromCurrent();
      } else if (tabName === 'alert' && currentTabInfo) {
        updateAlertFromCurrent();
      }
    });
  });
}

// Add this function to update alert tab
function updateAlertFromCurrent() {
  if (currentTabInfo) {
    alertWebsite.value = currentTabInfo.url;
  }
  if (userData) {
    alertUserID.value = userData.username;
  }
  scanPageForFields(); // Auto-scan when opening alert tab
}

// Add this function to check password status
async function updatePasswordStatus() {
  if (!userData || !userData.passwords || !currentTabInfo) return;
  
  const currentUrl = currentTabInfo.url;
  const exactMatch = userData.passwords.find(p => p.website === currentUrl);
  
  if (exactMatch) {
    passwordStatus.innerHTML = `
      <div class="password-exists-indicator">
        <span class="exists-badge">✅</span>
        <strong>Password already saved for this page</strong>
        <p>User ID: ${exactMatch.userID}</p>
      </div>
    `;
    
    // Hide generator sections if password exists
    passwordGeneratorSection.style.display = 'none';
    passwordTypeSection.style.display = 'none';
    settingsGrid.style.display = 'none';
    document.getElementById('generateBtn').style.display = 'none';
    
  } else {
    passwordStatus.innerHTML = `
      <div class="password-missing-indicator">
        <span class="missing-badge">⚠️</span>
        <strong>No password saved for this page</strong>
        <p>Generate a new password or enter one manually</p>
      </div>
    `;
    
    // Show generator sections
    passwordGeneratorSection.style.display = 'block';
    passwordTypeSection.style.display = 'block';
    settingsGrid.style.display = 'grid';
    document.getElementById('generateBtn').style.display = 'block';
  }
}

// Add this function to scan page for login fields
async function scanPageForFields() {
  if (!currentTabInfo) return;
  
  try {
    const response = await chrome.tabs.sendMessage(currentTabInfo.id, {
      action: 'scanLoginFields'
    });
    
    if (response && response.fields) {
      displayDetectedFields(response.fields);
    } else {
      detectedFieldsList.innerHTML = '<p class="no-fields">No login fields detected on this page.</p>';
    }
  } catch (error) {
    detectedFieldsList.innerHTML = '<p class="scan-error">Could not scan page. Make sure you\'re on a login page.</p>';
  }
}

function displayDetectedFields(fields) {
  if (!fields.username && !fields.password) {
    detectedFieldsList.innerHTML = '<p class="no-fields">No username or password fields found.</p>';
    return;
  }
  
  let html = '<div class="detected-fields-grid">';
  
  if (fields.username) {
    html += `
      <div class="field-item">
        <span class="field-type">👤 Username Field:</span>
        <span class="field-value">${fields.username.value || 'Empty'}</span>
        <button class="btn-small btn-copy" data-value="${fields.username.value}">Use</button>
      </div>
    `;
  }
  
  if (fields.password) {
    html += `
      <div class="field-item">
        <span class="field-type">🔒 Password Field:</span>
        <span class="field-value">${fields.password.value ? '••••••••' : 'Empty'}</span>
        <button class="btn-small btn-copy" data-value="${fields.password.value}">Use</button>
      </div>
    `;
  }
  
  html += '</div>';
  detectedFieldsList.innerHTML = html;
  
  // Add event listeners to use buttons
  detectedFieldsList.querySelectorAll('.btn-copy').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const value = btn.getAttribute('data-value');
      const fieldType = btn.closest('.field-item').querySelector('.field-type').textContent;
      
      if (fieldType.includes('Username')) {
        alertUserID.value = value;
      } else if (fieldType.includes('Password')) {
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

// Add this function for quick save
async function quickSavePassword() {
  const website = alertWebsite.value.trim();
  const userID = alertUserID.value.trim();
  const password = alertPassword.value.trim();
  
  if (!website || !userID || !password) {
    alert('Please fill in all fields for quick save');
    return;
  }
  
  try {
    new URL(website); // Validate URL format
  } catch {
    alert('Please enter a valid URL');
    return;
  }
  
  // Encrypt the password before saving
  const encryptedPassword = await encryptPassword(password);
  
  const passwordEntry = {
    website: website,
    userID: userID,
    password: encryptedPassword,
    timestamp: new Date().toISOString(),
    length: password.length,
    type: 'quick-save'
  };
  
  // Remove existing entry for this exact website if it exists
  userData.passwords = userData.passwords.filter(p => p.website !== website);
  
  // Add new entry
  userData.passwords.unshift(passwordEntry);
  
  await chrome.storage.local.set({ userData });
  
  // Show success modal
  quickSaveModal.classList.remove('hidden');
  
  // Clear fields after save
  alertPassword.value = '';
  
  // Update status everywhere
  await updatePasswordStatus();
  await checkForSavedPassword();
}

// Enhanced loadCurrentTabInfo function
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
      manualWebsite.value = fullUrl;
      alertWebsite.value = fullUrl;
      
      await checkForSavedPassword();
      await updatePasswordStatus();
      await checkForLoginActivity();
      generatePassword();
    } catch (e) {
      currentPageInfo.textContent = 'Invalid URL';
    }
  }
}

// Add this function to check for login activity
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
    // Page might not be ready or content script not loaded
    loginDetectionInfo.classList.add('hidden');
  }
}

// Update the existing checkForSavedPassword function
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
    alertUserID.value = exactMatch.userID;
  } else {
    savedPasswordInfo.classList.add('hidden');
    autoFillBtn.disabled = true;
  }
}

// Call updatePasswordStatus when user data loads
async function loadUserData() {
  const result = await chrome.storage.local.get(['userData']);
  userData = result.userData;
  
  if (!userData || !userData.username) {
    userSetup.classList.remove('hidden');
  } else {
    mainInterface.classList.remove('hidden');
    currentUser.textContent = `User: ${userData.username}`;
    await checkForSavedPassword();
    await updatePasswordStatus();
    await checkForLoginActivity();
  }
}
const FIXED_BACKEND_URL = 'https://script.google.com/macros/s/AKfycbzWtGeEAT5RiNchu9UBNIs_a6hZcnavFbxAipm5r-PBKEy3R3z4d8RZ5CzkvSypX4-_Pw/exec';

const backendUrlInput = document.getElementById('backendUrl');
const saveBackendBtn = document.getElementById('saveBackendBtn');
const refreshBtn = document.getElementById('refreshBtn');
const sendBulkBtn = document.getElementById('sendBulkBtn');

const applicationForm = document.getElementById('applicationForm');
const cvForm = document.getElementById('cvForm');

const cvSelect = document.getElementById('cvSelect');
const cvList = document.getElementById('cvList');
const applicationsTable = document.getElementById('applicationsTable');
const messageBox = document.getElementById('messageBox');
const searchInput = document.getElementById('searchInput');

const draftModal = document.getElementById('draftModal');
const closeModalBtn = document.getElementById('closeModalBtn');
const modalTitle = document.getElementById('modalTitle');
const modalRecipient = document.getElementById('modalRecipient');
const modalCv = document.getElementById('modalCv');
const draftSubject = document.getElementById('draftSubject');
const draftBody = document.getElementById('draftBody');
const saveDraftBtn = document.getElementById('saveDraftBtn');
const approveDraftBtn = document.getElementById('approveDraftBtn');
const sendFromModalBtn = document.getElementById('sendFromModalBtn');

let applications = [];
let cvs = [];
let currentDraftApplicationId = null;

document.addEventListener('DOMContentLoaded', () => {
  hideBackendSettings();
  showMessage('Frontend loaded. Loading data from backend...', false);
  loadAllData();
});

function hideBackendSettings() {
  if (backendUrlInput) {
    backendUrlInput.value = FIXED_BACKEND_URL;
  }

  if (saveBackendBtn) {
    saveBackendBtn.style.display = 'none';
  }

  const settingsCard = document.querySelector('.settings-card');

  if (settingsCard) {
    settingsCard.style.display = 'none';
  }
}

if (saveBackendBtn) {
  saveBackendBtn.addEventListener('click', () => {
    showMessage('Backend URL is already fixed inside script.js.', false);
  });
}

refreshBtn.addEventListener('click', () => {
  showMessage('Refresh button clicked. Loading data...', false);
  loadAllData();
});

searchInput.addEventListener('input', () => {
  renderApplications();
});

closeModalBtn.addEventListener('click', () => {
  closeDraftModal();
});

draftModal.addEventListener('click', (event) => {
  if (event.target === draftModal) {
    closeDraftModal();
  }
});

saveDraftBtn.addEventListener('click', async () => {
  if (!currentDraftApplicationId) return;

  setButtonLoading(saveDraftBtn, true, 'Saving');

  const result = await postToBackend({
    action: 'saveDraft',
    id: currentDraftApplicationId,
    payload: {
      subject: draftSubject.value.trim(),
      body: draftBody.value.trim()
    }
  });

  setButtonLoading(saveDraftBtn, false, 'Save Draft');

  if (result.success) {
    showMessage('Draft saved.', false);
    await loadAllData();
    reopenCurrentModal();
  } else {
    showMessage(result.message || 'Failed to save draft.', true);
  }
});

approveDraftBtn.addEventListener('click', async () => {
  if (!currentDraftApplicationId) return;

  setButtonLoading(approveDraftBtn, true, 'Approving');

  const saveResult = await postToBackend({
    action: 'saveDraft',
    id: currentDraftApplicationId,
    payload: {
      subject: draftSubject.value.trim(),
      body: draftBody.value.trim()
    }
  });

  if (!saveResult.success) {
    setButtonLoading(approveDraftBtn, false, 'Approve Draft');
    showMessage(saveResult.message || 'Failed to save draft before approval.', true);
    return;
  }

  const approveResult = await postToBackend({
    action: 'approveApplication',
    id: currentDraftApplicationId
  });

  setButtonLoading(approveDraftBtn, false, 'Approve Draft');

  if (approveResult.success) {
    showMessage('Draft approved. You can now send it.', false);
    await loadAllData();
    reopenCurrentModal();
  } else {
    showMessage(approveResult.message || 'Failed to approve draft.', true);
  }
});

sendFromModalBtn.addEventListener('click', async () => {
  if (!currentDraftApplicationId) return;

  const confirmSend = confirm('This will send the approved email with the selected CV attached. Continue?');
  if (!confirmSend) return;

  setButtonLoading(sendFromModalBtn, true, 'Sending');

  const result = await postToBackend({
    action: 'sendApplication',
    id: currentDraftApplicationId
  });

  setButtonLoading(sendFromModalBtn, false, 'Send Approved Email');

  if (result.success) {
    showMessage(result.message, false);
    closeDraftModal();
    await loadAllData();
  } else {
    showMessage(result.message || 'Sending failed.', true);
    await loadAllData();
    reopenCurrentModal();
  }
});

applicationForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const submitBtn = applicationForm.querySelector('button[type="submit"]');
  const selectedCV = getSelectedCV();

  if (!selectedCV) {
    showMessage('Please select a CV option.', true);
    return;
  }

  setButtonLoading(submitBtn, true, 'Adding');

  const payload = {
    companyName: document.getElementById('companyName').value.trim(),
    jobTitle: document.getElementById('jobTitle').value.trim(),
    picName: document.getElementById('picName').value.trim(),
    picEmail: document.getElementById('picEmail').value.trim(),
    cvName: selectedCV['CV Name'],
    cvUrl: selectedCV['CV URL'],
    relevantNotes: document.getElementById('relevantNotes').value.trim()
  };

  const result = await postToBackend({
    action: 'addApplication',
    payload
  });

  setButtonLoading(submitBtn, false, 'Add Application');

  if (result.success) {
    showMessage(`Application added: ${result.id}`, false);
    applicationForm.reset();
    await loadAllData();
  } else {
    showMessage(result.message || 'Failed to add application.', true);
  }
});

cvForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const submitBtn = cvForm.querySelector('button[type="submit"]');

  setButtonLoading(submitBtn, true, 'Adding CV');

  const payload = {
    cvName: document.getElementById('newCvName').value.trim(),
    cvUrl: document.getElementById('newCvUrl').value.trim(),
    notes: document.getElementById('newCvNotes').value.trim(),
    isDefault: document.getElementById('newCvDefault').checked
  };

  const result = await postToBackend({
    action: 'addCV',
    payload
  });

  setButtonLoading(submitBtn, false, 'Add CV');

  if (result.success) {
    showMessage(`CV added successfully. File ID: ${result.cvFileId}`, false);
    cvForm.reset();
    await loadAllData();
  } else {
    showMessage(result.message || 'Failed to add CV.', true);
  }
});

sendBulkBtn.addEventListener('click', async () => {
  const confirmSend = confirm(
    'This will send all applications with Status = Approved. Continue?'
  );

  if (!confirmSend) return;

  setButtonLoading(sendBulkBtn, true, 'Sending All');

  const result = await postToBackend({
    action: 'sendBulkApproved'
  });

  setButtonLoading(sendBulkBtn, false, 'Send All Approved');

  if (result.success) {
    showMessage('Bulk send completed. Check statuses in the frontend.', false);
    await loadAllData();
  } else {
    showMessage(result.message || 'Bulk send failed.', true);
  }
});

async function loadAllData() {
  try {
    setButtonLoading(refreshBtn, true, 'Refreshing');

    const cvData = await getFromBackend('getCVs');
    const appData = await getFromBackend('getApplications');

    cvs = Array.isArray(cvData) ? cvData : [];
    applications = Array.isArray(appData) ? appData : [];

    renderCVs();
    renderApplications();

    showMessage(`Data refreshed. CVs found: ${cvs.length}. Applications found: ${applications.length}.`, false);
  } catch (error) {
    console.error(error);
    showMessage(`Load failed: ${error.message}`, true);
  } finally {
    setButtonLoading(refreshBtn, false, 'Refresh Data');
  }
}

async function getFromBackend(action) {
  const baseUrl = getBackendUrl();
  const separator = baseUrl.includes('?') ? '&' : '?';
  const url = `${baseUrl}${separator}action=${encodeURIComponent(action)}`;

  const response = await fetch(url, {
    method: 'GET'
  });

  if (!response.ok) {
    throw new Error(`Backend GET failed. Status: ${response.status}`);
  }

  return response.json();
}

async function postToBackend(body) {
  const baseUrl = getBackendUrl();

  const response = await fetch(baseUrl, {
    method: 'POST',
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    throw new Error(`Backend POST failed. Status: ${response.status}`);
  }

  return response.json();
}

function getBackendUrl() {
  if (!FIXED_BACKEND_URL || FIXED_BACKEND_URL.includes('PASTE_YOUR_APPS_SCRIPT_WEB_APP_URL_HERE')) {
    throw new Error('Fixed backend URL is missing. Paste your Apps Script Web App URL inside script.js.');
  }

  return FIXED_BACKEND_URL;
}

function renderCVs() {
  cvSelect.innerHTML = '';

  if (!cvs.length) {
    cvSelect.innerHTML = '<option value="">No CVs found</option>';
    cvList.innerHTML = 'No CVs found.';
    return;
  }

  cvSelect.innerHTML = '<option value="">Select CV</option>';

  cvs.forEach((cv, index) => {
    const option = document.createElement('option');
    option.value = String(index);

    if (cv['Is Default'] === 'Yes') {
      option.textContent = `${cv['CV Name']} — Default`;
    } else {
      option.textContent = cv['CV Name'];
    }

    cvSelect.appendChild(option);
  });

  const defaultIndex = cvs.findIndex(cv => cv['Is Default'] === 'Yes');

  if (defaultIndex >= 0) {
    cvSelect.value = String(defaultIndex);
  }

  cvList.innerHTML = cvs.map(cv => `
    <div class="cv-item">
      <strong>${escapeHtml(cv['CV Name'])}</strong>
      <span>${escapeHtml(cv['Notes'] || 'No notes')}</span>
    </div>
  `).join('');
}

function renderApplications() {
  const keyword = searchInput.value.trim().toLowerCase();

  const filtered = applications.filter(app => {
    const searchText = [
      app['Company Name'],
      app['Job Title'],
      app['PIC Email'],
      app['CV Name'],
      app['Status']
    ].join(' ').toLowerCase();

    return searchText.includes(keyword);
  });

  if (!filtered.length) {
    applicationsTable.innerHTML = `
      <tr>
        <td colspan="9">No applications found.</td>
      </tr>
    `;
    return;
  }

  applicationsTable.innerHTML = filtered.map(app => {
    const status = app['Status'] || 'New';
    const statusClass = status === 'Failed' ? 'failed' : '';

    const hasDraft = Boolean(app['Email Subject'] && app['Email Draft']);
    const draftButtonDisabled = status === 'Sent' ? 'disabled' : '';
    const reviewButtonDisabled = !hasDraft ? 'disabled' : '';
    const sendButtonDisabled = status !== 'Approved' ? 'disabled' : '';

    return `
      <tr>
        <td>${escapeHtml(app['ID'])}</td>
        <td>${escapeHtml(app['Company Name'])}</td>
        <td>${escapeHtml(app['Job Title'])}</td>
        <td>${escapeHtml(app['PIC Email'])}</td>
        <td>${escapeHtml(app['CV Name'])}</td>
        <td><span class="status-pill ${statusClass}">${escapeHtml(status)}</span></td>
        <td>
          <button class="small-btn secondary" ${draftButtonDisabled}
            onclick="generateDraft('${escapeJs(app['ID'])}', this)">
            Generate
          </button>
        </td>
        <td>
          <button class="small-btn secondary" ${reviewButtonDisabled}
            onclick="openDraftModal('${escapeJs(app['ID'])}')">
            Review/Edit
          </button>
        </td>
        <td>
          <button class="small-btn danger" ${sendButtonDisabled}
            onclick="sendApplication('${escapeJs(app['ID'])}', this)">
            Send
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

async function generateDraft(id, button) {
  if (button) {
    setButtonLoading(button, true, 'Generating');
  }

  const result = await postToBackend({
    action: 'generateDraft',
    id
  });

  if (button) {
    setButtonLoading(button, false, 'Generate');
  }

  if (result.success) {
    showMessage('Draft generated. Opening review window...', false);
    await loadAllData();
    openDraftModal(id);
  } else {
    showMessage(result.message || 'Draft generation failed.', true);
  }
}

function openDraftModal(id) {
  const app = applications.find(item => String(item['ID']) === String(id));

  if (!app) {
    showMessage('Application not found. Refresh data and try again.', true);
    return;
  }

  currentDraftApplicationId = id;

  modalTitle.textContent = `${app['Company Name']} — ${app['Job Title']}`;
  modalRecipient.textContent = app['PIC Email'] || '-';
  modalCv.textContent = app['CV Name'] || '-';
  draftSubject.value = app['Email Subject'] || '';
  draftBody.value = app['Email Draft'] || '';

  const status = app['Status'] || 'New';
  sendFromModalBtn.disabled = status !== 'Approved';

  draftModal.classList.remove('hidden');
}

function closeDraftModal() {
  draftModal.classList.add('hidden');
  currentDraftApplicationId = null;
}

function reopenCurrentModal() {
  if (currentDraftApplicationId) {
    openDraftModal(currentDraftApplicationId);
  }
}

async function sendApplication(id, button) {
  const confirmSend = confirm(
    'This will send the approved email with the selected CV attached. Continue?'
  );

  if (!confirmSend) return;

  if (button) {
    setButtonLoading(button, true, 'Sending');
  }

  const result = await postToBackend({
    action: 'sendApplication',
    id
  });

  if (button) {
    setButtonLoading(button, false, 'Send');
  }

  if (result.success) {
    showMessage(result.message, false);
    await loadAllData();
  } else {
    showMessage(result.message || 'Sending failed.', true);
    await loadAllData();
  }
}

function getSelectedCV() {
  const selectedIndex = cvSelect.value;

  if (selectedIndex === '') return null;

  return cvs[Number(selectedIndex)] || null;
}

function showMessage(message, isError) {
  messageBox.textContent = message;
  messageBox.classList.remove('hidden');

  if (isError) {
    messageBox.classList.add('error');
  } else {
    messageBox.classList.remove('error');
  }
}

function setButtonLoading(button, isLoading, loadingText) {
  if (!button) return;

  if (isLoading) {
    button.dataset.originalText = button.textContent;
    button.textContent = loadingText;
    button.disabled = true;
    button.classList.add('loading');
  } else {
    button.textContent = button.dataset.originalText || loadingText;
    button.disabled = false;
    button.classList.remove('loading');
  }
}

function escapeHtml(value) {
  return String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function escapeJs(value) {
  return String(value || '').replaceAll("'", "\\'");
}
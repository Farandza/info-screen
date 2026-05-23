// Socket.IO Connection
const socket = io();

// DOM Elements
const connectionStatus = document.getElementById('connection-status');
const addRaceBtn = document.getElementById('add-race-btn');
const racesList = document.getElementById('races-list');
const addDriverModal = document.getElementById('add-driver-modal');
const addDriverForm = document.getElementById('add-driver-form');
const modalRaceId = document.getElementById('modal-race-id');
const driverNameInput = document.getElementById('driver-name');
const modalError = document.getElementById('modal-error');
const closeModal = document.querySelector('.close');

// State
let raceSessions = [];

// Helper function to escape quotes in strings for HTML attributes
function escapeQuotes(str) {
    return str.replace(/'/g, "\\'").replace(/"/g, '\\"');
}

// Socket.IO Event Handlers
socket.on('connect', () => {
    console.log('Connected to server');
    connectionStatus.textContent = 'Connected';
    connectionStatus.className = 'status connected';
    
    // Request initial data
    socket.emit('sessions:getAll');
});

socket.on('disconnect', () => {
    console.log('Disconnected from server');
    connectionStatus.textContent = 'Disconnected';
    connectionStatus.className = 'status disconnected';
});

socket.on('sessions:all', (sessions) => {
    console.log('Received race sessions:', sessions);
    raceSessions = sessions;
    renderRaceSessions();
});

socket.on('race:created', (session) => {
    console.log('New race session created:', session);
    socket.emit('sessions:getAll');
});

socket.on('driver:added', (data) => {
    console.log('Driver added:', data);
    socket.emit('sessions:getAll');
    closeAddDriverModal();
});

socket.on('driver:addFailed', (data) => {
    console.log('Driver add failed:', data);
    modalError.textContent = data.error;
    modalError.style.display = 'block';
});

socket.on('driver:edited', (data) => {
    console.log('Driver edited:', data);
    socket.emit('sessions:getAll');
    closeAddDriverModal();
});

socket.on('driver:editFailed', (data) => {
    console.log('Driver edit failed:', data);
    modalError.textContent = data.error;
    modalError.style.display = 'block';
});

socket.on('driver:removed', (data) => {
    console.log('Driver removed:', data);
    socket.emit('sessions:getAll');
});

socket.on('race:removed', (data) => {
    console.log('Race session removed:', data);
    socket.emit('sessions:getAll');
});

socket.on('race:started', (data) => {
    console.log('Race started:', data);
    socket.emit('sessions:getAll');
});

socket.on('race:ended', (data) => {
    console.log('Race ended:', data);
    socket.emit('sessions:getAll');
});

socket.on('error', (error) => {
    console.error('Socket error:', error);
    
    // If modal is open, show error there instead of alert
    if (addDriverModal.style.display === 'block') {
        modalError.textContent = error.message || error;
        modalError.style.display = 'block';
    } else {
        alert(`Error: ${error.message || error}`);
    }
});

// UI Functions
function renderRaceSessions() {
    // Only show races that are waiting (not started yet)
    const waitingRaces = raceSessions.filter(race => race.status === 'waiting');
    
    if (waitingRaces.length === 0) {
        racesList.innerHTML = '<div class="empty-state">No race sessions scheduled. Click "Add New Race Session" to create one.</div>';
        return;
    }

    racesList.innerHTML = '';
    
    waitingRaces.forEach((race, index) => {
        const raceCard = createRaceCard(race, index);
        racesList.appendChild(raceCard);
    });
}

function createRaceCard(race, index) {
    const card = document.createElement('div');
    card.className = 'race-card';
    
    // Add special styling for next race
    if (index === 0) {
        card.classList.add('next-race');
    }

    const statusText = race.status.charAt(0).toUpperCase() + race.status.slice(1);
    
    card.innerHTML = `
        <div class="race-header">
            <div class="race-title">Race Session #${race.id}</div>
            <span class="race-status ${race.status}">${statusText}</span>
        </div>
        
        <div class="drivers-list">
            <h3>Drivers (${race.drivers.length}/8):</h3>
            ${race.drivers.length === 0 
                ? '<p style="color: #666; font-style: italic;">No drivers added yet</p>'
                : race.drivers
                    .sort((a, b) => a.carNumber - b.carNumber)
                    .map(driver => `
                    <div class="driver-item">
                        <div class="driver-info">
                            <div class="car-number">Car ${driver.carNumber}</div>
                            <div class="driver-name">${driver.name}</div>
                        </div>
                        <div class="driver-actions">
                            <button class="btn btn-primary btn-small" onclick="openEditDriverModal(${race.id}, '${escapeQuotes(driver.name)}', ${driver.carNumber})">
                                Edit
                            </button>
                            <button class="btn btn-danger btn-small" onclick="removeDriver(${race.id}, '${escapeQuotes(driver.name)}')">
                                Remove
                            </button>
                        </div>
                    </div>
                `).join('')
            }
        </div>
        
        <div class="race-actions">
            <button class="btn btn-success" onclick="openAddDriverModal(${race.id})" ${race.drivers.length >= 8 ? 'disabled' : ''}>
                + Add Driver
            </button>
            <button class="btn btn-danger" onclick="removeRaceSession(${race.id})">
                Delete Race
            </button>
        </div>
    `;
    
    return card;
}

// Event Handlers
addRaceBtn.addEventListener('click', () => {
    console.log('Creating new race session');
    socket.emit('race:create');
});

function openAddDriverModal(raceId) {
    const modalMode = document.getElementById('modal-mode');
    const modalTitle = document.getElementById('modal-title');
    const submitBtn = document.getElementById('modal-submit-btn');
    const originalName = document.getElementById('modal-original-name');
    
    modalMode.value = 'add';
    modalTitle.textContent = 'Add Driver';
    submitBtn.textContent = 'Add Driver';
    modalRaceId.value = raceId;
    driverNameInput.value = '';
    originalName.value = '';
    modalError.textContent = '';
    modalError.style.display = 'none';
    
    // populate available car numbers
    const race = raceSessions.find(r => r.id === raceId);
    const carSelect = document.getElementById('car-number');
    carSelect.innerHTML = '<option value="">-- Select Car --</option>';
    
    if (race) {
        const takenCars = race.drivers.map(d => d.carNumber);
        
        for (let i = 1; i <= 8; i++) {
            const option = document.createElement('option');
            option.value = i;
            
            if (takenCars.includes(i)) {
                option.textContent = `Car ${i} - Taken`;
                option.disabled = true;
            } else {
                option.textContent = `Car ${i}`;
            }
            
            carSelect.appendChild(option);
        }
    }
    
    addDriverModal.style.display = 'block';
}

function openEditDriverModal(raceId, driverName, currentCarNumber) {
    const modalMode = document.getElementById('modal-mode');
    const modalTitle = document.getElementById('modal-title');
    const submitBtn = document.getElementById('modal-submit-btn');
    const originalName = document.getElementById('modal-original-name');
    
    modalMode.value = 'edit';
    modalTitle.textContent = 'Edit Driver';
    submitBtn.textContent = 'Save Changes';
    modalRaceId.value = raceId;
    driverNameInput.value = driverName;
    originalName.value = driverName;
    modalError.textContent = '';
    modalError.style.display = 'none';
    
    // populate available car numbers
    const race = raceSessions.find(r => r.id === raceId);
    const carSelect = document.getElementById('car-number');
    carSelect.innerHTML = '<option value="">-- Select Car --</option>';
    
    if (race) {
        const takenCars = race.drivers.map(d => d.carNumber);
        
        for (let i = 1; i <= 8; i++) {
            const option = document.createElement('option');
            option.value = i;
            
            // Allow current car or available cars
            if (takenCars.includes(i) && i !== currentCarNumber) {
                option.textContent = `Car ${i} - Taken`;
                option.disabled = true;
            } else {
                option.textContent = `Car ${i}`;
            }
            
            carSelect.appendChild(option);
        }
        
        // Set current car as selected
        carSelect.value = currentCarNumber;
    }
    
    addDriverModal.style.display = 'block';
}

function closeAddDriverModal() {
    addDriverModal.style.display = 'none';
}

closeModal.addEventListener('click', closeAddDriverModal);

window.addEventListener('click', (e) => {
    if (e.target === addDriverModal) {
        closeAddDriverModal();
    }
});

addDriverForm.addEventListener('submit', (e) => {
    e.preventDefault();
    
    const raceId = parseInt(modalRaceId.value);
    const driverName = driverNameInput.value.trim();
    const carNumber = parseInt(document.getElementById('car-number').value);
    const mode = document.getElementById('modal-mode').value;
    const originalName = document.getElementById('modal-original-name').value;
    
    if (!driverName) {
        modalError.textContent = 'Please enter a driver name';
        modalError.style.display = 'block';
        return;
    }
    
    if (!carNumber) {
        modalError.textContent = 'Please select a car number';
        modalError.style.display = 'block';
        return;
    }
    
    // Clear any previous error messages
    modalError.textContent = '';
    modalError.style.display = 'none';
    
    if (mode === 'edit') {
        console.log('Editing driver:', { raceId, originalName, driverName, carNumber });
        socket.emit('driver:edit', { raceId, originalName, driverName, carNumber });
    } else {
        console.log('Adding driver:', { raceId, driverName, carNumber });
        socket.emit('driver:add', { raceId, driverName, carNumber });
    }
    
    // Don't close modal immediately - wait for success or error response
});

function removeDriver(raceId, driverName) {
    if (confirm(`Are you sure you want to remove driver "${driverName}"?`)) {
        console.log('Removing driver:', { raceId, driverName });
        socket.emit('driver:remove', { raceId, driverName });
    }
}

function removeRaceSession(raceId) {
    if (confirm('Are you sure you want to delete this race session?')) {
        console.log('Removing race session:', raceId);
        socket.emit('race:remove', { raceId });
    }
}

// Initialize
console.log('Front Desk interface loaded');

const express = require('express');
const session = require('express-session'); // for session management
const http = require('http');
const { Server } = require('socket.io');
const fs = require('fs'); // for data persistence
const app = express();
const port = 3000;
const path = require('path'); // for windows compatibility (path handling)

// access key declarations

const receptionistKey = process.env.receptionist_key
const observerKey = process.env.observer_key
const safetyKey = process.env.safety_key
const adminKey = process.env.admin_key

// validate all required keys are present
if (!receptionistKey || !observerKey || !safetyKey || !adminKey) {
    console.error('ERROR: Missing required environment variables!');
    console.error('Please set all of the following:');
    console.error('  - receptionist_key');
    console.error('  - observer_key');
    console.error('  - safety_key');
    console.error('  - admin_key');
    process.exit(1);
}

const isDev = process.env.SERVER_MODE === 'development';
console.log('Dev mode:', isDev);

let raceDuration;
if (isDev) {
    raceDuration = 60000; // 1 minute in milliseconds for development
} else {
    raceDuration = 600000; // 10 minutes in milliseconds for production
}

// in-memory race data storage with persistence
const DATA_FILE = path.join(__dirname, 'racetrack-data.json');

let raceSessions = [];
let nextRaceId = 1;
let currentRaceIndex = null;
let nextRaceIndex = 0;
let autoFinishInterval = null;

// data persistence functions
function saveData() {
    const data = {
        raceSessions,
        nextRaceId,
        currentRaceIndex,
        nextRaceIndex
    };
    
    try {
        fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
        console.log('Data saved successfully');
    } catch (error) {
        console.error('Error saving data:', error);
    }
}

function loadData() {
    try {
        if (fs.existsSync(DATA_FILE)) {
            const fileContent = fs.readFileSync(DATA_FILE, 'utf8');
            const data = JSON.parse(fileContent);
            
            raceSessions = data.raceSessions || [];
            nextRaceId = data.nextRaceId || 1;
            currentRaceIndex = data.currentRaceIndex;
            nextRaceIndex = data.nextRaceIndex || 0;
            
            // handle races that were running when server stopped
            raceSessions.forEach(race => {
                if (race.status === 'running') {
                    race.status = 'finished';
                    race.raceMode = 'finish';
                    race.endTime = Date.now();
                    console.log(`Race #${race.id} was running - marked as finished on restart`);
                }
            });
            
            // reset current race if it was running
            if (currentRaceIndex !== null) {
                currentRaceIndex = null;
            }
            
            console.log(`Data loaded: ${raceSessions.length} race sessions, nextRaceId: ${nextRaceId}`);
        } else {
            console.log('No saved data found, starting fresh');
        }
    } catch (error) {
        console.error('Error loading data:', error);
        console.log('Starting with fresh data');
    }
}

function createRaceSession() {
    const newRace = {
        id: nextRaceId++,
        drivers: [],
        status: 'waiting', // waiting, running, finished
        raceMode: 'danger', // start with red
        cars: [],
        startTime: null,
        endTime: null,
    };

    raceSessions.push(newRace);
    return newRace;
}

function addDriverToRace(raceId, driverName, carNumber) {
    const race = raceSessions.find(race => race.id === raceId);
    // error handling
    if (!race) {
        return {
            success: false,
            error: 'Race not found'
        };
    }

    if (race.drivers.length >= 8) {
        return {
            success: false,
            error: 'Race is full'
        };
    }

    if (race.drivers.some(driver => driver.name.toLowerCase() === driverName.toLowerCase())) {
        return { 
            success: false,
            error: 'This driver is already in the race'
        };
    }

    // handle car number selection
    let selectedCarNumber;
    
    if (carNumber) {
        // validate provided car number
        if (carNumber < 1 || carNumber > 8) {
            return {
                success: false,
                error: 'Car number must be between 1 and 8'
            };
        }
        
        // check if car number is already taken
        if (race.drivers.some(driver => driver.carNumber === carNumber)) {
            return {
                success: false,
                error: `Car ${carNumber} is already assigned`
            };
        }
        
        selectedCarNumber = carNumber;
    } else {
        // auto-assign next available car number
        selectedCarNumber = race.drivers.length + 1;
    }

    const driver = {
        name: driverName,
        carNumber: selectedCarNumber
    }
    race.drivers.push(driver);

    race.cars.push({
        carNumber: selectedCarNumber,
        driverName,
        laps: [],
        currentLap: 0,
        fastestLap: null
    });

    return {
        success: true,
        driver
    };
}

function editDriver(raceId, originalName, newName, newCarNumber) {
    const race = raceSessions.find(race => race.id === raceId);
    
    if (!race) {
        return {
            success: false,
            error: 'Race not found'
        };
    }
    
    if (race.status !== 'waiting') {
        return {
            success: false,
            error: 'Cannot edit drivers in a running or finished race'
        };
    }
    
    const driverIndex = race.drivers.findIndex(d => d.name.toLowerCase() === originalName.toLowerCase());
    
    if (driverIndex === -1) {
        return {
            success: false,
            error: 'Driver not found'
        };
    }
    
    const currentDriver = race.drivers[driverIndex];
    
    // check if new name already exists (excluding current driver)
    if (newName.toLowerCase() !== originalName.toLowerCase()) {
        if (race.drivers.some(d => d.name.toLowerCase() === newName.toLowerCase())) {
            return {
                success: false,
                error: 'A driver with this name already exists in the race'
            };
        }
    }
    
    // validate new car number
    if (newCarNumber < 1 || newCarNumber > 8) {
        return {
            success: false,
            error: 'Car number must be between 1 and 8'
        };
    }
    
    // check if new car number is taken (excluding current driver's car)
    if (newCarNumber !== currentDriver.carNumber) {
        if (race.drivers.some(d => d.carNumber === newCarNumber)) {
            return {
                success: false,
                error: `Car ${newCarNumber} is already assigned`
            };
        }
    }
    
    // update driver
    race.drivers[driverIndex].name = newName;
    race.drivers[driverIndex].carNumber = newCarNumber;
    
    // update car assignment in race.cars if it exists
    const carIndex = race.cars.findIndex(c => c.driverName === originalName);
    if (carIndex !== -1) {
        race.cars[carIndex].driverName = newName;
        race.cars[carIndex].carNumber = newCarNumber;
    }
    
    return {
        success: true,
        driver: race.drivers[driverIndex]
    };
}

function recordLap(raceId, carNumber) {
    const race = raceSessions.find(race => race.id === raceId);
    // error handling
    if (!race) {
        return {
            success: false,
            error: 'Race not found'
        };
    }

    if (race.status !== 'running') {
        return {
            success: false,
            error: 'No ongoing race to record lap for'
        };
    }

    const car = race.cars.find(car => car.carNumber === carNumber);

    if (!car) {
        return {
            success: false,
            error: 'Car not found'
        };
    }

    // calc lap time
    const currentTime = Date.now();
    const elapsedRaceTime = currentTime - race.startTime;
    const previousLapsTime = car.laps.reduce((sum, lap) => sum + lap, 0);
    const lapTime = elapsedRaceTime - previousLapsTime;

    // add lap time
    car.laps.push(lapTime);
    car.currentLap = car.laps.length;

    // update fastest lap
    if (!car.fastestLap || lapTime < car.fastestLap) {
        car.fastestLap = lapTime;
    }

    return {
        success: true,
        car,
        lapTime
    }
}

function startRace(raceId) {
    const race = raceSessions.find(race => race.id === raceId);
    
    if (!race) {
        return {
            success: false,
            error: 'Race not found'
        };
    }

    if (race.status !== 'waiting') {
        return {
            success: false,
            error: 'Race has already started or finished'
        };
    }

    if (race.drivers.length === 0) {
        return {
            success: false,
            error: 'Cannot start race with no drivers'
        };
    }

    // start the race
    race.status = 'running';
    race.startTime = Date.now();
    race.raceMode = 'safe'; // green flag

    // update race tracking
    currentRaceIndex = raceSessions.findIndex(r => r.id === raceId);
    nextRaceIndex = currentRaceIndex + 1;

    // auto-finish timer is handled in the socket event handler
    // to allow broadcasting the mode change

    return {
        success: true,
        race
    };
}

function changeRaceMode(raceId, newMode) {
    const race = raceSessions.find(race => race.id === raceId);
    
    if (!race) {
        return {
            success: false,
            error: 'Race not found'
        };
    }

    if (race.status !== 'running') {
        return {
            success: false,
            error: 'Can only change mode during a running race'
        };
    }

    const validModes = ['safe', 'hazard', 'danger', 'finish'];
    if (!validModes.includes(newMode)) {
        return {
            success: false,
            error: 'Invalid race mode'
        };
    }

    // once in finish mode, cannot change
    if (race.raceMode === 'finish') {
        return {
            success: false,
            error: 'Race is already finished, cannot change mode'
        };
    }

    race.raceMode = newMode;

    return {
        success: true,
        race,
        newMode
    };
}

function endRace(raceId) {
    const race = raceSessions.find(race => race.id === raceId);
    
    if (!race) {
        return {
            success: false,
            error: 'Race not found'
        };
    }

    if (race.status !== 'running') {
        return {
            success: false,
            error: 'Race is not running'
        };
    }

    if (race.raceMode !== 'finish') {
        return {
            success: false,
            error: 'Race must be in finish mode before ending'
        };
    }

    // end the race
    race.status = 'finished';
    race.endTime = Date.now();

    return {
        success: true,
        race
    };
}

function removeDriver(raceId, driverName) {
    const race = raceSessions.find(race => race.id === raceId);
    
    if (!race) {
        return {
            success: false,
            error: 'Race not found'
        };
    }

    if (race.status !== 'waiting') {
        return {
            success: false,
            error: 'Cannot remove driver after race has started'
        };
    }

    const driverIndex = race.drivers.findIndex(driver => driver.name === driverName);
    
    if (driverIndex === -1) {
        return {
            success: false,
            error: 'Driver not found in this race'
        };
    }

    // remove driver
    const removedDriver = race.drivers.splice(driverIndex, 1)[0];
    
    // remove associated car
    const carIndex = race.cars.findIndex(car => car.driverName === driverName);
    if (carIndex !== -1) {
        race.cars.splice(carIndex, 1);
    }

    // reassign car numbers for remaining drivers
    race.drivers.sort((a, b) => a.carNumber - b.carNumber);
    
    for (let i = 0; i < race.drivers.length; i++) {
        race.drivers[i].carNumber = i + 1;
        race.cars[i].carNumber = i + 1;
    }

    return {
        success: true,
        removedDriver
    };
}

app.use(express.static('public'));
app.use(express.static('private'));

app.use(session({
    secret: 'racetrack-secret-key-change-later',
    resave: false,
    saveUninitialized: false,

}))

app.get('/leader-board', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'leader-board', 'leader-board.html'));
});

app.get('/next-race', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'next-race', 'next-race.html'));
});

app.get('/race-countdown', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'race-countdown', 'race-countdown.html'));
});

app.get('/race-flags', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'race-flags', 'race-flags.html'));
});

// these need protection (access keys)

app.get('/front-desk', (req, res) => {
    // check if auth via session
    if (req.session.frontDeskAuth) {
        res.sendFile(path.join(__dirname, 'private', 'front-desk', 'front-desk.html'));
        return;
    }

    const userKey = req.query.key;

    if (!userKey) {

        const errorMsg = req.session.loginError;
        req.session.loginError = null; // clear error after displaying

        // if there's an error message, show it in the form
        let errorHTML = '';
        if (errorMsg) {
            errorHTML = `<p style="color: red;">${errorMsg}</p>`;
        }

        res.send(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Access Required</title>
            </head>
            <body>
                <h1>Front Desk Access</h1>
                ${errorHTML}
                <p>Please enter your access key:</p>
                <form method="GET">
                    <input type="password" name="key" required>
                    <button type="submit">Enter</button>
                </form>
            </body>
            </html>
        `);
        return;
    }

    if (userKey !== receptionistKey) {
        setTimeout(() => {
            req.session.loginError = 'Incorrect access key. Please try again.';
            res.redirect('/front-desk');
        }, 500); // 500ms delay
        return;
    }

    // correct key, set session and redirect
    req.session.frontDeskAuth = true;
    res.redirect('/front-desk');
});

app.get('/race-control', (req, res) => {

    if (req.session.raceControlAuth) {
        res.sendFile(path.join(__dirname, 'private', 'race-control', 'race-control.html'));
        return;
    }

    const userKey = req.query.key;

    if (!userKey) {

        const errorMsg = req.session.loginError;
        req.session.loginError = null;

        let errorHTML = '';
        if (errorMsg) {
            errorHTML = `<p style="color: red;">${errorMsg}</p>`;
        }

        res.send(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Access Required</title>
            </head>
            <body>
                <h1>Race Control Access</h1>
                ${errorHTML}
                <p>Please enter your access key:</p>
                <form method="GET">
                    <input type="password" name="key" required>
                    <button type="submit">Enter</button>
                </form>
            </body>
            </html>
        `);
        return;
    }

    if (userKey !== safetyKey) {
        setTimeout(() => {
            req.session.loginError = 'Incorrect access key. Please try again.';
            res.redirect('/race-control');
        }, 500);
        return;
    }

    req.session.raceControlAuth = true;
    res.redirect('/race-control');
});


app.get('/lap-line-tracker', (req, res) => {

    if (req.session.lapLineTrackerAuth) {
        res.sendFile(path.join(__dirname, 'private', 'lap-line-tracker', 'lap-line-tracker.html'));
        return;
    }

    const userKey = req.query.key;

    if (!userKey) {

        const errorMsg = req.session.loginError;
        req.session.loginError = null;

        let errorHTML = '';
        if (errorMsg) {
            errorHTML = `<p style="color: red;">${errorMsg}</p>`;
        }

        res.send(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Access Required</title>
            </head>
            <body>
                <h1>Lap Line Tracker Access</h1>
                ${errorHTML}
                <p>Please enter your access key:</p>
                <form method="GET">
                    <input type="password" name="key" required>
                    <button type="submit">Enter</button>
                </form>
            </body>
            </html>
        `);
        return;
    }

    if (userKey !== observerKey) {
        setTimeout(() => {
            req.session.loginError = 'Incorrect access key. Please try again.';
            res.redirect('/lap-line-tracker');
        }, 500);
        return;
    }

    req.session.lapLineTrackerAuth = true;
    res.redirect('/lap-line-tracker');
});

app.get('/admin', (req, res) => {

    if (req.session.adminAuth) {
        res.sendFile(path.join(__dirname, 'private', 'admin', 'admin.html'));
        return;
    }

    const userKey = req.query.key;

    if (!userKey) {

        const errorMsg = req.session.loginError;
        req.session.loginError = null;

        let errorHTML = '';
        if (errorMsg) {
            errorHTML = `<p style="color: red;">${errorMsg}</p>`;
        }

        res.send(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Access Required</title>
            </head>
            <body>
                <h1>Admin Dashboard Access</h1>
                ${errorHTML}
                <p>Please enter your admin access key:</p>
                <form method="GET">
                    <input type="password" name="key" required>
                    <button type="submit">Enter</button>
                </form>
            </body>
            </html>
        `);
        return;
    }

    if (userKey !== adminKey) {
        setTimeout(() => {
            req.session.loginError = 'Incorrect access key. Please try again.';
            res.redirect('/admin');
        }, 500);
        return;
    }

    req.session.adminAuth = true;
    res.redirect('/admin');
});

// load saved data before starting server
loadData();

const server = http.createServer(app);
const io = new Server(server);

// helper function to broadcast complete state for public displays
function broadcastState() {
    let currentRace = null;
    if (currentRaceIndex !== null) {
        currentRace = raceSessions[currentRaceIndex];
    }

    let nextRace = null;
    if (nextRaceIndex < raceSessions.length) {
        nextRace = raceSessions[nextRaceIndex];
    }
    
    // build lap times and session laps for leaderboard
    let lapTimes = {};
    let sessionLaps = {};
    
    if (currentRace) {
        currentRace.cars.forEach(car => {
            lapTimes[car.carNumber] = car.laps;
            sessionLaps[car.carNumber] = car.currentLap;
        });
    }
    
    let raceStartTime = null;
    let raceEndTime = null;
    let raceMode = 'danger';
    
    if (currentRace) {
        raceStartTime = currentRace.startTime;
        raceEndTime = currentRace.startTime + raceDuration;
        raceMode = currentRace.raceMode;
    }
    
    const state = {
        raceSessions,
        currentSessionIndex: currentRaceIndex,
        nextRaceIndex,
        currentRace,
        nextRace,
        raceStartTime,
        raceEndTime,
        raceMode,
        lapTimes,
        sessionLaps
    };
    
    io.emit('state-update', state);
}

io.on('connection', (socket) => {
    // send initial state to newly connected clients
    broadcastState();
    
    // socket events

    // send current race data to client
    socket.on('raceData:request', () => {
        let currentRace = null;
        if (currentRaceIndex !== null) {
            currentRace = raceSessions[currentRaceIndex];
        }

        let nextRace = null;
        if (nextRaceIndex < raceSessions.length) {
            nextRace = raceSessions[nextRaceIndex];
        }

        socket.emit('raceData:response', {
            currentRace,
            nextRace,
            raceDuration
        });
    });

    // get all race sessions (for front desk)
    socket.on('sessions:getAll', () => {
        socket.emit('sessions:all', raceSessions);
    });

    socket.on('race:create', () => {
        const result = createRaceSession();

        io.emit('race:created', {
            race: result
        });

        socket.emit('race:createSuccess', {
            success: true,
            race: result
        });
        
        broadcastState();
        saveData();
    });

    socket.on('driver:add', (data) => {
        const { raceId, driverName, carNumber } = data;
        const result = addDriverToRace(raceId, driverName, carNumber);

        if (result.success) {
            io.emit('driver:added', {
                raceId,
                driver: result.driver
            });

            socket.emit('driver:addSuccess', {
                success: true,
                driver: result.driver
            });
            
            broadcastState();
            saveData();
        } else {
            socket.emit('driver:addFailed', {
                success: false,
                error: result.error
            });
        }
    });

    socket.on('driver:remove', (data) => {
        const { raceId, driverName } = data;
        const result = removeDriver(raceId, driverName);

        if (result.success) {
            io.emit('driver:removed', {
                raceId,
                driver: result.removedDriver
            });

            socket.emit('driver:removeSuccess', {
                success: true,
                driver: result.removedDriver
            });
            
            broadcastState();
            saveData();
        } else {
            socket.emit('driver:removeFailed', {
                success: false,
                error: result.error
            });
        }
    });

    socket.on('driver:edit', (data) => {
        const { raceId, originalName, driverName, carNumber } = data;
        const result = editDriver(raceId, originalName, driverName, carNumber);

        if (result.success) {
            io.emit('driver:edited', {
                raceId,
                originalName,
                driver: result.driver
            });

            socket.emit('driver:editSuccess', {
                success: true,
                driver: result.driver
            });
            
            broadcastState();
            saveData();
        } else {
            socket.emit('driver:editFailed', {
                success: false,
                error: result.error
            });
        }
    });

    socket.on('race:start', () => {
        // start the next queued race
        if (nextRaceIndex >= raceSessions.length) {
            socket.emit('error', { error: 'No race queued' });
            return;
        }

        const raceId = raceSessions[nextRaceIndex].id;
        const result = startRace(raceId);

        if (result.success) {
            let nextRace = null;
            if (nextRaceIndex < raceSessions.length) {
                nextRace = raceSessions[nextRaceIndex];
            }
            
            io.emit('race:started', {
                race: result.race,
                nextRace,
                raceDuration
            });

            socket.emit('race:startSuccess', {
                success: true,
                race: result.race
            });
            
            broadcastState();
            saveData();

            // set auto-finish checker
            // use setInterval instead of setTimeout to avoid timer drift
            const raceEndTime = result.race.startTime + raceDuration;
            
            autoFinishInterval = setInterval(() => {
                const now = Date.now();
                
                if (now >= raceEndTime && result.race.status === 'running') {
                    clearInterval(autoFinishInterval);
                    autoFinishInterval = null;
                    result.race.raceMode = 'finish';
                    
                    // broadcast the automatic mode change
                    io.emit('race:modeChanged', {
                        race: result.race
                    });
                    
                    broadcastState();
                    saveData();
                }
            }, 1000); // check every second
        } else {
            socket.emit('race:startFailed', {
                success: false,
                error: result.error
            });
        }
    });

    socket.on('lap:record', (data) => {
        const { raceId, carNumber } = data;
        const result = recordLap(raceId, carNumber);

        if (result.success) {
            io.emit('lap:recorded', {
                raceId,
                carNumber,
                lapTime: result.lapTime,
                currentLap: result.car.currentLap,
                fastestLap: result.car.fastestLap
            });

            socket.emit('lap:recordSuccess', {
                success: true,
                raceId,
                carNumber,
                lapTime: result.lapTime,
                currentLap: result.car.currentLap,
                fastestLap: result.car.fastestLap
            });
            
            broadcastState();
            saveData();
        } else {
            socket.emit('lap:recordFailed', {
                success: false,
                error: result.error
            });
        }
    });

    socket.on('race:changeMode', (data) => {
        const { mode } = data;
        
        if (currentRaceIndex === null) {
            socket.emit('error', { error: 'No race is currently running' });
            return;
        }

        const raceId = raceSessions[currentRaceIndex].id;
        const result = changeRaceMode(raceId, mode);

        if (result.success) {
            // clear auto-finish interval when manually changing to finish mode
            if (mode === 'finish' && autoFinishInterval) {
                clearInterval(autoFinishInterval);
                autoFinishInterval = null;
            }
            
            io.emit('race:modeChanged', {
                race: result.race
            });
            
            broadcastState();
            saveData();
        } else {
            socket.emit('error', {
                error: result.error
            });
        }
    });

    socket.on('race:end', () => {
        if (currentRaceIndex === null) {
            socket.emit('error', { error: 'No race is currently running' });
            return;
        }

        const raceId = raceSessions[currentRaceIndex].id;
        const result = endRace(raceId);

        if (result.success) {
            // clear auto-finish interval if it exists
            if (autoFinishInterval) {
                clearInterval(autoFinishInterval);
                autoFinishInterval = null;
            }
            
            // clear current race and move to next
            currentRaceIndex = null;
            
            let nextRace = null;
            if (nextRaceIndex < raceSessions.length) {
                nextRace = raceSessions[nextRaceIndex];
            }
            
            io.emit('race:ended', {
                race: result.race,
                nextRace
            });

            socket.emit('race:endSuccess', {
                success: true,
                race: result.race
            });
            
            broadcastState();
            saveData();
        } else {
            socket.emit('race:endFailed', {
                success: false,
                error: result.error
            });
        }
    });

    // additional handlers for front desk updates
    socket.on('race:remove', (data) => {
        console.log('Removing race session:', data.raceId);
        const raceIndex = raceSessions.findIndex(r => r.id === data.raceId);
        
        if (raceIndex === -1) {
            socket.emit('error', { message: 'Race not found' });
            return;
        }

        const race = raceSessions[raceIndex];
        
        if (race.status !== 'waiting') {
            socket.emit('error', { message: 'Cannot delete active race' });
            return;
        }

        raceSessions.splice(raceIndex, 1);
        
        io.emit('race:removed', { raceId: data.raceId });
        
        // broadcast updated race data
        const currentRace = raceSessions.find(r => r.status === 'running');
        const nextRace = raceSessions.find(r => r.status === 'waiting');
        io.emit('raceData:response', { currentRace, nextRace, raceDuration });
        
        broadcastState();
        saveData();
    });

    socket.on('race:getCurrent', () => {
        console.log('Client requested current race');
        const currentRace = raceSessions.find(r => r.status === 'running');
        socket.emit('race:current', currentRace || null);
    });

    socket.on('disconnect', () => {
        // client disconnected
    });
});

server.listen(port, '0.0.0.0', () => {
    console.log(`Server is running on http://localhost:${port}`);
    console.log(`Server is accessible on your network. Use your IP address to access from other devices.`);
    console.log(`Example: http://YOUR_IP_ADDRESS:${port}`);
});

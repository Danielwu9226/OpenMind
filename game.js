// Retro Sound Effects Synthesizer using Web Audio API
class RetroSounds {
    constructor() {
        this.ctx = null;
        this.muted = false;
    }

    init() {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        }
    }

    playTone(freqStart, freqEnd, duration, type = 'square', volume = 0.1) {
        if (this.muted || !this.ctx) return;
        
        // Ensure browser audio context is active
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }

        const osc = this.ctx.createOscillator();
        const gainNode = this.ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freqStart, this.ctx.currentTime);
        if (freqEnd !== freqStart) {
            osc.frequency.exponentialRampToValueAtTime(freqEnd, this.ctx.currentTime + duration);
        }

        gainNode.gain.setValueAtTime(volume, this.ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + duration);

        osc.connect(gainNode);
        gainNode.connect(this.ctx.destination);

        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    }

    paddle() {
        this.playTone(180, 100, 0.1, 'triangle', 0.25);
    }

    wall() {
        this.playTone(240, 240, 0.05, 'sine', 0.12);
    }

    brick() {
        this.playTone(480, 120, 0.12, 'sawtooth', 0.15);
    }

    crack() {
        this.playTone(320, 280, 0.06, 'triangle', 0.15);
    }

    speedUp() {
        this.playTone(280, 420, 0.08, 'square', 0.1);
        setTimeout(() => this.playTone(420, 560, 0.08, 'square', 0.1), 80);
    }

    loseLife() {
        this.playTone(160, 60, 0.35, 'sawtooth', 0.25);
    }

    gameOver() {
        this.playTone(220, 80, 0.3, 'sawtooth', 0.25);
        setTimeout(() => this.playTone(140, 60, 0.4, 'sawtooth', 0.25), 300);
    }

    victory() {
        const now = this.ctx ? this.ctx.currentTime : 0;
        this.playTone(330, 330, 0.1, 'square', 0.12);
        setTimeout(() => this.playTone(440, 440, 0.1, 'square', 0.12), 100);
        setTimeout(() => this.playTone(550, 550, 0.1, 'square', 0.12), 200);
        setTimeout(() => this.playTone(660, 880, 0.35, 'square', 0.12), 300);
    }
}

// Global instances
const sounds = new RetroSounds();

// Setup UI Element references
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const crtContainer = document.getElementById('crtContainer');

const scoreText = document.getElementById('scoreText');
const speedText = document.getElementById('speedText');
const livesText = document.getElementById('livesText');
const highScoreText = document.getElementById('highScoreText');

const finalScore = document.getElementById('finalScore');
const victoryScore = document.getElementById('victoryScore');

const startScreen = document.getElementById('startScreen');
const gameOverScreen = document.getElementById('gameOverScreen');
const victoryScreen = document.getElementById('victoryScreen');

const resetBtn = document.getElementById('resetBtn');
const secretScreen = document.getElementById('secretScreen');

const soundBtn = document.getElementById('soundBtn');

// Game states
const STATE_START = 'START';
const STATE_PLAYING = 'PLAYING';
const STATE_GAMEOVER = 'GAMEOVER';
const STATE_VICTORY = 'VICTORY';
const STATE_STAGE3_END = 'STAGE3_END';

let gameState = STATE_START;
const stage3Screen = document.getElementById('stage3Screen');

// Core Game Variables
let score = 0;
const highScore = parseInt(localStorage.getItem('neon_breaker_high_score') || '0');
// Secret level assets
const jokerAudio = new Audio('https://cdn.discordapp.com/attachments/1154146199608238241/1535723347407544410/joker_laugh.mp3');
let lives = 3;
let currentLevelIndex = 0;

let baseSpeed = 0.55;
let currentSpeed = baseSpeed;
let shakeTimer = 0;

// Paddle structure
const paddle = {
    x: 27,
    y: 59,
    width: 10,
    height: 2
};

// Balls collection to support multi-ball mechanics
let balls = [];

// Reward ball dropping down from destroyed block
let rewardBall = null;

// Super dropping that makes the paddle longer
let superDrop = null;
let paddleTimer = null;

// Stage trigger states
let stage1Triggered = false;
let stage2Triggered = false;
let stage3Triggered = false;

const maxTrailLength = 4;
const particles = [];
let bricks = [];

// Level configurations
const LEVELS = [
    // Round 1: Standard layout (5 rows of single-hit bricks)
    {
        name: "ROUND 1",
        bricks: [
            { row: 0, hits: 1, color: '#ff0055', score: 50 },
            { row: 1, hits: 1, color: '#ff5f00', score: 40 },
            { row: 2, hits: 1, color: '#ffcc00', score: 30 },
            { row: 3, hits: 1, color: '#00ff66', score: 20 },
            { row: 4, hits: 1, color: '#00ffff', score: 10 }
        ],
        layout: null // null means fill all columns
    },
    // Round 2: Space Invader pattern (2-hit top rows, 1-hit bottom rows)
    {
        name: "ROUND 2",
        bricks: [
            { row: 0, hits: 2, color: '#ff00ff', score: 100 },
            { row: 1, hits: 2, color: '#ff0055', score: 80 },
            { row: 2, hits: 1, color: '#ff5f00', score: 60 },
            { row: 3, hits: 1, color: '#00ff66', score: 40 },
            { row: 4, hits: 1, color: '#00ffff', score: 20 }
        ],
        layout: [
            [0, 1, 0, 0, 0, 0, 1, 0],
            [0, 0, 1, 1, 1, 1, 0, 0],
            [0, 1, 1, 1, 1, 1, 1, 0],
            [1, 1, 0, 1, 1, 0, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1]
        ]
    },
    // Round 3: Dense Barricade with 3-hit titanium top row and 2-hit bricks
    {
        name: "ROUND 3",
        bricks: [
            { row: 0, hits: 3, color: '#ffffff', score: 150 }, // White titanium
            { row: 1, hits: 2, color: '#ffcc00', score: 100 },
            { row: 2, hits: 2, color: '#ff5f00', score: 80 },
            { row: 3, hits: 1, color: '#00ff66', score: 60 },
            { row: 4, hits: 1, color: '#00ffff', score: 40 }
        ],
        layout: [
            [1, 1, 1, 1, 1, 1, 1, 1],
            [1, 0, 1, 0, 0, 1, 0, 1],
            [1, 1, 1, 1, 1, 1, 1, 1],
            [1, 0, 0, 1, 1, 0, 0, 1],
            [1, 1, 1, 1, 1, 1, 1, 1]
        ]
    },
    // Round 4: Checkerboard pattern with 2-hit bricks
    {
        name: "ROUND 4",
        bricks: [
            { row: 0, hits: 2, color: '#ff8800', score: 70 },
            { row: 1, hits: 2, color: '#ff8800', score: 70 },
            { row: 2, hits: 2, color: '#ff8800', score: 70 },
            { row: 3, hits: 2, color: '#ff8800', score: 70 },
            { row: 4, hits: 2, color: '#ff8800', score: 70 }
        ],
        layout: [
            [1,0,1,0,1,0,1,0],
            [0,1,0,1,0,1,0,1],
            [1,0,1,0,1,0,1,0],
            [0,1,0,1,0,1,0,1],
            [1,0,1,0,1,0,1,0]
        ]
    },
    // Round 5: Vertical stripe alternation, mixed hits
    {
        name: "ROUND 5",
        bricks: [
            { row: 0, hits: 1, color: '#ff4444', score: 55 },
            { row: 1, hits: 2, color: '#44ff44', score: 95 },
            { row: 2, hits: 1, color: '#ff4444', score: 55 },
            { row: 3, hits: 2, color: '#44ff44', score: 95 },
            { row: 4, hits: 1, color: '#ff4444', score: 55 }
        ],
        layout: [
            [1,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,1]
        ]
    },
    // Round 6: Pyramid shape, increasing hits towards top
    {
        name: "ROUND 6",
        bricks: [
            { row: 0, hits: 3, color: '#ffff00', score: 150 }, // top
            { row: 1, hits: 2, color: '#ffcc00', score: 110 },
            { row: 2, hits: 2, color: '#ffcc00', score: 110 },
            { row: 3, hits: 1, color: '#ff8800', score: 70 },
            { row: 4, hits: 1, color: '#ff8800', score: 70 }
        ],
        layout: [
            [0,0,0,1,0,0,0,0],
            [0,0,1,1,1,0,0,0],
            [0,1,1,1,1,1,0,0],
            [1,1,1,1,1,1,1,0],
            [1,1,1,1,1,1,1,1]
        ]
    },
    // Round 7: Random holes, 1-hit bricks
    {
        name: "ROUND 7",
        bricks: [
            { row: 0, hits: 1, color: '#00aaff', score: 45 },
            { row: 1, hits: 1, color: '#00aaff', score: 45 },
            { row: 2, hits: 1, color: '#00aaff', score: 45 },
            { row: 3, hits: 1, color: '#00aaff', score: 45 },
            { row: 4, hits: 1, color: '#00aaff', score: 45 }
        ],
        layout: [
            [1,0,1,1,0,1,0,1],
            [0,1,0,1,1,0,1,0],
            [1,1,0,0,1,1,0,1],
            [0,1,1,0,1,0,1,0],
            [1,0,1,1,0,1,0,1]
        ]
    },
    // Round 8: Dense 2-hit bricks, full fill
    {
        name: "ROUND 8",
        bricks: [
            { row: 0, hits: 2, color: '#ff66cc', score: 80 },
            { row: 1, hits: 2, color: '#ff66cc', score: 80 },
            { row: 2, hits: 2, color: '#ff66cc', score: 80 },
            { row: 3, hits: 2, color: '#ff66cc', score: 80 },
            { row: 4, hits: 2, color: '#ff66cc', score: 80 }
        ],
        layout: null
    },
    // Round 9: Alternating colors, mixed hits
    {
        name: "ROUND 9",
        bricks: [
            { row: 0, hits: 1, color: '#ff0044', score: 55 },
            { row: 1, hits: 2, color: '#0044ff', score: 95 },
            { row: 2, hits: 1, color: '#ff0044', score: 55 },
            { row: 3, hits: 2, color: '#0044ff', score: 95 },
            { row: 4, hits: 1, color: '#ff0044', score: 55 }
        ],
        layout: [
            [1,1,0,0,1,1,0,0],
            [0,0,1,1,0,0,1,1],
            [1,1,0,0,1,1,0,0],
            [0,0,1,1,0,0,1,1],
            [1,1,0,0,1,1,0,0]
        ]
    },
    // Round 10: Final challenge, 3-hit bricks in dense pattern
    {
        name: "ROUND 10",
        bricks: [
            { row: 0, hits: 3, color: '#ff0000', score: 180 },
            { row: 1, hits: 3, color: '#ff8800', score: 150 },
            { row: 2, hits: 2, color: '#ffff00', score: 120 },
            { row: 3, hits: 2, color: '#00ff00', score: 100 },
            { row: 4, hits: 1, color: '#00ffff', score: 80 }
        ],
        layout: [
            [1,1,1,1,1,1,1,1],
            [1,0,1,0,1,0,1,0],
            [1,1,1,1,1,1,1,1],
            [0,1,0,1,0,1,0,1],
            [1,1,1,1,1,1,1,1]
        ]
    }
];

// Initialize game state
function initGame(fullReset = false) {
    if (fullReset) {
        score = 0;
        lives = 3;
        currentLevelIndex = 0;
        baseSpeed = 0.55;
    }

    currentSpeed = baseSpeed;
    particles.length = 0;
    
    // Reset stage triggers
    stage1Triggered = false;
    stage2Triggered = false;
    stage3Triggered = false;
    rewardBall = null;
    superDrop = null;
    
    // Generate bricks based on the current level index
    const lvl = LEVELS[currentLevelIndex];
    bricks = [];

    // Bricks are 7x2 pixels with a 1px gap. Total area fits 8 columns * 8px = 64px
    for (let r = 0; r < 5; r++) {
        const rowConfig = lvl.bricks[r];
        for (let c = 0; c < 8; c++) {
            // Check if level layout dictates brick existence
            if (lvl.layout && lvl.layout[r][c] === 0) continue;

            bricks.push({
                x: c * 8,
                y: 8 + r * 3,
                w: 7,
                h: 2,
                color: rowConfig.color,
                score: rowConfig.score,
                hitsRemaining: rowConfig.hits,
                maxHits: rowConfig.hits,
                active: true,
                vx: 0.15 // remaining blocks move left to right initially
            });
        }
    }

    resetBall();
    updateUI();
}

// Reset ball position
function resetBall() {
    paddle.width = 10;
    if (paddleTimer) {
        clearTimeout(paddleTimer);
        paddleTimer = null;
    }
    balls = [{
        x: paddle.x + Math.floor(paddle.width / 2) - 1,
        y: 57,
        dx: 0,
        dy: 0,
        trail: [],
        attached: true
    }];
}

// Speed up ball by 5% (cumulative speed increase on brick hits)
function multiplySpeed(factor) {
    currentSpeed = Math.min(currentSpeed * factor, 2.2); // Cap physical speed at 2.2px/frame to avoid clipping
    
    // Re-normalize velocity vector to match the new speed magnitude
    balls.forEach(ball => {
        const velocityMag = Math.sqrt(ball.dx * ball.dx + ball.dy * ball.dy);
        if (velocityMag > 0) {
            ball.dx = (ball.dx / velocityMag) * currentSpeed;
            ball.dy = (ball.dy / velocityMag) * currentSpeed;
        }
    });
    
    // Animate Speed indicator text color flash
    speedText.style.color = '#ff5f1f';
    speedText.style.textShadow = '0 0 8px #ff5f1f';
    setTimeout(() => {
        speedText.style.color = '';
        speedText.style.textShadow = '';
    }, 150);
}

// Launch the ball from paddle
function launchBall() {
    const attachedBall = balls.find(b => b.attached);
    if (!attachedBall) return;
    attachedBall.attached = false;
    
    sounds.init();
    
    // Launch at a random vertical angle (between 45 and 135 degrees)
    const angle = -Math.PI / 4 - Math.random() * (Math.PI / 2);
    attachedBall.dx = Math.cos(angle) * currentSpeed;
    attachedBall.dy = Math.sin(angle) * currentSpeed;
    
    sounds.paddle();
}

// Handle losing a life
function handleBallLost() {
    sounds.loseLife();
    lives--;
    
    // Reset speed back to normal
    currentSpeed = baseSpeed;
    
    if (lives <= 0) {
        gameState = STATE_GAMEOVER;
        sounds.gameOver();
        showScreen(gameOverScreen);
        finalScore.textContent = String(score).padStart(5, '0');
    } else {
        resetBall();
    }
    updateUI();
}

// Check if all active bricks are destroyed
function checkVictory() {
    const activeBricks = bricks.filter(b => b.active);
    if (activeBricks.length === 0) {
        gameState = STATE_VICTORY;
        sounds.victory();
        triggerScreenFlash();
        showScreen(victoryScreen);
        victoryScore.textContent = String(score).padStart(5, '0');
    }
}

// Trigger CSS Screen Bezel shake on heavy impact
function triggerScreenShake() {
    const bezel = document.querySelector('.screen-bezel');
    bezel.classList.remove('screen-shake');
    void bezel.offsetWidth; // Force CSS reflow
    bezel.classList.add('screen-shake');
    shakeTimer = 8; // logical shake frames inside canvas
}

// Trigger victory CRT screen light flash
function triggerScreenFlash() {
    crtContainer.classList.remove('flash-effect');
    void crtContainer.offsetWidth; // Force CSS reflow
    crtContainer.classList.add('flash-effect');
}

// Particle explosion system
function spawnParticles(x, y, color, count = 6) {
    for (let i = 0; i < count; i++) {
        particles.push({
            x: x,
            y: y,
            vx: (Math.random() - 0.5) * 1.4,
            vy: (Math.random() - 0.5) * 1.4 - 0.4, // Burst upwards
            color: color,
            alpha: 1.0,
            life: 12 + Math.floor(Math.random() * 8) // Frame lifespan
        });
    }
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.04; // Gentle gravity
        p.life--;
        p.alpha = p.life / 20;
        if (p.life <= 0 || p.x < 0 || p.x > 64 || p.y < 0 || p.y > 64) {
            particles.splice(i, 1);
        }
    }
}

// Handle inputs & mouse tracking
const handleMove = (clientX) => {
    const rect = crtContainer.getBoundingClientRect();
    const relativeX = clientX - rect.left;
    const percentage = relativeX / rect.width;
    
    // Map percentages to logical width 64
    paddle.x = Math.round(percentage * 64 - paddle.width / 2);
    
    // Keep paddle within screen bounds
    if (paddle.x < 0) paddle.x = 0;
    if (paddle.x > 64 - paddle.width) paddle.x = 64 - paddle.width;

    const attachedBall = balls.find(b => b.attached);
    if (attachedBall && gameState === STATE_PLAYING) {
        attachedBall.x = paddle.x + Math.floor(paddle.width / 2) - 1;
    }
};

crtContainer.addEventListener('mousemove', (e) => handleMove(e.clientX));
crtContainer.addEventListener('touchmove', (e) => {
    if (e.touches.length > 0) {
        handleMove(e.touches[0].clientX);
        e.preventDefault(); // Stop mobile dragging gestures
    }
}, { passive: false });

crtContainer.addEventListener('click', () => {
    // Existing click handling
    if (gameState === STATE_START) {
        sounds.init();
        gameState = STATE_PLAYING;
        hideScreens();
        initGame(true);
    } else if (gameState === STATE_PLAYING && balls.some(b => b.attached)) {
        launchBall();
    } else if (gameState === STATE_GAMEOVER || gameState === STATE_STAGE3_END) {
        gameState = STATE_PLAYING;
        hideScreens();
        initGame(true);
    } else if (gameState === STATE_VICTORY) {
        // Advance to next level or loop levels
        currentLevelIndex = (currentLevelIndex + 1) % LEVELS.length;
        // Increase base speed slightly for next round to increase difficulty
        baseSpeed = Math.min(baseSpeed + 0.05, 1.0);
        gameState = STATE_PLAYING;
        hideScreens();
        initGame(false);
    }
});

// Secret level activation via Shift+9
document.addEventListener('keydown', (e) => {
    if (e.shiftKey && e.code === 'Digit9') {
        triggerSecretLevel();
    }
});

// UI Sound Controller Click
soundBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    sounds.muted = !sounds.muted;
    if (sounds.muted) {
        soundBtn.classList.add('muted');
        soundBtn.querySelector('.btn-label').textContent = 'MUTED';
        soundBtn.style.filter = 'grayscale(0.8)';
    } else {
        soundBtn.classList.remove('muted');
        soundBtn.querySelector('.btn-label').textContent = 'SOUND';
        soundBtn.style.filter = 'none';
        sounds.init();
        sounds.paddle(); // play bounce chime to verify
    }
});

// Reset Button Click
resetBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    sounds.init();
    gameState = STATE_START;
    showScreen(startScreen);
    initGame(true);
});

// Show specific overlay screens
function showScreen(screenEl) {
    hideScreens();
    screenEl.classList.add('active');
}

function hideScreens() {
    startScreen.classList.remove('active');
    gameOverScreen.classList.remove('active');
    victoryScreen.classList.remove('active');
    if (stage3Screen) stage3Screen.classList.remove('active');
    if (secretScreen) secretScreen.classList.remove('active');
}

// Update DOM elements for scores and stats
function updateUI() {
    scoreText.textContent = String(score).padStart(5, '0');
    highScoreText.textContent = String(highScore).padStart(5, '0');
    
    let hearts = '';
    for (let i = 0; i < lives; i++) {
        hearts += '❤';
    }
    if (hearts === '') hearts = '---';
    livesText.textContent = hearts;

    const speedPct = Math.round((currentSpeed / baseSpeed) * 100);
    speedText.textContent = `${speedPct}%`;
}

// Primary Physics Calculation
function updatePhysics() {
    // Move remaining bricks horizontally and bounce
    bricks.forEach(brick => {
        if (!brick.active) return;
        brick.x += brick.vx;
        if (brick.x + brick.w >= 64 && brick.vx > 0) {
            brick.x = 64 - brick.w;
            brick.vx = -brick.vx;
        } else if (brick.x <= 0 && brick.vx < 0) {
            brick.x = 0;
            brick.vx = -brick.vx;
        }
    });

    // Update falling reward ball
    if (rewardBall) {
        rewardBall.y += rewardBall.dy;
        
        // Paddle catch check
        if (rewardBall.y + rewardBall.h >= paddle.y && rewardBall.y <= paddle.y + paddle.height) {
            if (rewardBall.x + rewardBall.w >= paddle.x && rewardBall.x <= paddle.x + paddle.width) {
                score += 500;
                lives = Math.min(lives + 1, 5); // extra life (max 5)
                sounds.victory();
                spawnParticles(rewardBall.x + 1, rewardBall.y + 1, '#ffff00', 12);
                showFeedback("+500 & LIFE UP!", '#ffff00');
                triggerScreenFlash();
                rewardBall = null;
                updateUI();
            }
        }
        
        // Clear if offscreen
        if (rewardBall && rewardBall.y > 64) {
            rewardBall = null;
        }
    }

    // Update super drop
    if (superDrop) {
        superDrop.y += superDrop.dy;
        
        // Check collision with paddle
        if (superDrop.y + superDrop.h >= paddle.y && superDrop.y <= paddle.y + paddle.height) {
            if (superDrop.x + superDrop.w >= paddle.x && superDrop.x <= paddle.x + paddle.width) {
                makePaddleLonger();
                sounds.victory();
                spawnParticles(superDrop.x + 1, superDrop.y + 1, '#ff00ff', 12);
                showFeedback("SUPER PADDLE!", '#ff00ff');
                superDrop = null;
            }
        }
        
        // Clear if offscreen
        if (superDrop && superDrop.y > 64) {
            superDrop = null;
        }
    }

    if (gameState === STATE_START) {
        // Attract/Demo Mode: Automatic physics logic
        const ball = balls[0];
        if (!ball) return;
        ball.x += ball.dx;
        ball.y += ball.dy;

        // Simple bounce on boundaries
        if (ball.x < 0) { ball.x = 0; ball.dx = Math.abs(ball.dx); }
        if (ball.x > 62) { ball.x = 62; ball.dx = -Math.abs(ball.dx); }
        if (ball.y < 0) { ball.y = 0; ball.dy = Math.abs(ball.dy); }
        
        // Auto-paddle tracking disabled (demo mode)
        return;
    }

    if (gameState !== STATE_PLAYING) return;

    // Autoplay cheat disabled

    // Loop backward through balls array to safely remove balls when lost
    for (let bIndex = balls.length - 1; bIndex >= 0; bIndex--) {
        const ball = balls[bIndex];
        if (ball.attached) continue;

        // Sub-stepping mechanics: divides movements to prevent clipping at high speeds
        const speedMagnitude = Math.sqrt(ball.dx * ball.dx + ball.dy * ball.dy);
        const stepCount = Math.ceil(speedMagnitude / 0.4); // Max step of 0.4px

        let ballLost = false;

        for (let s = 0; s < stepCount; s++) {
            const stepDx = ball.dx / stepCount;
            const stepDy = ball.dy / stepCount;

            ball.x += stepDx;
            ball.y += stepDy;

            // 1. Boundary Screen Checks
            if (ball.x < 0) {
                ball.x = 0;
                ball.dx = Math.abs(ball.dx);
                sounds.wall();
            } else if (ball.x > 62) { // 64 - ball width 2
                ball.x = 62;
                ball.dx = -Math.abs(ball.dx);
                sounds.wall();
            }

            if (ball.y < 0) {
                ball.y = 0;
                ball.dy = Math.abs(ball.dy);
                sounds.wall();
            } else if (ball.y > 64) {
                ballLost = true;
                break; // Stop stepping for this ball
            }

            // 2. Paddle collision
            if (ball.dy > 0 && ball.y + 2 >= 59 && ball.y < 61) {
                if (ball.x + 2 >= paddle.x && ball.x <= paddle.x + paddle.width) {
                    // Determine hit position relative to center of the paddle
                    const paddleCenter = paddle.x + paddle.width / 2;
                    const ballCenter = ball.x + 1;
                    let relativeHit = (ballCenter - paddleCenter) / (paddle.width / 2);
                    relativeHit = Math.max(-0.85, Math.min(0.85, relativeHit));

                    const currentMag = Math.sqrt(ball.dx * ball.dx + ball.dy * ball.dy);
                    ball.dx = relativeHit * 0.85 * currentMag;
                    ball.dy = -Math.sqrt(Math.max(0.1, currentMag * currentMag - ball.dx * ball.dx));
                    
                    ball.y = 57; // Snap just above paddle
                    sounds.paddle();
                    
                    // Spawn fire shower falling down to make paddle shower
                    spawnFireShower(ball.x + 1, 58);
                    
                    // Spawn a super drop falling from the ceiling to make paddle longer
                    superDrop = {
                        x: Math.floor(Math.random() * 54) + 5,
                        y: 0,
                        dy: 0.5,
                        w: 2,
                        h: 2,
                        color: '#ff00ff'
                    };
                    
                    // Update trail right away
                    updateTrail(ball, ball.x, ball.y);
                    continue;
                }
            }

            // 3. Brick Grid collisions
            let hitRegistered = false;
            for (let i = 0; i < bricks.length; i++) {
                const brick = bricks[i];
                if (!brick.active) continue;

                // Box overlap check
                if (ball.x < brick.x + brick.w &&
                    ball.x + 2 > brick.x &&
                    ball.y < brick.y + brick.h &&
                    ball.y + 2 > brick.y) {

                    hitRegistered = true;
                    brick.hitsRemaining--;

                    if (brick.hitsRemaining <= 0) {
                        brick.active = false;
                        score += brick.score;
                        updateUI();
                        spawnParticles(brick.x + brick.w / 2, brick.y + brick.h / 2, brick.color, 8);
                        sounds.brick();
                        
                        // Check custom stage triggers
                        checkStageTriggers(brick);
                        
                        checkVictory();
                    } else {
                        spawnParticles(brick.x + brick.w / 2, brick.y + brick.h / 2, '#888888', 3);
                        sounds.crack();
                    }

                    // Increase speed by 5% on every brick hit
                    multiplySpeed(1.05);
                    triggerScreenShake();

                    // Compute bounding box penetration depth to reflect direction correctly
                    const overlapX = Math.min(ball.x + 2, brick.x + brick.w) - Math.max(ball.x, brick.x);
                    const overlapY = Math.min(ball.y + 2, brick.y + brick.h) - Math.max(ball.y, brick.y);

                    if (overlapX < overlapY) {
                        ball.dx = (ball.x + 1 < brick.x + brick.w / 2) ? -Math.abs(ball.dx) : Math.abs(ball.dx);
                        ball.x += (ball.dx > 0 ? overlapX : -overlapX);
                    } else {
                        ball.dy = (ball.y + 1 < brick.y + brick.h / 2) ? -Math.abs(ball.dy) : Math.abs(ball.dy);
                        ball.y += (ball.dy > 0 ? overlapY : -overlapY);
                    }
                    break; // Break inner loop so ball only breaks one block per sub-step
                }
            }

            if (hitRegistered) break; // Break out of sub-steps to process normal frame flow
        }

        if (ballLost) {
            balls.splice(bIndex, 1);
            if (balls.length === 0) {
                handleBallLost();
            }
        }
    }
}

// Record ball movement history for drawing retro neon trails
function updateTrail(ball, x, y) {
    if (!ball.trail) ball.trail = [];
    ball.trail.push({ x, y });
    if (ball.trail.length > maxTrailLength) {
        ball.trail.shift();
    }
}

// Master rendering function
function draw() {
    // 1. Reset canvas backdrop
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 64, 64);

    // Apply logical canvas displacement for screen shake
    ctx.save();
    if (shakeTimer > 0) {
        const sx = Math.floor(Math.random() * 3) - 1; // -1, 0, or 1 pixels
        const sy = Math.floor(Math.random() * 3) - 1;
        ctx.translate(sx, sy);
        shakeTimer--;
    }

    // 2. Draw bricks
    bricks.forEach(brick => {
        if (!brick.active) return;
        
        // Fill brick base color
        ctx.fillStyle = brick.color;
        ctx.fillRect(brick.x, brick.y, brick.w, brick.h);
        
        // Draw crisp dark separation borders
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1;
        ctx.strokeRect(brick.x, brick.y, brick.w, brick.h);

        // Render retro specular pixel shine
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(brick.x + 1, brick.y, 1, 1);

        // Render crack overlays on weakened bricks
        if (brick.hitsRemaining < brick.maxHits) {
            ctx.fillStyle = '#000000';
            ctx.fillRect(brick.x + 3, brick.y + 1, 1, 1); // Center dot
            if (brick.hitsRemaining === 1 && brick.maxHits > 2) {
                ctx.fillRect(brick.x + 2, brick.y, 1, 1); // Extra crack line
            }
        }
    });

    // 3. Draw paddle (glowing bar style)
    ctx.fillStyle = '#ff00ff'; // Neon Pink base
    ctx.fillRect(paddle.x, paddle.y, paddle.width, paddle.height);
    
    ctx.fillStyle = '#ffffff'; // White glow core
    ctx.fillRect(paddle.x + 2, paddle.y, paddle.width - 4, 1);
    
    ctx.fillStyle = '#00ffff'; // Neon cyan end caps
    ctx.fillRect(paddle.x, paddle.y, 1, 2);
    ctx.fillRect(paddle.x + paddle.width - 1, paddle.y, 1, 2);

    // 4. Draw ball and fading trails
    if (gameState === STATE_PLAYING || gameState === STATE_START) {
        balls.forEach(ball => {
            // Draw trailing elements
            for (let i = 0; i < ball.trail.length; i++) {
                const pt = ball.trail[i];
                const opacity = (i + 1) / (maxTrailLength + 1) * 0.45;
                ctx.fillStyle = `rgba(0, 255, 255, ${opacity})`;
                ctx.fillRect(Math.round(pt.x), Math.round(pt.y), 2, 2);
            }

            // Draw ball body (white core)
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(Math.round(ball.x), Math.round(ball.y), 2, 2);

            // Draw small dynamic action drop shadow behind ball direction
            const vectorX = ball.dx > 0 ? -1 : (ball.dx < 0 ? 1 : 0);
            const vectorY = ball.dy > 0 ? -1 : (ball.dy < 0 ? 1 : 0);
            ctx.fillStyle = '#ff00ff';
            ctx.fillRect(Math.round(ball.x) + vectorX, Math.round(ball.y) + vectorY, 1, 1);

            // Draw release visual guidelines
            if (ball.attached && gameState === STATE_PLAYING) {
                ctx.fillStyle = '#00ffff';
                ctx.fillRect(Math.round(ball.x), Math.round(ball.y) - 3, 2, 1);
                ctx.fillRect(Math.round(ball.x) - 1, Math.round(ball.y) - 2, 4, 1);
            }
        });
    }

    // Draw reward ball
    if (rewardBall && gameState === STATE_PLAYING) {
        ctx.fillStyle = rewardBall.color;
        ctx.fillStyle = rewardBall.color;
        ctx.fillRect(Math.round(rewardBall.x), Math.round(rewardBall.y), rewardBall.w, rewardBall.h);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(rewardBall.x) + 1, Math.round(rewardBall.y), 1, 1);
    }

    // Draw super drop
    if (superDrop && gameState === STATE_PLAYING) {
        ctx.fillStyle = superDrop.color;
        ctx.fillRect(Math.round(superDrop.x), Math.round(superDrop.y), superDrop.w, superDrop.h);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(superDrop.x) + 1, Math.round(superDrop.y), 1, 1);
    }

    // 5. Draw particle explosions
    updateParticles();
    particles.forEach(p => {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    });
    ctx.globalAlpha = 1.0; // Reset canvas context alpha

    ctx.restore();
}

// Master Loop Integration
function gameLoop() {
    updatePhysics();
    if (gameState === STATE_PLAYING) {
        balls.forEach(ball => {
            if (!ball.attached) {
                updateTrail(ball, ball.x, ball.y);
            }
        });
    }
    draw();
    requestAnimationFrame(gameLoop);
}

// Setup Attract/Demo screen starting velocities
function setupAttractMode() {
    gameState = STATE_START;
    initGame(true);
    
    if (balls.length > 0) {
        const b = balls[0];
        b.attached = false;
        b.x = 31;
        b.y = 35;
        b.dx = 0.35;
        b.dy = -0.45;
    }
}

// Floating feedback overlays on top of CRT Screen
function showFeedback(text, color = '#ffff00') {
    const popup = document.createElement('div');
    popup.className = 'reward-popup';
    popup.style.color = color;
    popup.style.textShadow = `0 0 3px ${color}`;
    popup.textContent = text;
    crtContainer.appendChild(popup);
    setTimeout(() => {
        popup.remove();
    }, 1500);
}

// Spawn falling fire shower over the paddle
function spawnFireShower(x, y) {
    const fireColors = ['#ff3300', '#ff6600', '#ffcc00', '#ff0000'];
    for (let i = 0; i < 15; i++) {
        particles.push({
            x: x + (Math.random() - 0.5) * 6,
            y: y - Math.random() * 4,
            vx: (Math.random() - 0.5) * 0.6,
            vy: 0.2 + Math.random() * 0.6, // downward gravity velocity
            color: fireColors[Math.floor(Math.random() * fireColors.length)],
            alpha: 1.0,
            life: 15 + Math.floor(Math.random() * 10)
        });
    }
}

// Make paddle longer temporarily
function makePaddleLonger() {
    paddle.width = 16;
    if (paddleTimer) {
        clearTimeout(paddleTimer);
    }
    paddleTimer = setTimeout(() => {
        paddle.width = 10;
        paddleTimer = null;
        showFeedback("NORMAL PADDLE", '#ff00ff');
    }, 8000);
}

// Stage triggers logic
function checkStageTriggers(destroyedBrick) {
    const activeBricksCount = bricks.filter(b => b.active).length;

    // Stage 1 Trigger: When player hits exactly 10 blocks remaining
    if (activeBricksCount === 10 && !stage1Triggered) {
        stage1Triggered = true;
        rewardBall = {
            x: destroyedBrick.x + destroyedBrick.w / 2 - 1,
            y: destroyedBrick.y + destroyedBrick.h,
            dy: 0.6,
            w: 2,
            h: 2,
            color: '#ffff00'
        };
        showFeedback("STAGE 1: BONUS BALL!", '#ffff00');
    }

    // Stage 2 Trigger: When player hits exactly 4 blocks remaining
    if (activeBricksCount === 4 && !stage2Triggered) {
        stage2Triggered = true;
        const newBalls = [];
        balls.forEach(b => {
            const speed = Math.sqrt(b.dx * b.dx + b.dy * b.dy) || currentSpeed;
            const angle1 = -Math.PI / 3;
            const angle2 = -Math.PI / 6;
            
            newBalls.push({
                x: b.x,
                y: b.y,
                dx: Math.sin(angle1) * speed,
                dy: -Math.abs(Math.cos(angle1) * speed),
                trail: [],
                attached: false
            });
            newBalls.push({
                x: b.x,
                y: b.y,
                dx: Math.sin(angle2) * speed,
                dy: -Math.abs(Math.cos(angle2) * speed),
                trail: [],
                attached: false
            });
        });
        if (newBalls.length > 0) {
            balls = newBalls;
        }
        sounds.speedUp();
        showFeedback("STAGE 2: SPLIT!", '#00ffff');
    }

    // Stage 3 Trigger: When player hits exactly 2 blocks remaining
    if (activeBricksCount === 2 && !stage3Triggered) {
        stage3Triggered = true;
        triggerStage3Ending();
    }
}

// Stage 3 massive visual effect and custom ending screen
function triggerStage3Ending() {
    // 1. Clear all bricks
    bricks.forEach(b => b.active = false);

    // 2. Remove all balls
    balls = [];

    // 3. Spawn a massive particle explosion from the center (32, 32)
    const colors = ['#ff00ff', '#00ffff', '#ffff00', '#ff0055', '#00ff66'];
    for (let i = 0; i < 120; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.4 + Math.random() * 1.6;
        const color = colors[Math.floor(Math.random() * colors.length)];
        particles.push({
            x: 32,
            y: 32,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            color: color,
            alpha: 1.0,
            life: 40 + Math.floor(Math.random() * 20)
        });
    }

    sounds.victory();
    triggerScreenFlash();
    triggerScreenShake();
    showFeedback("STAGE 3: THE END", '#ff00ff');

    setTimeout(() => {
        gameState = STATE_STAGE3_END;
        showScreen(stage3Screen);
        const endingScore = document.getElementById('endingScore');
        if (endingScore) {
            endingScore.textContent = String(score).padStart(5, '0');
        }
    }, 1800);
}

// Boot operations
setupAttractMode();
requestAnimationFrame(gameLoop);

// Developer cheat key to test triggers
window.addEventListener('keydown', (e) => {
    if (e.key === 'k' || e.key === 'K') {
        const activeBricks = bricks.filter(b => b.active);
        const firstActive = activeBricks[0];
        if (firstActive) {
            firstActive.hitsRemaining = 0;
            firstActive.active = false;
            score += firstActive.score;
            updateUI();
            spawnParticles(firstActive.x + firstActive.w / 2, firstActive.y + firstActive.h / 2, firstActive.color, 8);
            sounds.brick();
            checkStageTriggers(firstActive);
            checkVictory();
        }
    }
});


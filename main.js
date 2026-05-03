import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';

const video = document.getElementById('video');
const canvasCtx = document.getElementById('overlay').getContext('2d');
const overlayCanvas = document.getElementById('overlay');
const container = document.getElementById('scene-container');
const coordsUI = document.getElementById('coords');
const statusUI = document.getElementById('status');
const loadingUI = document.getElementById('loading');
const figureUI = document.getElementById('figure');
const figureColorUI = document.getElementById('figure-color');

const figures = [
    { name: 'CUBE', geometry: () => new THREE.BoxGeometry(1, 1, 1) },
    { name: 'SPHERE', geometry: () => new THREE.SphereGeometry(0.72, 32, 24) },
    { name: 'PYRAMID', geometry: () => new THREE.ConeGeometry(0.8, 1.2, 4) },
    { name: 'TORUS', geometry: () => new THREE.TorusGeometry(0.5, 0.18, 16, 48) }
];

const colors = [
    { name: 'BLUE', value: 0x0055ff, edge: 0x00ffff },
    { name: 'GREEN', value: 0x00ff66, edge: 0xccffcc },
    { name: 'MAGENTA', value: 0xff00cc, edge: 0xffccff },
    { name: 'GOLD', value: 0xffaa00, edge: 0xffff99 }
];


const state = {
    targetPos: new THREE.Vector3(0, 0, 0),
    targetScale: 1,
    initialized: false,
    figureIndex: 0,
    colorIndex: 0,
    previousOpenness: null,
    lastFigureChange: 0,
    neutralPalmSign: null,
    palmWasFlipped: false,
    lastColorChange: 0
};



const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 5;

const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
container.appendChild(renderer.domElement);


const geometry = figures[state.figureIndex].geometry();
const material = new THREE.MeshBasicMaterial({
    color: colors[state.colorIndex].value,
    transparent: true,
    opacity: 0.45
});
const cube = new THREE.Mesh(geometry, material);



const edges = new THREE.EdgesGeometry(geometry);
const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: colors[state.colorIndex].edge, linewidth: 2 }));
cube.add(line);

const glowMaterial = new THREE.MeshBasicMaterial({
    color: colors[state.colorIndex].value,
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    depthWrite: false
});
const glow = new THREE.Mesh(geometry.clone(), glowMaterial);
glow.scale.set(1.18, 1.18, 1.18);
cube.add(glow);
scene.add(cube);

function updateFigureUI() {
    figureUI.textContent = `FIGURE: ${figures[state.figureIndex].name}`;
    figureColorUI.textContent = `COLOR: ${colors[state.colorIndex].name}`;
    figureColorUI.style.color = `#${colors[state.colorIndex].value.toString(16).padStart(6, '0')}`;
}

function setFigure(index) {
    const nextGeometry = figures[index].geometry();

    cube.geometry.dispose();
    line.geometry.dispose();
    glow.geometry.dispose();

    cube.geometry = nextGeometry;
    line.geometry = new THREE.EdgesGeometry(nextGeometry);
    glow.geometry = nextGeometry.clone();

    updateFigureUI();
}

function setColor(index) {
    const color = colors[index];

    material.color.setHex(color.value);
    line.material.color.setHex(color.edge);
    glowMaterial.color.setHex(color.value);

    updateFigureUI();
}

updateFigureUI();



window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    overlayCanvas.width = window.innerWidth;
    overlayCanvas.height = window.innerHeight;
});

window.dispatchEvent(new Event('resize'));



function onResults(results) {
    if (!state.initialized) {
        loadingUI.style.display = 'none';
        statusUI.innerHTML = 'SYSTEM STATUS: <span style="color: #00ff00;">TRACKING</span>';
        state.initialized = true;
    }



    canvasCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);

    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        const landmarks = results.multiHandLandmarks[0];
    
        let minX = 1, minY = 1, maxX = 0, maxY = 0;
        landmarks.forEach(lm => {
            minX = Math.min(minX, lm.x);
            minY = Math.min(minY, lm.y);
            maxX = Math.max(maxX, lm.x);
            maxY = Math.max(maxY, lm.y);
        });

        canvasCtx.strokeStyle = '#00ffff';
        canvasCtx.lineWidth = 2;
        canvasCtx.strokeRect(
            minX * overlayCanvas.width, 
            minY * overlayCanvas.height, 
            (maxX - minX) * overlayCanvas.width, 
            (maxY - minY) * overlayCanvas.height
        );

        const indexTip = landmarks[8];

        const vFov = camera.fov * Math.PI / 180;
        const planeHeight = 2 * Math.tan(vFov / 2) * camera.position.z;
        const planeWidth = planeHeight * camera.aspect;

        state.targetPos.x = (0.5 - indexTip.x) * planeWidth; 
        state.targetPos.y = -(indexTip.y - 0.5) * planeHeight;
        const thumbTip = landmarks[4];
        const dist = Math.hypot(thumbTip.x - indexTip.x, thumbTip.y - indexTip.y);

        state.targetScale = Math.max(0.3, dist * 10);
        coordsUI.textContent = `X: ${state.targetPos.x.toFixed(2)} | Y: ${state.targetPos.y.toFixed(2)} | Z: ${(dist).toFixed(3)}`;

        const now = performance.now();
        const wrist = landmarks[0];
        const palmSize = Math.hypot(landmarks[9].x - wrist.x, landmarks[9].y - wrist.y) || 0.001;
        const fingerTips = [4, 8, 12, 16, 20];
        const openness = fingerTips.reduce((sum, index) => {
            const tip = landmarks[index];
            return sum + Math.hypot(tip.x - wrist.x, tip.y - wrist.y);
        }, 0) / fingerTips.length / palmSize;

        if (
            state.previousOpenness !== null &&
            openness - state.previousOpenness > 0.15 && 
            now - state.lastFigureChange > 900
        ) {
            state.figureIndex = (state.figureIndex + 1) % figures.length;
            state.lastFigureChange = now;
            setFigure(state.figureIndex);
        }
        state.previousOpenness = openness;

        const indexBase = landmarks[5];
        const pinkyBase = landmarks[17];
        const palmCrossZ =
            (indexBase.x - wrist.x) * (pinkyBase.y - wrist.y) -
            (indexBase.y - wrist.y) * (pinkyBase.x - wrist.x);
        const palmSign = Math.sign(palmCrossZ);

        if (palmSign !== 0) {
            if (state.neutralPalmSign === null) {
                state.neutralPalmSign = palmSign;
            } else if (palmSign !== state.neutralPalmSign) {
                state.palmWasFlipped = true;
            } else if (state.palmWasFlipped && now - state.lastColorChange > 900) {
                state.colorIndex = (state.colorIndex + 1) % colors.length;
                state.lastColorChange = now;
                state.palmWasFlipped = false;
                setColor(state.colorIndex);
            }
        }

    }

}



const hands = new Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
});

hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 1,
    minDetectionConfidence: 0.7,
    minTrackingConfidence: 0.7
});

hands.onResults(onResults);
const cameraUtils = new Camera(video, {
    onFrame: async () => {
        await hands.send({ image: video });
    },
    width: 1280,
    height: 720
});
cameraUtils.start();

function animate() {
    requestAnimationFrame(animate);

    cube.position.lerp(state.targetPos, 0.15);

    const currentScale = cube.scale.x;
    const newScale = THREE.MathUtils.lerp(currentScale, state.targetScale, 0.15);
    cube.scale.set(newScale, newScale, newScale);

    cube.rotation.x += 0.005;
    cube.rotation.y += 0.01;
    renderer.render(scene, camera);
}
animate();

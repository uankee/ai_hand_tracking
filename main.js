import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';

const video = document.getElementById('video');
const canvasCtx = document.getElementById('overlay').getContext('2d');
const overlayCanvas = document.getElementById('overlay');
const container = document.getElementById('scene-container');
const coordsUI = document.getElementById('coords');
const statusUI = document.getElementById('status');
const loadingUI = document.getElementById('loading');



const state = {
    targetPos: new THREE.Vector3(0, 0, 0),
    targetScale: 1,
    initialized: false
};



const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 5;

const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
container.appendChild(renderer.domElement);


const grid = new THREE.GridHelper(20, 20, 0x00ffff, 0x004488);
grid.position.y = -2;
scene.add(grid);


const geometry = new THREE.BoxGeometry(1, 1, 1);
const material = new THREE.MeshBasicMaterial({ color: 0x0055ff, transparent: true, opacity: 0.3 });
const cube = new THREE.Mesh(geometry, material);



const edges = new THREE.EdgesGeometry(geometry);
const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x00ffff, linewidth: 2 }));
cube.add(line);
scene.add(cube);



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
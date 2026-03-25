const API_URL = 'http://127.0.0.1:5000/api';
let allStores = [];
let routeData = null;

// Scale factors for canvas
const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 600;

document.addEventListener('DOMContentLoaded', () => {
    fetchStores();

    document.getElementById('route-form').addEventListener('submit', (e) => {
        e.preventDefault();
        calculateRoute();
    });
});

async function fetchStores() {
    try {
        const res = await fetch(`${API_URL}/stores`);
        const data = await res.json();
        allStores = data.stores;
        renderStoreCheckboxes(allStores);
        drawBaseMap(allStores);
    } catch (err) {
        console.error("Failed to fetch stores:", err);
    }
}

function renderStoreCheckboxes(stores) {
    const container = document.getElementById('stores-container');
    container.innerHTML = '';
    
    // Grouping by category
    const grouped = {};
    stores.forEach(s => {
        if(!grouped[s.category]) grouped[s.category] = [];
        grouped[s.category].push(s);
    });

    Object.keys(grouped).forEach(category => {
        const catStores = grouped[category];
        catStores.forEach(store => {
            const label = document.createElement('label');
            label.className = 'store-checkbox';
            
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.value = store.name;
            
            const span = document.createElement('span');
            span.textContent = store.name;
            
            label.appendChild(cb);
            label.appendChild(span);
            container.appendChild(label);
        });
    });
}

async function calculateRoute() {
    const btn = document.getElementById('btn-optimize');
    btn.innerHTML = '<span>Calculating...</span><div class="btn-glow"></div>';
    
    // Gather selected items
    const checkboxes = document.querySelectorAll('.store-checkbox input:checked');
    const items = Array.from(checkboxes).map(cb => cb.value);
    
    if (items.length === 0) {
        alert("Please select at least one store.");
        btn.innerHTML = '<span>Generate Route</span><div class="btn-glow"></div>';
        return;
    }
    
    const algorithm = document.getElementById('algorithm').value;
    const optimizeFor = document.getElementById('optimize_for').value;
    
    try {
        const res = await fetch(`${API_URL}/optimize-route`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items, algorithm, optimize_for: optimizeFor })
        });
        
        if (!res.ok) throw new Error("API error");
        
        const data = await res.json();
        routeData = data;
        
        updateResultsPanel(data);
        drawAnimatedRoute(data.ordered_stores);
    } catch (err) {
        console.error(err);
        alert("Failed to calculate route. Ensure the backend is running on port 5000.");
    } finally {
        btn.innerHTML = '<span>Generate Route</span><div class="btn-glow"></div>';
    }
}

function updateResultsPanel(data) {
    const panel = document.getElementById('route-results');
    panel.classList.remove('hidden');
    
    document.getElementById('res-distance').textContent = data.total_distance;
    document.getElementById('res-time').textContent = Math.round(data.total_time);
    
    const stepsContainer = document.getElementById('route-steps');
    stepsContainer.innerHTML = '';
    
    data.ordered_stores.forEach((store, idx) => {
        const div = document.createElement('div');
        div.className = 'route-step';
        div.innerHTML = `
            <div class="step-num">${idx === 0 ? 'S' : idx}</div>
            <div style="display:flex; flex-direction:column; justify-content:center;">
                <div style="font-weight: 600; font-size: 0.95rem;">${store.name || "Mall Entrance"}</div>
                ${store.category ? `<div style="font-size: 0.75rem; color: var(--text-muted); text-transform: capitalize;">${store.category} &nbsp;•&nbsp; Crowd: ${Math.round(store.crowd_level * 100)}%</div>` : ''}
            </div>
        `;
        stepsContainer.appendChild(div);
    });
}

function getCanvasScale(stores) {
    let maxX = 50, maxY = 50;
    stores.forEach(s => {
        if (s.x > maxX) maxX = s.x;
        if (s.y > maxY) maxY = s.y;
    });
    // Add padding to keep away from edges
    maxX += 40; maxY += 40;
    let minX = 0, minY = 0; // Assuming origin is 0,0
    
    const scaleX = CANVAS_WIDTH / maxX;
    const scaleY = CANVAS_HEIGHT / maxY;
    return { scaleX, scaleY };
}

function mapCoordinates(x, y, scaleX, scaleY) {
    // Offset by 20 to act as padding for the origin
    return {
        cx: (x + 20) * scaleX,
        cy: CANVAS_HEIGHT - ((y + 20) * scaleY)
    };
}

function drawBaseMap(stores) {
    const canvas = document.getElementById('mall-map');
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    
    const { scaleX, scaleY } = getCanvasScale(stores);
    
    // Draw subtle grid background
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for(let i=0; i<CANVAS_WIDTH; i+=50) { ctx.beginPath(); ctx.moveTo(i,0); ctx.lineTo(i,CANVAS_HEIGHT); ctx.stroke(); }
    for(let i=0; i<CANVAS_HEIGHT; i+=50) { ctx.beginPath(); ctx.moveTo(0,i); ctx.lineTo(CANVAS_WIDTH,i); ctx.stroke(); }

    // Entrance point (0,0)
    const {cx: ex, cy: ey} = mapCoordinates(0, 0, scaleX, scaleY);
    ctx.beginPath();
    ctx.arc(ex, ey, 6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.3)';
    ctx.fill();
    ctx.fillStyle = 'rgba(16, 185, 129, 0.6)';
    ctx.font = '10px Inter';
    ctx.fillText("Entrance", ex - 20, ey - 10);

    // Draw all stores as subtle dots
    stores.forEach(store => {
        const {cx, cy} = mapCoordinates(store.x, store.y, scaleX, scaleY);
        
        ctx.beginPath();
        ctx.arc(cx, cy, 6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.fill();
        
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.font = '11px Inter';
        ctx.fillText(store.name, cx - 15, cy - 12);
    });
}

function drawGrid(ctx) {
    // just re-used in animation
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for(let i=0; i<CANVAS_WIDTH; i+=50) { ctx.beginPath(); ctx.moveTo(i,0); ctx.lineTo(i,CANVAS_HEIGHT); ctx.stroke(); }
    for(let i=0; i<CANVAS_HEIGHT; i+=50) { ctx.beginPath(); ctx.moveTo(0,i); ctx.lineTo(CANVAS_WIDTH,i); ctx.stroke(); }
}

async function drawAnimatedRoute(orderedStores) {
    const canvas = document.getElementById('mall-map');
    const ctx = canvas.getContext('2d');
    
    // Redraw base map to clear previous routes
    drawBaseMap(allStores);
    
    const { scaleX, scaleY } = getCanvasScale(allStores.concat(orderedStores));
    
    // Draw lines step by step
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    
    for (let i = 0; i < orderedStores.length - 1; i++) {
        const p1 = orderedStores[i];
        const p2 = orderedStores[i+1];
        
        const c1 = mapCoordinates(p1.x, p1.y, scaleX, scaleY);
        const c2 = mapCoordinates(p2.x, p2.y, scaleX, scaleY);
        
        ctx.strokeStyle = '#8b5cf6'; // neon primary
        ctx.setLineDash([5, 10]);
        
        await animateLine(ctx, c1.cx, c1.cy, c2.cx, c2.cy, 600); // 600ms per segment
    }
    
    ctx.setLineDash([]);
    
    // Draw glowing nodes for selected route
    orderedStores.forEach((point, idx) => {
        const c = mapCoordinates(point.x, point.y, scaleX, scaleY);
        
        // Glow
        ctx.save();
        ctx.beginPath();
        ctx.arc(c.cx, c.cy, 10, 0, Math.PI * 2);
        
        let color = '#06b6d4'; // default neon secondary
        if(idx === 0) color = '#10b981'; // start
        else if (idx === orderedStores.length - 1) color = '#ef4444'; // end
        
        ctx.fillStyle = color;
        ctx.shadowBlur = 15;
        ctx.shadowColor = color;
        ctx.fill();
        ctx.restore();
        
        // Inner dot
        ctx.beginPath();
        ctx.arc(c.cx, c.cy, 4, 0, Math.PI*2);
        ctx.fillStyle = '#fff';
        ctx.fill();

        // Text
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px Inter';
        ctx.fillText(idx === 0 ? "Start" : idx, c.cx + 12, c.cy + 12);
    });
}

function animateLine(ctx, x1, y1, x2, y2, duration) {
    return new Promise(resolve => {
        let start = null;
        function step(timestamp) {
            if (!start) start = timestamp;
            const progress = Math.min((timestamp - start) / duration, 1);
            
            const currentX = x1 + (x2 - x1) * progress;
            const currentY = y1 + (y2 - y1) * progress;
            
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(currentX, currentY);
            ctx.stroke();
            
            if (progress < 1) {
                window.requestAnimationFrame(step);
            } else {
                resolve();
            }
        }
        window.requestAnimationFrame(step);
    });
}

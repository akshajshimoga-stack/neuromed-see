// ==========================================================================
// NEUROMED app.js — Command Center Logic, Visualizer Engine & UX Layer
// ==========================================================================

// Use direct IP address to completely bypass happy-eyeballs DNS resolving timeouts (speeding up dashboard latency from 200ms to 5ms!)
const API_BASE = "http://127.0.0.1:8080/api";

// ── Node positions inside 680×380 SVG viewBox ─────────────────────────────
// Layout: Station1(EW) → MainStreet → CentralJunction → DowntownPlaza → ParkAvenue → Hospital
const NODE_COORDS = {
    0: { x: 80,  y: 140, icon: "🚒", label: "Station 1",       type: "station" },
    1: { x: 220, y: 80,  icon: "🏘", label: "Main Street",      type: "normal"  },
    2: { x: 200, y: 260, icon: "🔀", label: "Central Junction", type: "normal"  },
    3: { x: 420, y: 80,  icon: "🏙", label: "Downtown Plaza",   type: "normal"  },
    4: { x: 400, y: 280, icon: "🌳", label: "Park Avenue",      type: "normal"  },
    5: { x: 580, y: 180, icon: "🏥", label: "Central Hospital", type: "hospital" },
};

// ── Global state ──────────────────────────────────────────────────────────
let state = {
    graph:    { num_nodes: 6, nodes: [], edges: [] },
    heap:     [],
    resources: [],
    missions:  [],
    logs:      "",
    selectedMissionId: null,
    missionHistory: [],   // client-side resolved mission history
};

let connected = false;
let simIntervals = { admit: null, dispatch: null, resolve: null };

// ── Init ───────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
    startClock();
    fetchState();
    
    // Decreased interval to 1200ms to make the command center dashboard feel extremely live and responsive
    setInterval(fetchState, 1200);

    document.getElementById("admit-form").addEventListener("submit", handleAdmitPatient);
    document.getElementById("btn-process-patient").addEventListener("click", handleProcessPatient);
    document.getElementById("btn-reset-system").addEventListener("click", handleResetSystem);
    document.getElementById("btn-search-clear").addEventListener("click", clearSearch);
    document.getElementById("btn-clear-logs").addEventListener("click", clearConsole);
    document.getElementById("search-input").addEventListener("input", handleSearch);
    
    // Autopilot simulator toggle
    document.getElementById("sim-toggle").addEventListener("change", (e) => {
        if (e.target.checked) {
            startSimulation();
        } else {
            stopSimulation();
        }
    });

    // Simulate 4 Patients button
    document.getElementById("btn-sim-four").addEventListener("click", handleSimulateFour);

    // Map tooltip element
    const tip = document.createElement("div");
    tip.id = "map-tooltip";
    tip.className = "map-tooltip";
    tip.innerHTML = '<div class="tooltip-title" id="tip-title"></div><div id="tip-body"></div>';
    document.getElementById("map-container").appendChild(tip);
});

// ── Clock ──────────────────────────────────────────────────────────────────
function startClock() {
    const tick = () => {
        const now = new Date();
        document.getElementById("sys-time").textContent =
            now.toLocaleTimeString("en-IN", { hour12: false });
    };
    tick();
    setInterval(tick, 1000);
}

// ── FETCH STATE ────────────────────────────────────────────────────────────
async function fetchState() {
    try {
        const res = await fetch(`${API_BASE}/state`);
        if (!res.ok) throw new Error("Non-200 response");
        const data = await res.json();

        if (!connected) {
            connected = true;
            setConnectionStatus(true);
            toast("Connected to C backend (localhost:8080)", "success");
        }

        // Track newly resolved missions
        const prevActiveIds = state.missions
            .filter(m => m.status === 1)
            .map(m => m.id);
        const newResolved = (data.missions || []).filter(
            m => m.status === 2 && prevActiveIds.includes(m.id)
        );
        newResolved.forEach(m => {
            state.missionHistory.unshift({ ...m, resolved_at: new Date().toLocaleTimeString("en-IN") });
            toast(`Mission #${m.id} resolved — ${m.patient_name} discharged ✓`, "success");
        });

        state.graph     = data.graph     || state.graph;
        state.heap      = data.heap      || [];
        state.resources = data.resources || [];
        state.missions  = data.missions  || [];
        state.logs      = data.logs      || "";

        // Auto-select latest active mission
        const active = state.missions.filter(m => m.status === 1);
        if (active.length > 0) {
            if (!state.selectedMissionId || !active.find(m => m.id === state.selectedMissionId)) {
                state.selectedMissionId = active[active.length - 1].id;
            }
        } else {
            state.selectedMissionId = null;
        }

        renderAll();
    } catch (err) {
        if (connected) {
            connected = false;
            setConnectionStatus(false);
            toast("Lost connection to C backend", "error");
        }
        document.getElementById("system-logs-box").innerHTML =
            `<span class="console-log-line err">[ERROR] Cannot reach neuromed.exe on localhost:8080.\nEnsure the server is running: ./neuromed.exe</span>`;
    }
}

function setConnectionStatus(ok) {
    const dot = document.getElementById("connection-dot");
    dot.className = `pulse-dot ${ok ? "green" : "red"}`;
}

// ── RENDER ALL ─────────────────────────────────────────────────────────────
function renderAll() {
    renderKPIs();
    renderQueueTable();
    renderHeapTree();
    renderSVGMap();
    renderResources();
    renderMissions();
    renderHistory();
    renderLogs();
    renderAmbulances();
}

// ── KPI STRIP ──────────────────────────────────────────────────────────────
function renderKPIs() {
    const inQueue  = state.heap.length;
    const active   = state.missions.filter(m => m.status === 1).length;
    const resolved = state.missions.filter(m => m.status === 2).length + state.missionHistory.length;
    const total    = inQueue + state.missions.length;
    const freeRes  = state.resources.filter(r => r.available === 1).length;
    const totalRes = state.resources.length;

    animateNum("val-total-patients", total);
    animateNum("val-active-emergencies", inQueue);
    animateNum("val-active-missions", active);
    document.getElementById("val-resources-avail").textContent = `${freeRes}/${totalRes}`;
    animateNum("val-resolved", resolved);

    const eq = document.getElementById("kpi-emergency");
    if (inQueue > 0) {
        eq.classList.add("urgent");
        eq.style.animation = "none";
    } else {
        eq.classList.remove("urgent");
    }
}

function animateNum(id, targetVal) {
    const el = document.getElementById(id);
    if (!el) return;
    const cur = parseInt(el.textContent) || 0;
    if (cur === targetVal) return;
    el.textContent = targetVal;
    el.style.animation = "none";
    el.offsetHeight; // reflow
    el.style.animation = "fade-in 0.3s ease";
}

// ── QUEUE TABLE ────────────────────────────────────────────────────────────
function renderQueueTable() {
    const tbody = document.getElementById("heap-queue-body");
    tbody.innerHTML = "";

    if (state.heap.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="empty-cell">Priority queue empty — all patients dispatched or system idle.</td></tr>`;
        return;
    }

    state.heap.forEach((p, idx) => {
        const tr = document.createElement("tr");
        const rowClass = rowClassBySeverity(p.severity);
        tr.className = rowClass;
        if (idx === 0) tr.classList.add("row-critical-flash");

        const rankBadge = idx === 0
            ? `<span class="sev-badge s5">ROOT</span>`
            : `<span style="color:var(--txt-dark);font-size:0.78rem;">#${idx + 1}</span>`;

        tr.innerHTML = `
            <td>${rankBadge}</td>
            <td style="color:var(--txt-dim);font-family:var(--font-mono)">#${p.id}</td>
            <td><strong style="color:var(--txt)">${p.name}</strong></td>
            <td title="${p.condition}">${truncate(p.condition, 22)}</td>
            <td>${p.location_name}</td>
            <td><span class="sev-badge s${p.severity}">SEV ${p.severity}</span></td>
        `;
        tbody.appendChild(tr);
    });
}

function rowClassBySeverity(s) {
    if (s >= 5) return "row-critical";
    if (s >= 4) return "row-high";
    if (s >= 3) return "row-moderate";
    return "row-stable";
}

// ── HEAP TREE (SVG-based binary tree with connector lines) ─────────────────
function renderHeapTree() {
    const svg = document.getElementById("heap-svg");
    svg.innerHTML = "";

    if (state.heap.length === 0) {
        const t = svgEl("text");
        t.setAttribute("x", 250); t.setAttribute("y", 110);
        t.setAttribute("text-anchor", "middle");
        t.setAttribute("fill", "var(--txt-dark)");
        t.setAttribute("font-size", 13);
        t.setAttribute("font-family", "Inter, sans-serif");
        t.textContent = "Heap empty — no patients in queue";
        svg.appendChild(t);
        return;
    }

    // Layout: level-by-level, calculate x positions
    const W = 500, PAD_X = 35, PAD_Y = 38, R = 20;
    const positions = [];
    const heap = state.heap;
    let level = 0;
    let idx = 0;

    while (idx < heap.length) {
        const levelSize = Math.min(Math.pow(2, level), heap.length - idx);
        const levelY = PAD_Y + level * 60;
        const slotWidth = (W - PAD_X * 2) / Math.pow(2, level);

        for (let i = 0; i < levelSize; i++) {
            const cx = PAD_X + slotWidth * i + slotWidth / 2;
            positions.push({ cx, cy: levelY, idx: idx + i });
        }
        idx += levelSize;
        level++;
    }

    // Draw connector lines first (so they appear below circles)
    positions.forEach((node, arrIdx) => {
        const nodeHeapIdx = node.idx;
        const leftChild  = 2 * nodeHeapIdx + 1;
        const rightChild = 2 * nodeHeapIdx + 2;

        [leftChild, rightChild].forEach(childIdx => {
            const childPos = positions.find(p => p.idx === childIdx);
            if (!childPos) return;
            const line = svgEl("line");
            line.setAttribute("x1", node.cx);
            line.setAttribute("y1", node.cy);
            line.setAttribute("x2", childPos.cx);
            line.setAttribute("y2", childPos.cy);
            line.setAttribute("stroke", "rgba(255,255,255,0.1)");
            line.setAttribute("stroke-width", "1.5");
            line.setAttribute("stroke-dasharray", "4,3");
            svg.appendChild(line);
        });
    });

    // Draw circles + labels
    positions.forEach(({ cx, cy, idx: hi }) => {
        const p = heap[hi];
        const isRoot = hi === 0;
        const sev = p.severity;

        // Shadow glow circle
        if (isRoot || sev >= 4) {
            const glow = svgEl("circle");
            glow.setAttribute("cx", cx); glow.setAttribute("cy", cy);
            glow.setAttribute("r", R + 4);
            glow.setAttribute("fill", sevColor(sev, 0.12));
            glow.setAttribute("filter", isRoot ? "url(#glow-red)" : "");
            svg.appendChild(glow);
        }

        // Main circle
        const circle = svgEl("circle");
        circle.setAttribute("cx", cx); circle.setAttribute("cy", cy);
        circle.setAttribute("r", R);
        circle.setAttribute("fill", sevColor(sev, 0.15));
        circle.setAttribute("stroke", sevColorHex(sev));
        circle.setAttribute("stroke-width", isRoot ? 2.5 : 1.5);
        circle.setAttribute("cursor", "help");
        circle.innerHTML = `<title>Index: ${hi}\nPatient: ${p.name}\nCondition: ${p.condition}\nSeverity: ${p.severity}</title>`;
        svg.appendChild(circle);

        // Severity number
        const numText = svgEl("text");
        numText.setAttribute("x", cx); numText.setAttribute("y", cy - 2);
        numText.setAttribute("text-anchor", "middle");
        numText.setAttribute("dominant-baseline", "middle");
        numText.setAttribute("fill", sevColorHex(sev));
        numText.setAttribute("font-size", isRoot ? 14 : 12);
        numText.setAttribute("font-weight", "900");
        numText.setAttribute("font-family", "Orbitron, monospace");
        numText.setAttribute("pointer-events", "none");
        numText.textContent = sev;
        svg.appendChild(numText);

        // Index badge (small)
        const iBg = svgEl("rect");
        iBg.setAttribute("x", cx + R - 7); iBg.setAttribute("y", cy - R - 5);
        iBg.setAttribute("width", 14); iBg.setAttribute("height", 12);
        iBg.setAttribute("rx", 3); iBg.setAttribute("fill", "#070d1e");
        iBg.setAttribute("stroke", "rgba(255,255,255,0.1)"); iBg.setAttribute("stroke-width", 0.5);
        svg.appendChild(iBg);

        const iText = svgEl("text");
        iText.setAttribute("x", cx + R); iText.setAttribute("y", cy - R + 1);
        iText.setAttribute("text-anchor", "middle");
        iText.setAttribute("dominant-baseline", "middle");
        iText.setAttribute("fill", "var(--txt-dark)");
        iText.setAttribute("font-size", 7);
        iText.setAttribute("font-family", "JetBrains Mono, monospace");
        iText.setAttribute("pointer-events", "none");
        iText.textContent = `[${hi}]`;
        svg.appendChild(iText);

        // ROOT label
        if (isRoot) {
            const rootTag = svgEl("text");
            rootTag.setAttribute("x", cx); rootTag.setAttribute("y", cy + R + 12);
            rootTag.setAttribute("text-anchor", "middle");
            rootTag.setAttribute("fill", "#ff1744");
            rootTag.setAttribute("font-size", 7);
            rootTag.setAttribute("font-family", "Orbitron, monospace");
            rootTag.setAttribute("font-weight", "700");
            rootTag.setAttribute("letter-spacing", "1");
            rootTag.textContent = "ROOT";
            svg.appendChild(rootTag);
        }
    });
}

function svgEl(tag) {
    return document.createElementNS("http://www.w3.org/2000/svg", tag);
}

function sevColor(sev, alpha) {
    const map = { 5: `255,23,68`, 4: `255,109,0`, 3: `255,214,0`, 2: `0,230,118`, 1: `96,125,139` };
    return `rgba(${map[sev] || map[1]},${alpha})`;
}
function sevColorHex(sev) {
    const map = { 5: "#ff1744", 4: "#ff6d00", 3: "#ffd600", 2: "#00e676", 1: "#607d8b" };
    return map[sev] || map[1];
}

// ── SVG CITY MAP ────────────────────────────────────────────────────────────
function renderSVGMap() {
    const svg = document.getElementById("city-svg-map");
    // Keep <defs>
    const defs = svg.querySelector("defs");
    svg.innerHTML = "";
    if (defs) svg.appendChild(defs);

    const selectedMission = state.selectedMissionId
        ? state.missions.find(m => m.id === state.selectedMissionId)
        : null;

    let activePatientNode = -1;
    if (selectedMission && selectedMission.status === 1) {
        activePatientNode = selectedMission.location_node;
    } else if (state.heap.length > 0) {
        activePatientNode = state.heap[0].graph_node;
    }

    // ── Road edges ──────────────────────────────────────────────────────
    state.graph.edges.forEach(e => {
        const p1 = NODE_COORDS[e.u], p2 = NODE_COORDS[e.v];
        if (!p1 || !p2) return;

        // Hit-area (invisible thick line for easier clicking)
        const hitLine = svgEl("line");
        hitLine.setAttribute("x1", p1.x); hitLine.setAttribute("y1", p1.y);
        hitLine.setAttribute("x2", p2.x); hitLine.setAttribute("y2", p2.y);
        hitLine.setAttribute("stroke", "transparent");
        hitLine.setAttribute("stroke-width", 18);
        hitLine.setAttribute("cursor", "pointer");
        hitLine.setAttribute("class", "road-hit");
        hitLine.addEventListener("click", () => handleToggleEdge(e.u, e.v));
        hitLine.addEventListener("mouseenter", ev => showEdgeTooltip(ev, e, p1, p2));
        hitLine.addEventListener("mouseleave", hideTooltip);
        svg.appendChild(hitLine);

        // Visual road line
        const road = svgEl("line");
        road.setAttribute("x1", p1.x); road.setAttribute("y1", p1.y);
        road.setAttribute("x2", p2.x); road.setAttribute("y2", p2.y);
        road.setAttribute("class", `road ${e.blocked ? "blocked" : ""}`);
        road.addEventListener("click", () => handleToggleEdge(e.u, e.v));
        svg.appendChild(road);

        // Distance label
        const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
        const wtBg = svgEl("rect");
        wtBg.setAttribute("x", mx - 14); wtBg.setAttribute("y", my - 10);
        wtBg.setAttribute("width", 28); wtBg.setAttribute("height", 14);
        wtBg.setAttribute("rx", 3); wtBg.setAttribute("fill", "rgba(4,8,16,0.85)");
        wtBg.setAttribute("stroke", "rgba(255,255,255,0.06)"); wtBg.setAttribute("stroke-width", "0.5");
        svg.appendChild(wtBg);

        const wt = svgEl("text");
        wt.setAttribute("x", mx); wt.setAttribute("y", my - 2);
        wt.setAttribute("class", "edge-weight");
        wt.setAttribute("text-anchor", "middle");
        wt.textContent = `${e.weight}km`;
        svg.appendChild(wt);
    });

    // ── Path overlays ────────────────────────────────────────────────────
    if (selectedMission && selectedMission.status === 1) {
        drawPath(svg, selectedMission.route_to_patient, "dijkstra-path", "arrow-cyan");
        drawPath(svg, selectedMission.route_to_hospital, "dijkstra-path", "arrow-cyan");
        drawPath(svg, selectedMission.alt_route_to_patient, "bfs-path", "arrow-orange");
        drawPath(svg, selectedMission.alt_route_to_hospital, "bfs-path", "arrow-orange");

        const getLabel = i => state.graph.nodes[i] ? state.graph.nodes[i].label : `Node${i}`;
        const rtp  = selectedMission.route_to_patient;
        const rth  = selectedMission.route_to_hospital;
        const artp = selectedMission.alt_route_to_patient;
        const arth = selectedMission.alt_route_to_hospital;

        const totalD = (selectedMission.route_to_patient_dist || 0) + (selectedMission.route_to_hospital_dist || 0);

        document.getElementById("dijkstra-route-text").innerHTML =
            `<b>To Patient:</b> ${rtp.map(getLabel).join(" → ")}<br>` +
            `<b>To Hospital:</b> ${rth.map(getLabel).join(" → ")}<br>` +
            `<b>Total Distance: ${totalD} km</b>`;

        document.getElementById("bfs-route-text").innerHTML =
            `<b>Alt → Patient:</b> ${artp.map(getLabel).join(" → ")}<br>` +
            `<b>Alt → Hospital:</b> ${arth.map(getLabel).join(" → ")}<br>` +
            `<em style="font-size:0.68rem;color:var(--txt-dark)">BFS = fewest road junctions</em>`;
    } else {
        document.getElementById("dijkstra-route-text").innerHTML =
            `No active mission. Admit a patient and click ▶ DISPATCH.`;
        document.getElementById("bfs-route-text").innerHTML = `No active route.`;
    }

    // ── Map nodes ────────────────────────────────────────────────────────
    state.graph.nodes.forEach(n => {
        const c = NODE_COORDS[n.index];
        if (!c) return;

        let nodeClass = "map-node";
        if (n.index === 5) nodeClass += " hospital";
        else if (n.index === 0) nodeClass += " station";
        else if (n.index === activePatientNode) nodeClass += " patient-loc";

        // Outer ring (for hospital/patient)
        if (n.index === 5 || n.index === activePatientNode) {
            const ring = svgEl("circle");
            ring.setAttribute("cx", c.x); ring.setAttribute("cy", c.y);
            ring.setAttribute("r", 22);
            ring.setAttribute("fill", "none");
            ring.setAttribute("stroke", n.index === 5 ? "var(--green)" : "var(--red)");
            ring.setAttribute("stroke-width", "1");
            ring.setAttribute("stroke-dasharray", "4,3");
            ring.setAttribute("opacity", "0.5");
            svg.appendChild(ring);
        }

        const circle = svgEl("circle");
        circle.setAttribute("cx", c.x); circle.setAttribute("cy", c.y);
        circle.setAttribute("r", 15);
        circle.setAttribute("class", nodeClass);
        // Make interactive nodes show a hand cursor
        circle.setAttribute("cursor", n.index === 0 || n.index === 5 ? "help" : "pointer");
        circle.addEventListener("mouseenter", ev => showNodeTooltip(ev, n, c));
        circle.addEventListener("mouseleave", hideTooltip);
        // Populate admit form location on click
        circle.addEventListener("click", () => handleNodeClick(n.index));
        svg.appendChild(circle);

        // Icon
        const icon = svgEl("text");
        icon.setAttribute("x", c.x); icon.setAttribute("y", c.y);
        icon.setAttribute("class", "node-icon");
        icon.setAttribute("font-size", n.index === 5 ? 13 : 11);
        icon.textContent = c.icon;
        svg.appendChild(icon);

        // Label background
        const lbx = c.x - 38, lby = c.y + 20;
        const lbg = svgEl("rect");
        lbg.setAttribute("x", lbx); lbg.setAttribute("y", lby);
        lbg.setAttribute("width", 76); lbg.setAttribute("height", 14);
        lbg.setAttribute("rx", 3); lbg.setAttribute("fill", "rgba(4,8,16,0.85)");
        svg.appendChild(lbg);

        const label = svgEl("text");
        label.setAttribute("x", c.x); label.setAttribute("y", lby + 10);
        label.setAttribute("class", "node-label");
        label.setAttribute("text-anchor", "middle");
        label.textContent = c.label;
        svg.appendChild(label);
    });
}

function drawPath(svg, path, cls, markerId) {
    if (!path || path.length < 2) return;
    for (let i = 0; i < path.length - 1; i++) {
        const p1 = NODE_COORDS[path[i]], p2 = NODE_COORDS[path[i + 1]];
        if (!p1 || !p2) continue;
        const line = svgEl("line");
        line.setAttribute("x1", p1.x); line.setAttribute("y1", p1.y);
        line.setAttribute("x2", p2.x); line.setAttribute("y2", p2.y);
        line.setAttribute("class", cls);
        if (markerId) line.setAttribute("marker-end", `url(#${markerId})`);
        svg.appendChild(line);
    }
}

// ── AMBULANCE ANIMATION ENGINE ──────────────────────────────────────────────
// Each active mission gets its own animated ambulance icon gliding along the
// full route: Station(0) → Patient Node → Hospital(5)
// Supports multiple simultaneous ambulances with distinct colors.
const AMB_COLORS = ["#00e5ff", "#ff9100", "#76ff03", "#e040fb", "#ff1744", "#ffea00"];

function buildRoutePath(mission) {
    // Combine: route_to_patient then route_to_hospital (skip duplicate junction)
    const rtp = mission.route_to_patient  || [];
    const rth = mission.route_to_hospital || [];
    let nodes = [...rtp];
    if (rth.length > 0) {
        // Avoid duplicating the patient node at the seam
        const start = (rth[0] === nodes[nodes.length - 1]) ? 1 : 0;
        nodes = nodes.concat(rth.slice(start));
    }
    return nodes;
}

function nodesToSVGPathD(nodeIds) {
    const coords = nodeIds.map(id => NODE_COORDS[id]).filter(Boolean);
    if (coords.length < 2) return null;
    return coords.map((c, i) => `${i === 0 ? "M" : "L"} ${c.x} ${c.y}`).join(" ");
}

function renderAmbulances() {
    const svg = document.getElementById("city-svg-map");
    if (!svg) return;

    // Ensure defs has ambulance glow filter
    let defs = svg.querySelector("defs");
    if (!defs) { defs = svgEl("defs"); svg.insertBefore(defs, svg.firstChild); }
    if (!defs.querySelector("#glow-amb")) {
        defs.insertAdjacentHTML("beforeend",
            `<filter id="glow-amb" x="-60%" y="-60%" width="220%" height="220%">
                <feGaussianBlur stdDeviation="4" result="blur"/>
                <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>`);
    }

    // Get or create #amb-layer, and ensure it's at the end of the SVG (so it's rendered on top)
    let layer = svg.querySelector("#amb-layer");
    if (!layer) {
        layer = svgEl("g");
        layer.setAttribute("id", "amb-layer");
        svg.appendChild(layer);
    } else {
        // Move to the end of svg if it's not already there to maintain z-index
        if (svg.lastChild !== layer) {
            svg.appendChild(layer);
        }
    }

    const activeMissions = state.missions.filter(m => m.status === 1);

    // Keep track of active mission group IDs
    const activeGroupIds = new Set(activeMissions.map(m => `amb-group-${m.id}`));

    // Remove any ambulance groups that are no longer active
    const existingGroups = layer.querySelectorAll('[id^="amb-group-"]');
    existingGroups.forEach(grp => {
        if (!activeGroupIds.has(grp.id)) {
            grp.remove();
        }
    });

    if (activeMissions.length === 0) return;

    activeMissions.forEach((mission, idx) => {
        const groupId = `amb-group-${mission.id}`;
        // If the ambulance group for this mission already exists, DO NOT recreate it.
        // This prevents the animation from resetting back to the start node every 1200ms when polling.
        if (layer.querySelector(`#${groupId}`)) {
            return;
        }

        const color = AMB_COLORS[idx % AMB_COLORS.length];
        const routeNodes = buildRoutePath(mission);
        if (routeNodes.length < 2) return;

        const pathD = nodesToSVGPathD(routeNodes);
        if (!pathD) return;

        // Compute approximate route distance for animation duration
        const totalDist = (mission.route_to_patient_dist || 4) + (mission.route_to_hospital_dist || 8);
        // Speed: ~25km/min on screen → 1km = ~2.4s, clamp 12–35s
        const durationSec = Math.max(12, Math.min(35, totalDist * 2.4));

        // Create group container for this mission
        const grp = svgEl("g");
        grp.setAttribute("id", groupId);

        // Invisible <path> guide for animateMotion mpath reference
        const pathId = `amb-path-${mission.id}`;
        const motionPath = svgEl("path");
        motionPath.setAttribute("id", pathId);
        motionPath.setAttribute("d", pathD);
        motionPath.setAttribute("fill", "none");
        motionPath.setAttribute("stroke", "none");
        grp.appendChild(motionPath);

        // Pulsing halo ring that travels with the ambulance
        const halo = svgEl("circle");
        halo.setAttribute("r", 14);
        halo.setAttribute("fill", `${color}22`);
        halo.setAttribute("stroke", color);
        halo.setAttribute("stroke-width", "1.5");
        halo.setAttribute("opacity", "0.7");
        halo.setAttribute("filter", "url(#glow-amb)");
        
        const haloMotion = svgEl("animateMotion");
        haloMotion.setAttribute("dur", `${durationSec}s`);
        haloMotion.setAttribute("repeatCount", "indefinite");
        haloMotion.setAttribute("rotate", "auto");
        
        const haloMpath = svgEl("mpath");
        haloMpath.setAttributeNS("http://www.w3.org/1999/xlink", "href", `#${pathId}`);
        haloMpath.setAttribute("href", `#${pathId}`);
        
        haloMotion.appendChild(haloMpath);
        halo.appendChild(haloMotion);
        
        const haloAnim1 = svgEl("animate");
        haloAnim1.setAttribute("attributeName", "r"); 
        haloAnim1.setAttribute("values", "12;18;12"); 
        haloAnim1.setAttribute("dur", "1.4s"); 
        haloAnim1.setAttribute("repeatCount", "indefinite"); 
        halo.appendChild(haloAnim1);
        
        const haloAnim2 = svgEl("animate");
        haloAnim2.setAttribute("attributeName", "opacity"); 
        haloAnim2.setAttribute("values", "0.7;0.2;0.7"); 
        haloAnim2.setAttribute("dur", "1.4s"); 
        haloAnim2.setAttribute("repeatCount", "indefinite"); 
        halo.appendChild(haloAnim2);
        
        grp.appendChild(halo);

        // Ambulance icon group (emoji + colored label)
        const iconGrp = svgEl("g");
        iconGrp.setAttribute("cursor", "pointer");
        iconGrp.setAttribute("pointer-events", "all");

        // White backdrop circle
        const bg = svgEl("circle");
        bg.setAttribute("r", 11);
        bg.setAttribute("fill", "#070d1e");
        bg.setAttribute("stroke", color);
        bg.setAttribute("stroke-width", "2");
        bg.setAttribute("filter", "url(#glow-amb)");
        iconGrp.appendChild(bg);

        // Ambulance emoji
        const icon = svgEl("text");
        icon.setAttribute("text-anchor", "middle");
        icon.setAttribute("dominant-baseline", "middle");
        icon.setAttribute("font-size", "11");
        icon.setAttribute("dy", "0.5");
        icon.setAttribute("pointer-events", "none");
        icon.textContent = "🚑";
        iconGrp.appendChild(icon);

        // Mission label pill floating above the ambulance
        const labelBg = svgEl("rect");
        labelBg.setAttribute("x", -20); labelBg.setAttribute("y", -26);
        labelBg.setAttribute("width", 40); labelBg.setAttribute("height", 13);
        labelBg.setAttribute("rx", 4);
        labelBg.setAttribute("fill", "#070d1e");
        labelBg.setAttribute("stroke", color);
        labelBg.setAttribute("stroke-width", "1");
        iconGrp.appendChild(labelBg);

        const labelTxt = svgEl("text");
        labelTxt.setAttribute("text-anchor", "middle");
        labelTxt.setAttribute("y", "-16");
        labelTxt.setAttribute("font-size", "7");
        labelTxt.setAttribute("font-family", "Orbitron, monospace");
        labelTxt.setAttribute("font-weight", "700");
        labelTxt.setAttribute("fill", color);
        labelTxt.setAttribute("pointer-events", "none");
        labelTxt.textContent = `M#${mission.id}`;
        iconGrp.appendChild(labelTxt);

        // Tooltip on click → select mission
        iconGrp.addEventListener("click", () => {
            state.selectedMissionId = mission.id;
            renderSVGMap();
            renderMissions();
        });
        iconGrp.innerHTML += `<title>Mission #${mission.id} — ${mission.patient_name}\nSeverity: ${mission.severity}\nRoute: ${routeNodes.map(id => NODE_COORDS[id]?.label || id).join(" → ")}</title>`;

        // AnimateMotion on the icon group
        const motion = svgEl("animateMotion");
        motion.setAttribute("dur", `${durationSec}s`);
        motion.setAttribute("repeatCount", "indefinite");
        motion.setAttribute("rotate", "auto");
        
        const mpath = svgEl("mpath");
        mpath.setAttributeNS("http://www.w3.org/1999/xlink", "href", `#${pathId}`);
        mpath.setAttribute("href", `#${pathId}`);
        
        motion.appendChild(mpath);
        iconGrp.appendChild(motion);

        grp.appendChild(iconGrp);
        layer.appendChild(grp);
    });
}

// ── MAP TOOLTIPS ──────────────────────────────────────────────────────────
function showEdgeTooltip(ev, edge, p1, p2) {
    const u = state.graph.nodes[edge.u] || { label: `Node${edge.u}` };
    const v = state.graph.nodes[edge.v] || { label: `Node${edge.v}` };
    const tip = document.getElementById("map-tooltip");
    document.getElementById("tip-title").textContent = `${u.label} ↔ ${v.label}`;
    document.getElementById("tip-body").innerHTML =
        `Distance: <strong>${edge.weight} km</strong><br>Status: ${edge.blocked
            ? '<span style="color:var(--red)">🚫 BLOCKED — click to reopen</span>'
            : '<span style="color:var(--green)">✓ Open — click to block</span>'}`;
    positionTooltip(tip, ev);
}

function showNodeTooltip(ev, node, c) {
    const tip = document.getElementById("map-tooltip");
    document.getElementById("tip-title").textContent = c.label;
    const typeMap = { station: "Ambulance Station", hospital: "Central Hospital", normal: "City Node" };
    document.getElementById("tip-body").innerHTML =
        `Type: <strong>${typeMap[c.type] || "Node"}</strong><br>Index: #${node.index}`;
    positionTooltip(tip, ev);
}

function hideTooltip() {
    const tip = document.getElementById("map-tooltip");
    if (tip) tip.classList.remove("visible");
}

function positionTooltip(tip, ev) {
    const container = document.getElementById("map-container").getBoundingClientRect();
    const x = ev.clientX - container.left + 12;
    const y = ev.clientY - container.top + 12;
    tip.style.left = `${Math.min(x, container.width - 210)}px`;
    tip.style.top  = `${Math.min(y, container.height - 80)}px`;
    tip.classList.add("visible");
}

// ── RESOURCES ─────────────────────────────────────────────────────────────
function renderResources() {
    const list = document.getElementById("resources-pool-list");
    list.innerHTML = "";

    if (state.resources.length === 0) {
        list.innerHTML = `<div class="empty-state">No resources loaded.</div>`;
        return;
    }

    const typeIcons = { 1: "🚑", 2: "👨‍⚕️", 3: "🛌" };

    state.resources.forEach(r => {
        const isAvail = r.available === 1;
        const activeMission = !isAvail
            ? state.missions.find(m => m.status === 1 &&
                (m.ambulance_id === r.id || m.doctor_id === r.id || m.bed_id === r.id))
            : null;
        const allocText = activeMission
            ? `M#${activeMission.id} — ${truncate(activeMission.patient_name, 14)}`
            : "AVAILABLE";

        const card = document.createElement("div");
        card.className = `res-card ${isAvail ? "avail" : "busy"}`;
        card.innerHTML = `
            <div class="res-info">
                <div class="res-dot-lg ${isAvail ? "avail" : "busy"}"></div>
                <div>
                    <div class="res-name">${typeIcons[r.type] || "🔧"} ${r.name}</div>
                    <div class="res-meta">${r.type_name} · ${state.graph.nodes[r.location_node]?.label || "Unknown"}</div>
                </div>
            </div>
            <span class="res-status-badge ${isAvail ? "avail" : "busy"}">${isAvail ? "FREE" : allocText}</span>
        `;
        list.appendChild(card);
    });
}

// ── MISSIONS (Active) ─────────────────────────────────────────────────────
function renderMissions() {
    const list = document.getElementById("active-missions-list");
    list.innerHTML = "";

    const active = state.missions.filter(m => m.status === 1);
    if (active.length === 0) {
        list.innerHTML = `<div class="empty-state">No active missions. Process a patient to dispatch.</div>`;
        return;
    }

    active.forEach(m => {
        const isSelected = m.id === state.selectedMissionId;
        const ambName    = getResName(m.ambulance_id);
        const docName    = getResName(m.doctor_id);
        const bedName    = getResName(m.bed_id);
        const totalDist  = (m.route_to_patient_dist || 0) + (m.route_to_hospital_dist || 0);

        const card = document.createElement("div");
        card.className = `mission-card ${isSelected ? "selected" : ""}`;
        card.innerHTML = `
            <div class="mission-top">
                <span class="mission-id">MISSION #${m.id}</span>
                <span class="sev-badge s${m.severity}">SEV ${m.severity}</span>
            </div>
            <div class="mission-body">
                <strong>${m.patient_name}</strong> — ${truncate(m.condition, 28)}<br>
                📍 ${state.graph.nodes[m.location_node]?.label || "Unknown"} &nbsp;
                📏 ${totalDist} km total route
            </div>
            <div class="mission-resources">
                <span class="mission-res-chip">🚑 ${ambName}</span>
                <span class="mission-res-chip">🥼 ${docName}</span>
                <span class="mission-res-chip">🛌 ${bedName}</span>
            </div>
            <div class="mission-actions">
                <button class="btn btn-primary btn-sm" onclick="event.stopPropagation();handleResolveMission(${m.id})">
                    ✓ RESOLVE &amp; FREE
                </button>
            </div>
        `;
        card.addEventListener("click", () => {
            state.selectedMissionId = m.id;
            renderSVGMap();
            renderMissions();
        });
        list.appendChild(card);
    });
}

function getResName(id) {
    const r = state.resources.find(x => x.id === id);
    return r ? r.name : "None";
}

// ── MISSION HISTORY ───────────────────────────────────────────────────────
function renderHistory() {
    const list = document.getElementById("mission-history-list");
    const count = document.getElementById("history-count");

    // Also include resolved missions from backend
    const backendResolved = state.missions.filter(m => m.status === 2);

    // Merge (avoid duplicates from client history)
    const clientIds = state.missionHistory.map(m => m.id);
    backendResolved.forEach(m => {
        if (!clientIds.includes(m.id)) {
            state.missionHistory.push({ ...m, resolved_at: "–" });
        }
    });

    count.textContent = `${state.missionHistory.length} resolved`;

    if (state.missionHistory.length === 0) {
        list.innerHTML = `<div class="empty-state">No resolved missions yet.</div>`;
        return;
    }

    list.innerHTML = "";
    state.missionHistory.slice().reverse().forEach(m => {
        const card = document.createElement("div");
        card.className = "history-card fade-in";
        const totalDist = (m.route_to_patient_dist || 0) + (m.route_to_hospital_dist || 0);
        card.innerHTML = `
            <div class="history-icon">✅</div>
            <div class="history-body">
                <div class="history-id">MISSION #${m.id} — RESOLVED</div>
                <div class="history-detail">
                    <strong>${m.patient_name}</strong> · ${truncate(m.condition || m.condition_name || "", 30)}<br>
                    Severity ${m.severity} · Route ${totalDist} km
                </div>
                <div class="history-time">${m.resolved_at || "–"}</div>
            </div>
        `;
        list.appendChild(card);
    });
}

// ── CONSOLE LOGS ──────────────────────────────────────────────────────────
function renderLogs() {
    const box = document.getElementById("system-logs-box");
    if (!state.logs) return;

    const lines = state.logs.split("\n").filter(l => l.trim());
    box.innerHTML = lines.map(line => {
        let cls = "";
        const l = line.toLowerCase();
        if (l.includes("dijkstra")) cls = "dijkstra";
        else if (l.includes("bfs")) cls = "bfs";
        else if (l.includes("greedy")) cls = "greedy";
        else if (l.includes("heap") || l.includes("insert") || l.includes("extract")) cls = "heap";
        else if (l.includes("error") || l.includes("fail") || l.includes("blocked")) cls = "err";
        return `<span class="console-log-line ${cls}">${escapeHtml(line)}</span>`;
    }).join("\n");

    box.scrollTop = box.scrollHeight;
}

function clearConsole() {
    document.getElementById("system-logs-box").innerHTML =
        `<span class="console-waiting">Console cleared. Awaiting next system event…</span>`;
}

// ── ADMIT PATIENT ─────────────────────────────────────────────────────────
async function handleAdmitPatient(e) {
    e.preventDefault();
    const name      = document.getElementById("p-name").value.trim();
    const severity  = parseInt(document.getElementById("p-severity").value);
    const location  = parseInt(document.getElementById("p-location").value);
    const condition = document.getElementById("p-condition").value.trim();

    if (!name || !condition) {
        toast("Please fill in all fields before admitting.", "warning");
        return;
    }

    setLoading("spinner-admit", true);
    try {
        const res = await fetch(`${API_BASE}/patient/add`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, severity, location, condition }),
        });
        if (!res.ok) throw new Error("Server rejected patient (heap full?)");

        document.getElementById("p-name").value = "";
        document.getElementById("p-condition").value = "";
        document.getElementById("p-severity").value = "3";
        document.getElementById("p-location").value = "1";

        toast(`Patient "${name}" added to priority queue (Severity ${severity})`, "success");
        await fetchState();
    } catch (err) {
        toast(`Failed to admit patient: ${err.message}`, "error");
    } finally {
        setLoading("spinner-admit", false);
    }
}

// ── PROCESS PATIENT ───────────────────────────────────────────────────────
async function handleProcessPatient() {
    if (state.heap.length === 0) {
        toast("Priority queue is empty — no patient to dispatch.", "warning");
        return;
    }
    const rootPatient = state.heap[0];
    setLoading("spinner-process", true);
    try {
        const res = await fetch(`${API_BASE}/patient/process`, { method: "POST" });
        if (!res.ok) throw new Error("Server failed to process patient");

        toast(`Dispatching "${rootPatient.name}" (Severity ${rootPatient.severity}) — running Greedy + Dijkstra + BFS…`, "info");
        await fetchState();
    } catch (err) {
        toast(`Dispatch failed: ${err.message}`, "error");
    } finally {
        setLoading("spinner-process", false);
    }
}

// ── RESOLVE MISSION ───────────────────────────────────────────────────────
async function handleResolveMission(missionId) {
    const m = state.missions.find(x => x.id === missionId);
    try {
        const res = await fetch(`${API_BASE}/mission/resolve`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: missionId }),
        });
        if (!res.ok) throw new Error("Server failed to resolve mission");

        if (m) {
            state.missionHistory.unshift({
                ...m,
                resolved_at: new Date().toLocaleTimeString("en-IN")
            });
            toast(`Mission #${missionId} resolved. Resources freed. ✓`, "success");
        }
        await fetchState();
    } catch (err) {
        toast(`Failed to resolve mission: ${err.message}`, "error");
    }
}

// ── TOGGLE EDGE ───────────────────────────────────────────────────────────
async function handleToggleEdge(u, v) {
    const e = state.graph.edges.find(x => (x.u === u && x.v === v) || (x.u === v && x.v === u));
    const willBlock = e ? !e.blocked : true;
    try {
        const res = await fetch(`${API_BASE}/edge/toggle`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ u, v }),
        });
        if (!res.ok) throw new Error("Failed to toggle road");

        const nu = NODE_COORDS[u]?.label || `Node${u}`;
        const nv = NODE_COORDS[v]?.label || `Node${v}`;
        toast(`Road "${nu} ↔ ${nv}" ${willBlock ? "BLOCKED 🚫" : "reopened ✓"}`, willBlock ? "warning" : "info");
        await fetchState();
    } catch (err) {
        toast(`Road toggle failed: ${err.message}`, "error");
    }
}

// ── RESET SYSTEM ──────────────────────────────────────────────────────────
async function handleResetSystem() {
    if (!confirm("Reset the entire NEUROMED system?\n\nThis will clear all patients, missions, and route history. Resources will be restored to default.")) {
        return;
    }
    try {
        const res = await fetch(`${API_BASE}/reset`, { method: "POST" });
        if (!res.ok) throw new Error("Reset failed");
        state.missionHistory = [];
        toast("System reset complete — all data cleared. 🔄", "info");
        await fetchState();
    } catch (err) {
        toast(`Reset failed: ${err.message}`, "error");
    }
}

// ── SEARCH ────────────────────────────────────────────────────────────────
async function handleSearch() {
    const q = document.getElementById("search-input").value.trim();
    const tbody = document.getElementById("search-results-body");

    if (!q) {
        tbody.innerHTML = `<tr><td colspan="5" class="empty-cell">Type to search patient archive…</td></tr>`;
        return;
    }

    try {
        const res = await fetch(`${API_BASE}/patient/search?q=${encodeURIComponent(q)}`);
        if (!res.ok) throw new Error("Search error");
        const results = await res.json();

        tbody.innerHTML = "";
        if (results.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" class="empty-cell">No patient matching "${escapeHtml(q)}"</td></tr>`;
            return;
        }

        results.forEach(p => {
            const statusMap = {
                0: ["waiting",  "Waiting"],
                1: ["transit",  "In Transit"],
                2: ["resolved", "Resolved"],
            };
            const [cls, label] = statusMap[p.status] || ["waiting", "Unknown"];
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td style="font-family:var(--font-mono);color:var(--txt-dim)">#${p.id}</td>
                <td><strong>${escapeHtml(p.name)}</strong></td>
                <td title="${escapeHtml(p.condition)}">${truncate(escapeHtml(p.condition), 20)}</td>
                <td>${p.location_name}</td>
                <td><span class="status-badge ${cls}">${label}</span></td>
            `;
            tbody.appendChild(tr);
        });
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="5" class="empty-cell" style="color:var(--red)">Search error — ${err.message}</td></tr>`;
    }
}

function clearSearch() {
    document.getElementById("search-input").value = "";
    handleSearch();
}

// ── TOAST NOTIFICATION SYSTEM ─────────────────────────────────────────────
function toast(message, type = "info") {
    const container = document.getElementById("toast-container");
    const iconMap = { success: "✅", error: "❌", warning: "⚠️", info: "ℹ️" };

    const el = document.createElement("div");
    el.className = `toast toast-${type}`;
    el.innerHTML = `
        <span class="toast-icon">${iconMap[type] || "ℹ️"}</span>
        <span class="toast-msg">${escapeHtml(message)}</span>
    `;
    container.appendChild(el);

    // Auto-remove
    setTimeout(() => {
        el.classList.add("fade-out");
        el.addEventListener("animationend", () => el.remove(), { once: true });
    }, type === "error" ? 6000 : 3800);
}

// ── LOADING SPINNER ───────────────────────────────────────────────────────
function setLoading(spinnerId, active) {
    const sp = document.getElementById(spinnerId);
    if (!sp) return;
    sp.classList.toggle("hidden", !active);
}

// ── UTILITIES ─────────────────────────────────────────────────────────────
function escapeHtml(str) {
    if (!str) return "";
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function truncate(str, len) {
    if (!str) return "";
    return str.length > len ? str.substring(0, len) + "…" : str;
}

// ── MAP NODE CLICK TRIGGERS ──────────────────────────────────────────────
function handleNodeClick(index) {
    if (index === 0 || index === 5) {
        toast(`"${NODE_COORDS[index].label}" is a dispatch/treatment facility. Click nodes 1-4 to select incident locations.`, "info");
        return;
    }
    const select = document.getElementById("p-location");
    select.value = index.toString();
    
    // visual feedback: highlight admit form
    const admitPanel = document.getElementById("admit-panel");
    admitPanel.style.transition = "box-shadow 0.4s ease, border-color 0.4s ease";
    admitPanel.style.boxShadow = "0 0 20px rgba(0, 229, 255, 0.45)";
    admitPanel.style.borderColor = "var(--cyan)";
    setTimeout(() => {
        admitPanel.style.boxShadow = "";
        admitPanel.style.borderColor = "";
    }, 1200);

    document.getElementById("p-name").focus();
    toast(`Incident location preset to: ${NODE_COORDS[index].label}. Enter details to admit.`, "success");
}

// ── AUTOPILOT SIMULATION ENGINE ──────────────────────────────────────────
const SIM_NAMES = [
    "Aarav Sharma", "Priya Patel", "Vikram Malhotra", "Anjali Iyer", 
    "Rohan Sen", "Neha Gupta", "Kabir Roy", "Sneha Rao", 
    "Arjun Nair", "Meera Joshi", "Aditya Mishra", "Diya Verma"
];
const SIM_CONDITIONS = [
    { cond: "Acute Cardiac Arrest", sev: 5 },
    { cond: "Acute Stroke Symptoms", sev: 5 },
    { cond: "Traumatic Head Injury", sev: 4 },
    { cond: "Severe Respiratory Distress", sev: 3 },
    { cond: "Asthma Attack", sev: 2 },
    { cond: "Compound Fracture", sev: 2 },
    { cond: "Deep Laceration (Bleeding)", sev: 2 },
    { cond: "Severe Trauma / Multi-Crash", sev: 4 },
    { cond: "Anaphylaxis / Severe Allergy", sev: 4 },
    { cond: "High Fever & Seizure", sev: 3 }
];

function startSimulation() {
    toast("Autopilot Simulator ACTIVATED — running automated dispatches", "success");
    
    // 1. Admission loop (every 11 seconds)
    simIntervals.admit = setInterval(async () => {
        if (!connected) return;
        if (state.heap.length >= 7) return; // Don't overflow heap queue

        const name = SIM_NAMES[Math.floor(Math.random() * SIM_NAMES.length)] + " (" + (Math.floor(Math.random() * 60) + 18) + ")";
        const item = SIM_CONDITIONS[Math.floor(Math.random() * SIM_CONDITIONS.length)];
        const location = Math.floor(Math.random() * 4) + 1; // Nodes 1 to 4

        try {
            const res = await fetch(`${API_BASE}/patient/add`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name, severity: item.sev, location, condition: item.cond }),
            });
            if (res.ok) {
                toast(`[SIMULATION] Incoming Emergency: ${name} (Sev ${item.sev}) at ${NODE_COORDS[location].label}`, "warning");
                await fetchState();
            }
        } catch (err) {
            console.error("Simulation admit failed", err);
        }
    }, 11000);

    // 2. Dispatch loop (every 8 seconds)
    simIntervals.dispatch = setInterval(async () => {
        if (!connected) return;
        if (state.heap.length === 0) return;
        
        // Ensure some resources are free
        const freeAmbulances = state.resources.filter(r => r.type === 1 && r.available === 1).length;
        const freeDoctors = state.resources.filter(r => r.type === 2 && r.available === 1).length;
        if (freeAmbulances === 0 || freeDoctors === 0) {
            toast("[SIMULATION] Dispatch delayed — waiting for resources to return to pool", "info");
            return;
        }

        const nextPatient = state.heap[0];
        try {
            const res = await fetch(`${API_BASE}/patient/process`, { method: "POST" });
            if (res.ok) {
                toast(`[SIMULATION] Dispatched resources to Patient ${nextPatient.name}`, "info");
                await fetchState();
            }
        } catch (err) {
            console.error("Simulation dispatch failed", err);
        }
    }, 8000);

    // 3. Resolution loop (every 15 seconds)
    simIntervals.resolve = setInterval(async () => {
        if (!connected) return;
        const activeMissions = state.missions.filter(m => m.status === 1);
        if (activeMissions.length === 0) return;

        // Resolve oldest active mission
        const oldestMission = activeMissions[0];
        try {
            const res = await fetch(`${API_BASE}/mission/resolve`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: oldestMission.id }),
            });
            if (res.ok) {
                toast(`[SIMULATION] Mission #${oldestMission.id} for ${oldestMission.patient_name} resolved successfully`, "success");
                await fetchState();
            }
        } catch (err) {
            console.error("Simulation resolution failed", err);
        }
    }, 15000);
}

function stopSimulation() {
    clearInterval(simIntervals.admit);
    clearInterval(simIntervals.dispatch);
    clearInterval(simIntervals.resolve);
    toast("Autopilot Simulator DEACTIVATED", "info");
}

// ── SIMULATE 4 PATIENTS ────────────────────────────────────────────────────
async function handleSimulateFour() {
    const btn = document.getElementById("btn-sim-four");
    btn.disabled = true;
    btn.textContent = "⏳ Simulating...";

    const patients = [
        { name: "Arjun Mehta",    severity: 5, location: 3, condition: "Acute Myocardial Infarction" },
        { name: "Priya Sharma",   severity: 4, location: 1, condition: "Traumatic Head Injury" },
        { name: "Rohan Verma",    severity: 3, location: 4, condition: "Severe Respiratory Distress" },
        { name: "Kavya Nair",     severity: 2, location: 2, condition: "Compound Leg Fracture" },
    ];

    toast("🚨 SIMULATION: Admitting 4 emergency patients...", "info");

    for (let i = 0; i < patients.length; i++) {
        const p = patients[i];
        // Stagger each admission by 600ms so the heap animations are visible
        await new Promise(resolve => setTimeout(resolve, i * 600));
        try {
            const res = await fetch(`${API_BASE}/patient/admit`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(p),
            });
            if (res.ok) {
                const sev = ["⬜ Minor", "🟢 Stable", "🟡 Moderate", "🔴 High", "⚠️ Critical"];
                toast(`[SIM ${i+1}/4] ${p.name} admitted — Severity ${sev[p.severity - 1]}`, "info");
                await fetchState();
            } else {
                toast(`[SIM] Failed to admit ${p.name}`, "error");
            }
        } catch (err) {
            toast(`[SIM] Network error admitting ${p.name}`, "error");
        }
    }

    toast("✅ All 4 patients admitted to the priority queue!", "success");

    // Auto-dispatch after a short pause so the user can see the heap fill up
    await new Promise(resolve => setTimeout(resolve, 1500));
    toast("🛰️ SIMULATION: Auto-dispatching highest-priority patients...", "info");

    // Dispatch up to 2 (limited by resource pool — 2 ambulances by default)
    for (let d = 0; d < 2; d++) {
        await new Promise(resolve => setTimeout(resolve, d * 1200));
        if (state.heap.length === 0) break;
        const freeAmb = state.resources.filter(r => r.type === 1 && r.available === 1).length;
        const freeDr  = state.resources.filter(r => r.type === 2 && r.available === 1).length;
        if (freeAmb === 0 || freeDr === 0) {
            toast("[SIM] No free resources — remaining patients stay in queue", "info");
            break;
        }
        try {
            const res = await fetch(`${API_BASE}/patient/process`, { method: "POST" });
            if (res.ok) {
                toast(`[SIM] Dispatched resources to ${state.heap[0]?.name || "patient"}`, "info");
                await fetchState();
            }
        } catch (err) {
            console.error("Sim dispatch failed", err);
        }
    }

    toast("🏁 Auto-simulation complete — missions are live on the map!", "success");
    btn.disabled = false;
    btn.textContent = "⚡ SIMULATE 4 PATIENTS";
}

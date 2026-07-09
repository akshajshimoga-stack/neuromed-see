# NEUROMED
### Smart Healthcare Routing & Resource Optimization System
*A Full-Stack DAA Mini Project demonstrating modular C architecture, Winsock HTTP Server, and Interactive Cyberpunk Glassmorphism Dashboard.*

---

## 1. Project Architecture Diagram

Below is the conceptual architecture of NeuroMed, showing how the static file/API web frontend interacts with the pure-C modular backend via Winsock:

```mermaid
graph TD
    subgraph Frontend [Futuristic Web Dashboard UI]
        A[HTML5 Dashboard Structure] --> B[CSS3 Glassmorphism Style]
        A --> C[ES6 JavaScript Engine]
        C -->|SVG Render| D[City Map & Routing Paths]
        C -->|Dynamic HTML| E[Max Heap Binary Tree]
        C -->|Fetch API JSON| F[REST API Client]
    end

    subgraph Network [Communication Layer]
        F -->|HTTP GET/POST /api/*| G[Winsock2 TCP Socket Engine]
        G -->|Serving static files| C
    end

    subgraph Backend [Modular C Backend Engine]
        G --> H[main.c HTTP Router & Server]
        H --> I[patient.h / patient.c]
        H --> J[resource.h / resource.c]
        H --> K[graph.h / graph.c]

        subgraph Modules [Algorithmic Modules]
            I -->|Max Heap O log n| I1[Patient Prioritization]
            I -->|Naive Search O nm| I2[Case-Insensitive Search]
            J -->|Greedy Search O n| J1[Nearest Available Resource Allocator]
            K -->|Dijkstra O V²| K1[Shortest Route Planner]
            K -->|BFS O V+E| K2[Alternate Connectivity Check]
        end
    end
```

---

## 2. Emergency Response System Flowchart

The operational pipeline for incoming emergencies and routing optimization matches the flowchart below:

```mermaid
flowchart TD
    A[New Emergency Patient Inbound] --> B[Admit Patient details: Name, Severity, Condition, Node]
    B --> C[insert_patient: Push to Max Heap Queue]
    C --> D[heapify_up: Adjust heap index positions]
    D --> E[Patient awaits processing at Root index 0]
    E --> F[Trigger Process Next Patient]
    F --> G[extract_highest_priority_patient: Pop root patient]
    G --> H[heapify_down: Restore Max Heap property]
    H --> I[Greedy Allocator scans resources: Ambulance, Doctor, Bed]
    I --> J[Run Dijkstra distance calculations from available resources to Patient node]
    J --> K[Allocate closest available medical resources]
    K --> L[Dijkstra: Calculate shortest physical route: Ambulance -> Patient -> Hospital]
    L --> M[BFS: Explore unweighted alternate path ignoring blocked edge/node]
    M --> N[Mission Dispatched: UI lights up routing lines and locks resources]
    N --> O[Resolve Mission: Release resources back to pool and set status Resolved]
```

---

## 3. Module Explanation

NeuroMed's backend is implemented in pure ANSI C, adhering to strict modular software engineering practices:

*   **`patient.h` / `patient.c`**: Handles patient information and queue priority. It implements a binary max heap to manage priority indexing and the $O(nm)$ Naive string-matching algorithm for looking up patients by name, ID, or condition.
*   **`resource.h` / `resource.c`**: Manages ambulances, doctors, and ICU beds. It contains the greedy allocator which calculates route distances to the patient and marks resources as occupied or available.
*   **`graph.h` / `graph.c`**: Models nodes (hospitals, road junctions, ambulance stations) and roads. It implements Dijkstra's algorithm for finding physical shortest paths and Breadth First Search (BFS) to identify alternate path hops.
*   **`main.c`**: Integrates the algorithm libraries with a custom Winsock socket HTTP server. It listens on port `8080`, handles static files routing (`index.html`, `style.css`, `app.js`), decodes URLs, routes POST request payloads, and formats the state output into structured JSON.
*   **`web/` Directory**: Contains the futuristic command center UI. It queries the C backend APIs to render the dynamic map SVG overlay, interactive road blockage controls, and graphical binary heap tree nodes.

---

## 4. Algorithmic Explanation & Implementation

### 1. Patient Prioritization (Max Heap)
-   **Why it is used**: Patients arrive dynamically with different severity scores (1-5). A standard linear queue or selection-sorted array would require $O(n)$ comparisons for sorting or searching. A Max Heap acts as a priority queue that maintains the highest severity patient at index `0` (the root), allowing $O(1)$ lookup, $O(\log n)$ insertion, and $O(\log n)$ extraction.
-   **Tie-Breaker Strategy**: When two patients arrive with identical severity (e.g., both severity 4), a FIFO tie-breaker is applied using the patient ID (lower ID means arrived first, so higher priority).

### 2. Resource Allocation (Greedy Strategy)
-   **Why it is used**: In an emergency, resources must be dispatched immediately. The greedy strategy makes the locally optimal choice at each step: it scans the pool of available resources and allocates the closest resource of each type to the patient's node.

### 3. Route Optimization (Dijkstra's Algorithm)
-   **Why it is used**: We model roads as weighted edges (where weights represent actual distances or travel times). Dijkstra's algorithm finds the shortest path from the allocated ambulance's starting location to the patient, and then from the patient to the Central Hospital. It respects blocked edges by dynamically treating them as having infinite (`INF`) weight.

### 4. Alternate Route Exploration (BFS)
-   **Why it is used**: If a road becomes congested, flooded, or closed, we must explore alternative routes. BFS treats edges as unweighted (focusing on the fewest number of road junction hops) and searches for any path between the source and destination. If a path is found, we know the destination remains reachable.

### 5. Patient Search Module (String Matching)
-   **Why it is used**: Medical administrators need to look up historical patients. We slide the query string over the name, ID, and condition fields using the Naive String Matching algorithm, ignoring case.

---

## 5. Algorithmic Complexity Table

| Algorithm Module | Function / Purpose | Best Case | Average Case | Worst Case | Space Complexity |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Heap Insert** | Inserts a patient and heapifies up | $O(1)$ | $O(\log n)$ | $O(\log n)$ | $O(1)$ |
| **Heap Extract** | Extracts the root and heapifies down | $O(1)$ | $O(\log n)$ | $O(\log n)$ | $O(1)$ |
| **Greedy Allocation** | Scans resource pool for closest node | $O(n)$ | $O(n)$ | $O(n)$ | $O(1)$ |
| **Dijkstra Routing** | Computes shortest distance path | $O(V^2)$ | $O(V^2)$ | $O(V^2)$ | $O(V)$ |
| **BFS Alternate Check**| Finds alternate path by hops | $O(1)$ | $O(V + E)$ | $O(V + E)$ | $O(V)$ |
| **String Matching** | Naive pattern search | $O(m)$ | $O(n + m)$ | $O(nm)$ | $O(1)$ |

*Note: $n$ represents the number of patients or resource items, $V$ represents the graph nodes (vertices), $E$ represents roads (edges), and $m$ represents query string length.*

---

## 6. Viva Defense Section

### Why Max Heap instead of Selection Sort?
Selection Sort runs in $O(n^2)$ time. In an emergency system, patients arrive dynamically. Storing them in an unsorted list and sorting on every lookup would block execution. A Max Heap provides insertion and extraction in $O(\log n)$ time, which scales efficiently.

### Why Greedy instead of Dynamic Programming?
Dynamic Programming is used to find global optimizations by checking all subproblems, which is computationally expensive ($O(n \cdot C)$). Resource allocation in emergency logistics requires instantaneous decisions. Greedy allocation makes the locally optimal choice (dispatching the closest available ambulance) in $O(R)$ linear time.

### Why Dijkstra instead of Bellman-Ford?
Bellman-Ford is useful because it handles negative edge weights and detects negative cycles, running in $O(V \cdot E)$ time. However, road network distances can never be negative. Dijkstra's algorithm resolves shortest paths in non-negative weighted graphs faster, running in $O(V^2)$ (or $O(E \log V)$ with adjacency lists), making it the optimal choice for physical routing.

### Why BFS instead of DFS?
DFS (Depth First Search) traverses deep down a single branch before backtracking, which can produce long paths with loops. BFS (Breadth First Search) explores nodes level-by-level, ensuring it finds the path with the minimum number of edge hops (unweighted shortest path). In disaster routing, minimizing the number of road junctions crossed helps reduce exposure to hazards.

### Advantages of the System
1.  **Low Latency**: Pure C backend compiles to native binary, offering fast execution.
2.  **No Server Dependencies**: Custom Winsock implementation serves the dashboard directly without needing Python or Node.js.
3.  **Real-Time Simulation**: Interactive edge toggling dynamically updates paths.

### Limitations
1.  **Single-threaded Accept Loop**: High concurrency traffic could cause queuing on socket requests.
2.  **Static Adjacency Matrix**: Matrix dimensions are hardcoded (`MAX_NODES = 6`), which would need modification to scale to thousands of nodes.

### Future Scope
1.  **A* Search Algorithm**: Incorporate latitude/longitude heuristics for faster physical route planning.
2.  **Multithreading**: Integrate a worker thread pool to handle concurrent socket client requests.
3.  **GPS Integration**: Fetch real-time coordinates of ambulances using map tiles APIs.

---

## 7. Viva Questions and Answers

**Q1: What happens to the heap when a patient is extracted?**  
**A:** The patient at index `0` is removed. The last patient in the heap array (at index `size - 1`) is moved to the root position (`index 0`), and the heap size is decremented. Then, `heapify_down(0)` is called recursively to bubble the node down until the Max Heap property (parent $\ge$ children) is restored.

**Q2: How does the system handle road blockages in Dijkstra's algorithm?**  
**A:** The graph maintains a `blocked_edges[MAX_NODES][MAX_NODES]` matrix. When Dijkstra scans the neighbors of a node, it checks if `blocked_edges[u][v] == 1`. If it is blocked, the algorithm treats the weight of that edge as infinity (`INF = 999999`), forcing Dijkstra to find an alternate shortest path around the blockage.

**Q3: Why does BFS find the route with the minimum number of junctions?**  
**A:** BFS uses a FIFO (First-In, First-Out) queue to explore nodes level-by-level. This ensures that the first time we reach the destination node, we have done so using the minimum possible number of edges (hops) from the start node.

**Q4: How does the web dashboard communicate with the C backend?**  
**A:** The C executable binds a TCP socket to port `8080` using Winsock. When a web browser connects, the C backend parses the HTTP header string to extract the method (GET/POST) and the path (e.g. `/api/state`). It then reads/writes raw data over the socket, serving static HTML/CSS/JS files or returning structured JSON strings.

**Q5: Why is the naive string matching algorithm considered O(nm)?**  
**A:** In the worst-case scenario, the algorithm slides the pattern of length $m$ over the text of length $n$. At every alignment, it compares all $m$ characters. If it performs $m$ comparisons for all $n - m + 1$ positions, the total work is $(n - m + 1) \cdot m$, which simplifies to $O(nm)$ when $n \gg m$.

---

## 8. Compilation and Execution Instructions

### Prerequisites
-   A Windows machine with **GCC (MinGW)** installed and configured in your environmental variables path.

### Compilation Command
Propose compilation via powershell in the root workspace directory:
```powershell
gcc main.c patient.c resource.c graph.c -o neuromed.exe -lws2_32
```
*Note: The `-lws2_32` flag binds the Windows Socket 2 DLL library necessary for networking.*

### Running the System
```powershell
./neuromed.exe
```
Once executed, the console will display the success message. Open your web browser and navigate to:
**`http://localhost:8080`**
#   N e u r o m e d - D A A  
 
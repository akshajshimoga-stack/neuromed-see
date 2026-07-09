#ifndef GRAPH_H
#define GRAPH_H

#define MAX_NODES 6
#define INF 999999

typedef struct {
    int adj_matrix[MAX_NODES][MAX_NODES];
    char node_labels[MAX_NODES][50];
    int num_nodes;
    int blocked_edges[MAX_NODES][MAX_NODES]; // 1 if road blocked/disabled, 0 otherwise
} Graph;

/**
 * Purpose: Initialize the graph, setting adjacency weights to INF and self-loops to 0.
 * Input: Pointer to Graph.
 * Output: None.
 * Complexity: O(V²) where V is number of nodes.
 */
void init_graph(Graph *g);

/**
 * Purpose: Add a bidirectional weighted edge between node u and node v.
 * Input: Pointer to Graph, start node u, end node v, road distance weight.
 * Output: None.
 * Complexity: O(1).
 */
void add_edge(Graph *g, int u, int v, int weight);

/**
 * Purpose: Set a descriptive label for a graph node.
 * Input: Pointer to Graph, node index, string label.
 * Output: None.
 * Complexity: O(1).
 */
void set_node_label(Graph *g, int node, const char *label);

/**
 * Purpose: Find the shortest route from start to end node using Dijkstra's Algorithm.
 * Input: Pointer to Graph, start node, end node, output path array, output path length pointer, log buffer.
 * Output: Total path distance, or INF if unreachable.
 * Complexity: O(V²) where V is number of vertices.
 */
int dijkstra_shortest_path(Graph *g, int start, int end, int path[], int *path_len, char *log_output);

/**
 * Purpose: Find an alternate unweighted route from start to end using Breadth First Search (BFS).
 * Input: Pointer to Graph, start node, end node, output path array, output path length pointer, log buffer.
 * Output: 1 if path found, 0 if unreachable.
 * Complexity: O(V + E) where V is vertices and E is edges.
 */
int bfs_alternate_route(Graph *g, int start, int end, int path[], int *path_len, char *log_output);

/**
 * Purpose: Format and print a path to console.
 * Input: Path array, path length, total distance.
 * Output: None.
 * Complexity: O(V).
 */
void print_shortest_path(int path[], int path_len, int distance);

#endif // GRAPH_H

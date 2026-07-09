#include "graph.h"
#include <stdio.h>
#include <string.h>

void init_graph(Graph *g) {
    g->num_nodes = MAX_NODES;
    for (int i = 0; i < MAX_NODES; i++) {
        g->node_labels[i][0] = '\0';
        for (int j = 0; j < MAX_NODES; j++) {
            if (i == j) {
                g->adj_matrix[i][j] = 0;
            } else {
                g->adj_matrix[i][j] = INF;
            }
            g->blocked_edges[i][j] = 0;
        }
    }
}

void add_edge(Graph *g, int u, int v, int weight) {
    if (u >= 0 && u < MAX_NODES && v >= 0 && v < MAX_NODES) {
        g->adj_matrix[u][v] = weight;
        g->adj_matrix[v][u] = weight; // Undirected graph
    }
}

void set_node_label(Graph *g, int node, const char *label) {
    if (node >= 0 && node < MAX_NODES) {
        strcpy(g->node_labels[node], label);
    }
}

int dijkstra_shortest_path(Graph *g, int start, int end, int path[], int *path_len, char *log_output) {
    int dist[MAX_NODES];
    int visited[MAX_NODES] = {0};
    int parent[MAX_NODES];

    for (int i = 0; i < MAX_NODES; i++) {
        dist[i] = INF;
        parent[i] = -1;
    }
    dist[start] = 0;

    if (log_output) {
        char temp[128];
        sprintf(temp, "Dijkstra: Starting path calculation from '%s' to '%s'.\n", g->node_labels[start], g->node_labels[end]);
        strcat(log_output, temp);
    }

    for (int count = 0; count < MAX_NODES; count++) {
        int u = -1;
        int min_dist = INF;

        // Find the node with the minimum distance from the set of unvisited nodes
        for (int i = 0; i < MAX_NODES; i++) {
            if (!visited[i] && dist[i] < min_dist) {
                min_dist = dist[i];
                u = i;
            }
        }

        if (u == -1 || dist[u] == INF) break;
        visited[u] = 1;

        if (log_output) {
            char temp[128];
            sprintf(temp, "Dijkstra: Visited node '%s' (Current Min Distance: %d).\n", g->node_labels[u], dist[u]);
            strcat(log_output, temp);
        }

        if (u == end) break; // Reached target

        // Update distance values of adjacent vertices
        for (int v = 0; v < MAX_NODES; v++) {
            int edge_weight = g->adj_matrix[u][v];
            
            // Check if edge is active and exists
            if (edge_weight > 0 && edge_weight < INF) {
                int is_blocked = (g->blocked_edges[u][v] == 1 || g->blocked_edges[v][u] == 1);
                
                if (is_blocked) {
                    if (log_output && !visited[v]) {
                        char temp[128];
                        sprintf(temp, "Dijkstra: Road between '%s' and '%s' is BLOCKED. Skipping edge.\n", g->node_labels[u], g->node_labels[v]);
                        strcat(log_output, temp);
                    }
                    continue;
                }

                if (!visited[v] && dist[u] + edge_weight < dist[v]) {
                    dist[v] = dist[u] + edge_weight;
                    parent[v] = u;
                    
                    if (log_output) {
                        char temp[128];
                        sprintf(temp, "Dijkstra: Found shorter path to '%s' via '%s' (New Distance: %d km).\n", g->node_labels[v], g->node_labels[u], dist[v]);
                        strcat(log_output, temp);
                    }
                }
            }
        }
    }

    // Reconstruct the path
    if (dist[end] == INF) {
        *path_len = 0;
        if (log_output) {
            strcat(log_output, "Dijkstra: Destination is unreachable!\n");
        }
        return INF;
    }

    int temp_path[MAX_NODES];
    int count = 0;
    int curr = end;
    while (curr != -1) {
        temp_path[count++] = curr;
        curr = parent[curr];
    }

    // Reverse path to get start-to-end order
    *path_len = count;
    for (int i = 0; i < count; i++) {
        path[i] = temp_path[count - 1 - i];
    }

    if (log_output) {
        char temp[256] = "Dijkstra: Optimal Route Found: ";
        for (int i = 0; i < *path_len; i++) {
            strcat(temp, g->node_labels[path[i]]);
            if (i < *path_len - 1) strcat(temp, " -> ");
        }
        char dist_str[64];
        sprintf(dist_str, " (Total Distance: %d km).\n", dist[end]);
        strcat(temp, dist_str);
        strcat(log_output, temp);
    }

    return dist[end];
}

int bfs_alternate_route(Graph *g, int start, int end, int path[], int *path_len, char *log_output) {
    int queue[MAX_NODES];
    int front = 0, rear = 0;
    int visited[MAX_NODES] = {0};
    int parent[MAX_NODES];

    for (int i = 0; i < MAX_NODES; i++) {
        parent[i] = -1;
    }

    if (log_output) {
        char temp[128];
        sprintf(temp, "BFS: Starting alternate route exploration from '%s' to '%s'.\n", g->node_labels[start], g->node_labels[end]);
        strcat(log_output, temp);
    }

    // Enqueue start node
    queue[rear++] = start;
    visited[start] = 1;

    int found = 0;
    while (front < rear) {
        int u = queue[front++];
        
        if (log_output) {
            char temp[128];
            sprintf(temp, "BFS: Scanning queue, processing node '%s'.\n", g->node_labels[u]);
            strcat(log_output, temp);
        }

        if (u == end) {
            found = 1;
            break;
        }

        for (int v = 0; v < MAX_NODES; v++) {
            // Check if there is an edge and it is not blocked
            int edge_weight = g->adj_matrix[u][v];
            if (edge_weight > 0 && edge_weight < INF) {
                int is_blocked = (g->blocked_edges[u][v] == 1 || g->blocked_edges[v][u] == 1);
                
                if (!visited[v] && !is_blocked) {
                    queue[rear++] = v;
                    visited[v] = 1;
                    parent[v] = u;
                    if (log_output) {
                        char temp[128];
                        sprintf(temp, "BFS: Enqueued reachable node '%s' from '%s'.\n", g->node_labels[v], g->node_labels[u]);
                        strcat(log_output, temp);
                    }
                }
            }
        }
    }

    if (!found) {
        *path_len = 0;
        if (log_output) {
            strcat(log_output, "BFS: No alternate path exists. Network isolated!\n");
        }
        return 0;
    }

    // Reconstruct path
    int temp_path[MAX_NODES];
    int count = 0;
    int curr = end;
    while (curr != -1) {
        temp_path[count++] = curr;
        curr = parent[curr];
    }

    *path_len = count;
    for (int i = 0; i < count; i++) {
        path[i] = temp_path[count - 1 - i];
    }

    if (log_output) {
        char temp[256] = "BFS: Alternate Route Discovered (Fewest Hops): ";
        for (int i = 0; i < *path_len; i++) {
            strcat(temp, g->node_labels[path[i]]);
            if (i < *path_len - 1) strcat(temp, " -> ");
        }
        strcat(temp, ".\n");
        strcat(log_output, temp);
    }

    return 1;
}

void print_shortest_path(int path[], int path_len, int distance) {
    if (path_len == 0) {
        printf("No path available.\n");
        return;
    }
    printf("Path: ");
    for (int i = 0; i < path_len; i++) {
        printf("%d", path[i]);
        if (i < path_len - 1) printf(" -> ");
    }
    printf(" (Distance: %d km)\n", distance);
}

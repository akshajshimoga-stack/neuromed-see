#include "resource.h"
#include <stdio.h>
#include <string.h>

void init_resource_pool(ResourcePool *pool) {
    pool->count = 0;
}

void add_resource(ResourcePool *pool, int id, ResourceType type, const char *name, int location_node) {
    if (pool->count >= MAX_RESOURCES) return;
    MedicalResource *r = &pool->list[pool->count];
    r->id = id;
    r->type = type;
    r->location_node = location_node;
    r->is_available = 1;
    r->distance_from_patient = -1.0f;
    strcpy(r->name, name);
    
    if (type == AMBULANCE) strcpy(r->type_name, "Ambulance");
    else if (type == DOCTOR) strcpy(r->type_name, "Doctor");
    else if (type == ICU_BED) strcpy(r->type_name, "ICU Bed");
    
    pool->count++;
}

// Local Dijkstra implementation to calculate route distances for resource allocation
static int calculate_distance(int start, int end, int adj_matrix[6][6]) {
    int dist[6];
    int visited[6] = {0};
    
    for (int i = 0; i < 6; i++) {
        dist[i] = 999999; // Represents INF
    }
    dist[start] = 0;

    for (int count = 0; count < 6; count++) {
        int u = -1;
        int min = 999999;
        
        // Find min distance vertex
        for (int i = 0; i < 6; i++) {
            if (!visited[i] && dist[i] < min) {
                min = dist[i];
                u = i;
            }
        }
        if (u == -1) break;
        visited[u] = 1;

        // Update distance of adjacent vertices
        for (int v = 0; v < 6; v++) {
            // If there's an edge and it's not blocked (weight < 999999)
            if (!visited[v] && adj_matrix[u][v] > 0 && adj_matrix[u][v] < 999999) {
                if (dist[u] + adj_matrix[u][v] < dist[v]) {
                    dist[v] = dist[u] + adj_matrix[u][v];
                }
            }
        }
    }
    return dist[end];
}

int allocate_nearest_available_resource(ResourcePool *pool, ResourceType type, int patient_node, int adj_matrix[6][6], char *log_output) {
    int selected_idx = -1;
    int min_distance = 999999;

    // Greedy Search: find available resource of requested type with minimum distance to patient_node
    for (int i = 0; i < pool->count; i++) {
        MedicalResource *r = &pool->list[i];
        if (r->type == type && r->is_available) {
            int d = calculate_distance(r->location_node, patient_node, adj_matrix);
            
            // Log scan details
            if (log_output) {
                char temp[128];
                sprintf(temp, "Greedy Scan: Checked %s '%s' (Node %d) -> Distance to Patient (Node %d) is %d km.\n", 
                        r->type_name, r->name, r->location_node, patient_node, d);
                strcat(log_output, temp);
            }
            
            if (d < min_distance) {
                min_distance = d;
                selected_idx = i;
            }
        }
    }

    if (selected_idx != -1) {
        MedicalResource *r = &pool->list[selected_idx];
        r->is_available = 0; // Greedy choice made: allocate resource
        r->distance_from_patient = (float)min_distance;
        
        if (log_output) {
            char temp[128];
            sprintf(temp, "Greedy Allocation Success: Allocated %s '%s' (ID: %d) as it is the closest available (Distance: %d km).\n", 
                    r->type_name, r->name, r->id, min_distance);
            strcat(log_output, temp);
        }
        return r->id;
    }

    if (log_output) {
        char temp[128];
        sprintf(temp, "Greedy Allocation Failure: No available resources of type %d found!\n", type);
        strcat(log_output, temp);
    }
    return -1;
}

void print_resources(ResourcePool *pool) {
    printf("--- Resource Pool Status ---\n");
    for (int i = 0; i < pool->count; i++) {
        MedicalResource r = pool->list[i];
        printf("ID: %d | Type: %s | Name: %s | Location: %d | Available: %s\n", 
               r.id, r.type_name, r.name, r.location_node, r.is_available ? "YES" : "NO");
    }
}

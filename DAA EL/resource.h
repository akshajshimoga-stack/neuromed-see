#ifndef RESOURCE_H
#define RESOURCE_H

#define MAX_RESOURCES 20

typedef enum {
    AMBULANCE = 0,
    DOCTOR = 1,
    ICU_BED = 2
} ResourceType;

typedef struct {
    int id;
    ResourceType type;
    char type_name[30]; // "Ambulance", "Doctor", "ICU Bed"
    char name[50];
    int location_node;  // 0 to 5 (graph node index)
    float distance_from_patient; // Set dynamically during allocation
    int is_available;   // 1 = Available, 0 = Occupied
} MedicalResource;

typedef struct {
    MedicalResource list[MAX_RESOURCES];
    int count;
} ResourcePool;

/**
 * Purpose: Initialize the resource pool.
 * Input: Pointer to ResourcePool.
 * Output: None.
 * Complexity: O(1).
 */
void init_resource_pool(ResourcePool *pool);

/**
 * Purpose: Add a medical resource to the pool.
 * Input: Pointer to ResourcePool, ID, ResourceType, Name, Location Node Index.
 * Output: None.
 * Complexity: O(1).
 */
void add_resource(ResourcePool *pool, int id, ResourceType type, const char *name, int location_node);

/**
 * Purpose: Greedy allocation of nearest available resource of a specific type to a patient.
 * Input: Pointer to ResourcePool, ResourceType to allocate, patient node index, graph adjacency matrix.
 * Output: Resource ID allocated, or -1 if none available.
 * Complexity: O(n) where n is the number of resources in the pool.
 */
int allocate_nearest_available_resource(ResourcePool *pool, ResourceType type, int patient_node, int adj_matrix[6][6], char *log_output);

/**
 * Purpose: Print resources to console (useful for debug).
 * Input: Pointer to ResourcePool.
 * Output: None.
 * Complexity: O(n).
 */
void print_resources(ResourcePool *pool);

#endif // RESOURCE_H

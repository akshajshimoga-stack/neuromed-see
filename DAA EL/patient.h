#ifndef PATIENT_H
#define PATIENT_H

#define MAX_NAME_LEN 100
#define MAX_COND_LEN 100
#define MAX_HEAP_SIZE 50

typedef struct {
    int id;
    char name[MAX_NAME_LEN];
    int severity; // 1 to 5 (5 is most severe)
    char condition[MAX_COND_LEN];
    char location_name[50];
    int graph_node; // 0 to 5
    int allocated_ambulance_id;
    int allocated_doctor_id;
    int allocated_bed_id;
    int status; // 0 = Waiting, 1 = Under Treatment/Active, 2 = Resolved
} Patient;

typedef struct {
    Patient data[MAX_HEAP_SIZE];
    int size;
} PatientHeap;

/**
 * Purpose: Initialize the patient priority queue (Max Heap).
 * Input: Pointer to PatientHeap.
 * Output: None.
 * Complexity: O(1).
 */
void init_patient_heap(PatientHeap *heap);

/**
 * Purpose: Insert a new patient into the Max Heap.
 * Input: Pointer to PatientHeap, Patient struct, char pointer for logging operations.
 * Output: 1 if successful, 0 if heap overflow.
 * Complexity: O(log n).
 */
int insert_patient(PatientHeap *heap, Patient p, char *log_output);

/**
 * Purpose: Extract the highest priority patient (maximum severity) from the heap.
 * Input: Pointer to PatientHeap, char pointer for logging operations.
 * Output: The extracted Patient struct.
 * Complexity: O(log n).
 */
Patient extract_highest_priority_patient(PatientHeap *heap, char *log_output);

/**
 * Purpose: Restore the Max Heap property by moving a node up the tree.
 * Input: Pointer to PatientHeap, element index, char pointer for logging operations.
 * Output: None.
 * Complexity: O(log n).
 */
void heapify_up(PatientHeap *heap, int idx, char *log_output);

/**
 * Purpose: Restore the Max Heap property by moving a node down the tree.
 * Input: Pointer to PatientHeap, element index, char pointer for logging operations.
 * Output: None.
 * Complexity: O(log n).
 */
void heapify_down(PatientHeap *heap, int idx, char *log_output);

/**
 * Purpose: Search for a patient in the heap matching ID, name, or condition.
 * Input: Pointer to PatientHeap, query string, output array of Patient, max results limit.
 * Output: Number of matches found.
 * Complexity: O(n * m) where n is heap size and m is length of query string.
 */
int search_patient(PatientHeap *heap, const char *query, Patient *results, int max_results);

#endif // PATIENT_H

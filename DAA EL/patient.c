#include "patient.h"
#include <stdio.h>
#include <string.h>
#include <ctype.h>

void init_patient_heap(PatientHeap *heap) {
    heap->size = 0;
}

// Compare patients: returns 1 if p1 has higher priority than p2, -1 if lower, 0 if equal
static int compare_patients(Patient p1, Patient p2) {
    if (p1.severity > p2.severity) return 1;
    if (p1.severity < p2.severity) return -1;
    // Tie-breaker: FIFO using Patient ID (lower ID came first, so higher priority)
    if (p1.id < p2.id) return 1;
    if (p1.id > p2.id) return -1;
    return 0;
}

void heapify_up(PatientHeap *heap, int idx, char *log_output) {
    if (idx == 0) return;
    int parent = (idx - 1) / 2;
    if (compare_patients(heap->data[idx], heap->data[parent]) > 0) {
        // Swap
        Patient temp = heap->data[idx];
        heap->data[idx] = heap->data[parent];
        heap->data[parent] = temp;
        
        if (log_output) {
            char step[128];
            sprintf(step, "Heapify Up: Swapped node at index %d (Patient %s, Sev %d) with parent at index %d (Patient %s, Sev %d).\n", 
                    idx, temp.name, temp.severity, parent, heap->data[idx].name, heap->data[idx].severity);
            strcat(log_output, step);
        }
        
        heapify_up(heap, parent, log_output);
    }
}

void heapify_down(PatientHeap *heap, int idx, char *log_output) {
    int left = 2 * idx + 1;
    int right = 2 * idx + 2;
    int largest = idx;

    if (left < heap->size && compare_patients(heap->data[left], heap->data[largest]) > 0) {
        largest = left;
    }
    if (right < heap->size && compare_patients(heap->data[right], heap->data[largest]) > 0) {
        largest = right;
    }

    if (largest != idx) {
        Patient temp = heap->data[idx];
        heap->data[idx] = heap->data[largest];
        heap->data[largest] = temp;

        if (log_output) {
            char step[128];
            sprintf(step, "Heapify Down: Swapped node at index %d (Patient %s, Sev %d) with child at index %d (Patient %s, Sev %d).\n", 
                    idx, temp.name, temp.severity, largest, heap->data[idx].name, heap->data[idx].severity);
            strcat(log_output, step);
        }

        heapify_down(heap, largest, log_output);
    }
}

int insert_patient(PatientHeap *heap, Patient p, char *log_output) {
    if (heap->size >= MAX_HEAP_SIZE) {
        if (log_output) {
            strcat(log_output, "Error: Patient queue is full. Cannot insert patient.\n");
        }
        return 0;
    }
    heap->data[heap->size] = p;
    if (log_output) {
        char msg[128];
        sprintf(msg, "Inserted patient %s (ID: %d, Severity: %d) at index %d.\n", p.name, p.id, p.severity, heap->size);
        strcat(log_output, msg);
    }
    heapify_up(heap, heap->size, log_output);
    heap->size++;
    return 1;
}

Patient extract_highest_priority_patient(PatientHeap *heap, char *log_output) {
    Patient empty = {0};
    if (heap->size <= 0) {
        if (log_output) {
            strcat(log_output, "Error: Queue is empty. No patient to extract.\n");
        }
        return empty;
    }
    Patient root = heap->data[0];
    heap->size--;
    if (heap->size > 0) {
        heap->data[0] = heap->data[heap->size];
        if (log_output) {
            char msg[128];
            sprintf(msg, "Extracted highest priority patient %s (ID: %d, Severity: %d). Moved index %d to root.\n", 
                    root.name, root.id, root.severity, heap->size);
            strcat(log_output, msg);
        }
        heapify_down(heap, 0, log_output);
    } else {
        if (log_output) {
            char msg[128];
            sprintf(msg, "Extracted last remaining patient %s (ID: %d, Severity: %d). Queue is now empty.\n", 
                    root.name, root.id, root.severity);
            strcat(log_output, msg);
        }
    }
    return root;
}

// Case-insensitive substring search (Naive String Matching Algorithm: O(nm))
static int string_contains_naive(const char *text, const char *pattern) {
    int n = strlen(text);
    int m = strlen(pattern);
    if (m == 0) return 1;
    if (n < m) return 0;

    for (int i = 0; i <= n - m; i++) {
        int j;
        for (j = 0; j < m; j++) {
            char tc = tolower((unsigned char)text[i + j]);
            char pc = tolower((unsigned char)pattern[j]);
            if (tc != pc) break;
        }
        if (j == m) return 1; // Found match
    }
    return 0;
}

int search_patient(PatientHeap *heap, const char *query, Patient *results, int max_results) {
    int count = 0;
    char id_str[20];
    for (int i = 0; i < heap->size; i++) {
        Patient p = heap->data[i];
        sprintf(id_str, "%d", p.id);
        
        // Match query against ID, Name, or Condition using Naive search
        if (string_contains_naive(p.name, query) || 
            string_contains_naive(p.condition, query) || 
            string_contains_naive(id_str, query)) {
            if (count < max_results) {
                results[count++] = p;
            }
        }
    }
    return count;
}

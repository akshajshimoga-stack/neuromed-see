#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdarg.h>
#include <winsock2.h>
#include <ws2tcpip.h>

#include "patient.h"
#include "resource.h"
#include "graph.h"

#pragma comment(lib, "ws2_32.lib")

#define PORT 8080
#define BUFFER_SIZE 8192

// Structure to hold routing results (misions)
typedef struct {
    int id; // Patient ID
    Patient patient;
    int ambulance_id;
    int doctor_id;
    int bed_id;
    
    // Dijkstra Routes
    int route_to_patient[MAX_NODES];
    int route_to_patient_len;
    int route_to_patient_dist;
    
    int route_to_hospital[MAX_NODES];
    int route_to_hospital_len;
    int route_to_hospital_dist;

    // BFS Alternate Routes
    int alt_route_to_patient[MAX_NODES];
    int alt_route_to_patient_len;
    
    int alt_route_to_hospital[MAX_NODES];
    int alt_route_to_hospital_len;
} Mission;

// Global State
PatientHeap patient_heap;
ResourcePool resource_pool;
Graph city_graph;
Mission active_missions[50];
int mission_count = 0;
char system_logs[10240] = "";
int next_patient_id = 1001;

// Log function
void append_log(const char *format, ...) {
    char temp[12288];
    va_list args;
    va_start(args, format);
    vsnprintf(temp, sizeof(temp), format, args);
    va_end(args);

    // Make sure logs don't exceed buffer size
    if (strlen(system_logs) + strlen(temp) + 2 < sizeof(system_logs)) {
        strcat(system_logs, temp);
        strcat(system_logs, "\n");
    } else {
        // Clear half of logs if full
        strcpy(system_logs, "--- System Logs Trimmed ---\n");
        strcat(system_logs, temp);
        strcat(system_logs, "\n");
    }
    printf("%s\n", temp);
}

// System reset and demo data loader
void reset_system() {
    init_patient_heap(&patient_heap);
    init_resource_pool(&resource_pool);
    init_graph(&city_graph);
    
    mission_count = 0;
    next_patient_id = 1001;
    strcpy(system_logs, "");

    append_log("System initialized. Loading demo data...");

    // Set graph nodes
    set_node_label(&city_graph, 0, "Station 1");
    set_node_label(&city_graph, 1, "Main Street");
    set_node_label(&city_graph, 2, "Central Junction");
    set_node_label(&city_graph, 3, "Downtown Plaza");
    set_node_label(&city_graph, 4, "Park Avenue");
    set_node_label(&city_graph, 5, "Central Hospital");

    // Add graph edges (distances in km)
    add_edge(&city_graph, 0, 1, 4);
    add_edge(&city_graph, 0, 2, 3);
    add_edge(&city_graph, 1, 2, 2);
    add_edge(&city_graph, 1, 3, 5);
    add_edge(&city_graph, 2, 3, 7);
    add_edge(&city_graph, 2, 4, 4);
    add_edge(&city_graph, 3, 5, 3);
    add_edge(&city_graph, 4, 5, 6);
    add_edge(&city_graph, 1, 4, 8);
    add_edge(&city_graph, 3, 4, 2);

    // Load Resources
    add_resource(&resource_pool, 101, AMBULANCE, "Ambulance Alpha", 0); // At Station 1
    add_resource(&resource_pool, 102, AMBULANCE, "Ambulance Beta", 0);  // At Station 1
    add_resource(&resource_pool, 201, DOCTOR, "Dr. House", 5);          // At Hospital
    add_resource(&resource_pool, 301, ICU_BED, "ICU Bed #1", 5);         // At Hospital

    // Add Demo Patients
    char log_dummy[256] = "";
    Patient p1 = {next_patient_id++, "John Smith", 5, "Cardiac Arrest", "Central Junction", 2, -1, -1, -1, 0};
    insert_patient(&patient_heap, p1, log_dummy);

    Patient p2 = {next_patient_id++, "Sarah Johnson", 4, "Head Injury", "Downtown Plaza", 3, -1, -1, -1, 0};
    insert_patient(&patient_heap, p2, log_dummy);

    Patient p3 = {next_patient_id++, "Michael Chen", 3, "Breathing Difficulty", "Park Avenue", 4, -1, -1, -1, 0};
    insert_patient(&patient_heap, p3, log_dummy);

    Patient p4 = {next_patient_id++, "Emily Davis", 4, "Stroke Symptoms", "Main Street", 1, -1, -1, -1, 0};
    insert_patient(&patient_heap, p4, log_dummy);

    append_log("Demo data loaded: 4 patients, 4 resources, 6 graph nodes, 10 edges.");
}

// JSON parsing helpers
void json_get_string(const char *json, const char *key, char *dest, int max_len) {
    char search_key[64];
    sprintf(search_key, "\"%s\"", key);
    char *pos = strstr(json, search_key);
    if (!pos) {
        dest[0] = '\0';
        return;
    }
    pos = strchr(pos + strlen(search_key), ':');
    if (!pos) {
        dest[0] = '\0';
        return;
    }
    pos = strchr(pos, '"');
    if (!pos) {
        dest[0] = '\0';
        return;
    }
    pos++;
    int i = 0;
    while (*pos && *pos != '"' && i < max_len - 1) {
        dest[i++] = *pos++;
    }
    dest[i] = '\0';
}

int json_get_int(const char *json, const char *key) {
    char search_key[64];
    sprintf(search_key, "\"%s\"", key);
    char *pos = strstr(json, search_key);
    if (!pos) return -1;
    pos = strchr(pos + strlen(search_key), ':');
    if (!pos) return -1;
    pos++;
    while (*pos == ' ' || *pos == '\t' || *pos == '\r' || *pos == '\n') pos++;
    int val = 0;
    if (sscanf(pos, "%d", &val) == 1) {
        return val;
    }
    return -1;
}

void url_decode(char *dst, const char *src) {
    int i = 0, j = 0;
    while (src[i] && src[i] != '\0') {
        if (src[i] == '%' && src[i+1] && src[i+2]) {
            int val;
            sscanf(src + i + 1, "%2x", &val);
            dst[j++] = (char)val;
            i += 3;
        } else if (src[i] == '+') {
            dst[j++] = ' ';
            i++;
        } else {
            dst[j++] = src[i];
            i++;
        }
    }
    dst[j] = '\0';
}

// Build JSON representation of full system state
void build_state_json(char *buf) {
    int offset = sprintf(buf, "{\n");
    
    // 1. Graph Node Map and Connections
    offset += sprintf(buf + offset, "  \"graph\": {\n");
    offset += sprintf(buf + offset, "    \"num_nodes\": %d,\n", city_graph.num_nodes);
    offset += sprintf(buf + offset, "    \"nodes\": [\n");
    for (int i = 0; i < city_graph.num_nodes; i++) {
        offset += sprintf(buf + offset, "      {\"index\": %d, \"label\": \"%s\"}%s\n", 
                          i, city_graph.node_labels[i], (i == city_graph.num_nodes - 1) ? "" : ",");
    }
    offset += sprintf(buf + offset, "    ],\n");
    offset += sprintf(buf + offset, "    \"edges\": [\n");
    
    int first_edge = 1;
    for (int u = 0; u < city_graph.num_nodes; u++) {
        for (int v = u + 1; v < city_graph.num_nodes; v++) {
            if (city_graph.adj_matrix[u][v] < INF) {
                offset += sprintf(buf + offset, "%s      {\"u\": %d, \"v\": %d, \"weight\": %d, \"blocked\": %d}", 
                                  first_edge ? "" : ",\n", u, v, city_graph.adj_matrix[u][v], city_graph.blocked_edges[u][v]);
                first_edge = 0;
            }
        }
    }
    offset += sprintf(buf + offset, "\n    ]\n  },\n");

    // 2. Patient Heap priority queue
    offset += sprintf(buf + offset, "  \"heap\": [\n");
    for (int i = 0; i < patient_heap.size; i++) {
        Patient p = patient_heap.data[i];
        offset += sprintf(buf + offset, "    {\"id\": %d, \"name\": \"%s\", \"severity\": %d, \"condition\": \"%s\", \"location_name\": \"%s\", \"graph_node\": %d, \"status\": %d}%s\n",
                          p.id, p.name, p.severity, p.condition, p.location_name, p.graph_node, p.status, (i == patient_heap.size - 1) ? "" : ",");
    }
    offset += sprintf(buf + offset, "  ],\n");

    // 3. Medical Resources Pool
    offset += sprintf(buf + offset, "  \"resources\": [\n");
    for (int i = 0; i < resource_pool.count; i++) {
        MedicalResource r = resource_pool.list[i];
        offset += sprintf(buf + offset, "    {\"id\": %d, \"type\": %d, \"type_name\": \"%s\", \"name\": \"%s\", \"location_node\": %d, \"distance\": %.1f, \"available\": %d}%s\n",
                          r.id, r.type, r.type_name, r.name, r.location_node, r.distance_from_patient, r.is_available, (i == resource_pool.count - 1) ? "" : ",");
    }
    offset += sprintf(buf + offset, "  ],\n");

    // 4. Mission History
    offset += sprintf(buf + offset, "  \"missions\": [\n");
    for (int i = 0; i < mission_count; i++) {
        Mission m = active_missions[i];
        offset += sprintf(buf + offset, "    {\n");
        offset += sprintf(buf + offset, "      \"id\": %d,\n", m.id);
        offset += sprintf(buf + offset, "      \"patient_name\": \"%s\",\n", m.patient.name);
        offset += sprintf(buf + offset, "      \"severity\": %d,\n", m.patient.severity);
        offset += sprintf(buf + offset, "      \"condition\": \"%s\",\n", m.patient.condition);
        offset += sprintf(buf + offset, "      \"location_node\": %d,\n", m.patient.graph_node);
        offset += sprintf(buf + offset, "      \"ambulance_id\": %d,\n", m.ambulance_id);
        offset += sprintf(buf + offset, "      \"doctor_id\": %d,\n", m.doctor_id);
        offset += sprintf(buf + offset, "      \"bed_id\": %d,\n", m.bed_id);
        
        offset += sprintf(buf + offset, "      \"route_to_patient\": [");
        for (int k = 0; k < m.route_to_patient_len; k++) {
            offset += sprintf(buf + offset, "%d%s", m.route_to_patient[k], (k == m.route_to_patient_len - 1) ? "" : ", ");
        }
        offset += sprintf(buf + offset, "],\n");
        offset += sprintf(buf + offset, "      \"route_to_patient_dist\": %d,\n", m.route_to_patient_dist);

        offset += sprintf(buf + offset, "      \"route_to_hospital\": [");
        for (int k = 0; k < m.route_to_hospital_len; k++) {
            offset += sprintf(buf + offset, "%d%s", m.route_to_hospital[k], (k == m.route_to_hospital_len - 1) ? "" : ", ");
        }
        offset += sprintf(buf + offset, "],\n");
        offset += sprintf(buf + offset, "      \"route_to_hospital_dist\": %d,\n", m.route_to_hospital_dist);

        offset += sprintf(buf + offset, "      \"alt_route_to_patient\": [");
        for (int k = 0; k < m.alt_route_to_patient_len; k++) {
            offset += sprintf(buf + offset, "%d%s", m.alt_route_to_patient[k], (k == m.alt_route_to_patient_len - 1) ? "" : ", ");
        }
        offset += sprintf(buf + offset, "],\n");

        offset += sprintf(buf + offset, "      \"alt_route_to_hospital\": [");
        for (int k = 0; k < m.alt_route_to_hospital_len; k++) {
            offset += sprintf(buf + offset, "%d%s", m.alt_route_to_hospital[k], (k == m.alt_route_to_hospital_len - 1) ? "" : ", ");
        }
        offset += sprintf(buf + offset, "],\n");
        
        offset += sprintf(buf + offset, "      \"status\": %d\n", m.patient.status);
        offset += sprintf(buf + offset, "    }%s\n", (i == mission_count - 1) ? "" : ",");
    }
    offset += sprintf(buf + offset, "  ],\n");

    // Escape raw system logs for JSON
    char escaped_logs[12288] = "";
    int log_len = strlen(system_logs);
    int esc_idx = 0;
    for (int i = 0; i < log_len && esc_idx < 12000; i++) {
        if (system_logs[i] == '\n') {
            escaped_logs[esc_idx++] = '\\';
            escaped_logs[esc_idx++] = 'n';
        } else if (system_logs[i] == '\r') {
            // ignore
        } else if (system_logs[i] == '\"') {
            escaped_logs[esc_idx++] = '\\';
            escaped_logs[esc_idx++] = '\"';
        } else {
            escaped_logs[esc_idx++] = system_logs[i];
        }
    }
    escaped_logs[esc_idx] = '\0';

    // 5. System status
    offset += sprintf(buf + offset, "  \"system_status\": {\n");
    offset += sprintf(buf + offset, "    \"heap_active\": 1,\n");
    offset += sprintf(buf + offset, "    \"greedy_active\": 1,\n");
    offset += sprintf(buf + offset, "    \"dijkstra_active\": 1,\n");
    offset += sprintf(buf + offset, "    \"bfs_active\": 1\n");
    offset += sprintf(buf + offset, "  },\n");

    offset += sprintf(buf + offset, "  \"logs\": \"%s\"\n", escaped_logs);
    offset += sprintf(buf + offset, "}\n");
}

// Serve static HTML/CSS/JS files
void serve_static_file(SOCKET client_socket, const char *file_path, const char *content_type) {
    FILE *file = fopen(file_path, "rb");
    if (file == NULL) {
        printf("File not found: %s\n", file_path);
        char response[] = "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n";
        send(client_socket, response, strlen(response), 0);
        return;
    }
    
    // Get file size
    fseek(file, 0, SEEK_END);
    long file_size = ftell(file);
    fseek(file, 0, SEEK_SET);
    
    // Headers
    char headers[512];
    sprintf(headers, "HTTP/1.1 200 OK\r\n"
                     "Content-Type: %s\r\n"
                     "Content-Length: %ld\r\n"
                     "Access-Control-Allow-Origin: *\r\n"
                     "Connection: close\r\n\r\n", content_type, file_size);
    send(client_socket, headers, strlen(headers), 0);
    
    // Read and send data in chunks
    char buffer[4096];
    size_t bytes_read;
    while ((bytes_read = fread(buffer, 1, sizeof(buffer), file)) > 0) {
        send(client_socket, buffer, bytes_read, 0);
    }
    
    fclose(file);
}

// Client handler
void handle_client(SOCKET client_socket) {
    // Set receive timeout of 100ms to avoid blocking on idle Keep-Alive connections
    DWORD timeout = 100;
    setsockopt(client_socket, SOL_SOCKET, SO_RCVTIMEO, (const char*)&timeout, sizeof(timeout));

    char recv_buffer[BUFFER_SIZE];
    int bytes_received = recv(client_socket, recv_buffer, sizeof(recv_buffer) - 1, 0);
    if (bytes_received <= 0) {
        closesocket(client_socket);
        return;
    }
    recv_buffer[bytes_received] = '\0';

    // Parse Request Method and Path
    char method[10] = "";
    char path[512] = "";
    if (sscanf(recv_buffer, "%s %511s", method, path) < 2) {
        closesocket(client_socket);
        return;
    }

    // CORS preflight OPTIONS request
    if (strcmp(method, "OPTIONS") == 0) {
        char response[] = "HTTP/1.1 204 No Content\r\n"
                          "Access-Control-Allow-Origin: *\r\n"
                          "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n"
                          "Access-Control-Allow-Headers: Content-Type\r\n"
                          "Connection: close\r\n\r\n";
        send(client_socket, response, strlen(response), 0);
        closesocket(client_socket);
        return;
    }

    // Router
    char route[512] = "";
    char *query_ptr = strchr(path, '?');
    if (query_ptr) {
        int route_len = query_ptr - path;
        strncpy(route, path, route_len);
        route[route_len] = '\0';
    } else {
        strcpy(route, path);
    }

    // GET Routing
    if (strcmp(method, "GET") == 0) {
        if (strcmp(route, "/") == 0 || strcmp(route, "/index.html") == 0) {
            serve_static_file(client_socket, "web/index.html", "text/html");
        } else if (strcmp(route, "/style.css") == 0) {
            serve_static_file(client_socket, "web/style.css", "text/css");
        } else if (strcmp(route, "/app.js") == 0) {
            serve_static_file(client_socket, "web/app.js", "application/javascript");
        } else if (strcmp(route, "/api/state") == 0) {
            char *json_buf = malloc(32768);
            if (json_buf) {
                build_state_json(json_buf);
                char headers[256];
                sprintf(headers, "HTTP/1.1 200 OK\r\n"
                                 "Content-Type: application/json\r\n"
                                 "Content-Length: %d\r\n"
                                 "Access-Control-Allow-Origin: *\r\n"
                                 "Connection: close\r\n\r\n", (int)strlen(json_buf));
                send(client_socket, headers, strlen(headers), 0);
                send(client_socket, json_buf, strlen(json_buf), 0);
                free(json_buf);
            }
        } else if (strcmp(route, "/api/patient/search") == 0) {
            // Extract search query
            char query_raw[100] = "";
            char query[100] = "";
            char *q_pos = strstr(path, "q=");
            if (q_pos) {
                q_pos += 2;
                int k = 0;
                while (q_pos[k] && q_pos[k] != ' ' && q_pos[k] != '&' && k < 99) {
                    query_raw[k] = q_pos[k];
                    k++;
                }
                query_raw[k] = '\0';
                url_decode(query, query_raw);
            }
            
            // Perform match
            Patient search_results[MAX_HEAP_SIZE];
            int match_count = search_patient(&patient_heap, query, search_results, MAX_HEAP_SIZE);
            
            // Build simple response JSON
            char *json_buf = malloc(16384);
            if (json_buf) {
                int offset = sprintf(json_buf, "[\n");
                for (int i = 0; i < match_count; i++) {
                    Patient p = search_results[i];
                    offset += sprintf(json_buf + offset, "  {\"id\": %d, \"name\": \"%s\", \"severity\": %d, \"condition\": \"%s\", \"location_name\": \"%s\", \"graph_node\": %d, \"status\": %d}%s\n",
                                      p.id, p.name, p.severity, p.condition, p.location_name, p.graph_node, p.status, (i == match_count - 1) ? "" : ",");
                }
                offset += sprintf(json_buf + offset, "]\n");
                
                char headers[256];
                sprintf(headers, "HTTP/1.1 200 OK\r\n"
                                 "Content-Type: application/json\r\n"
                                 "Content-Length: %d\r\n"
                                 "Access-Control-Allow-Origin: *\r\n"
                                 "Connection: close\r\n\r\n", (int)strlen(json_buf));
                send(client_socket, headers, strlen(headers), 0);
                send(client_socket, json_buf, strlen(json_buf), 0);
                free(json_buf);
            }
        } else {
            char response[] = "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n";
            send(client_socket, response, strlen(response), 0);
        }
    }
    // POST Routing
    else if (strcmp(method, "POST") == 0) {
        char *body = strstr(recv_buffer, "\r\n\r\n");
        if (body) {
            body += 4;
        } else {
            body = "";
        }

        if (strcmp(route, "/api/patient/add") == 0) {
            Patient p;
            p.id = next_patient_id++;
            json_get_string(body, "name", p.name, MAX_NAME_LEN);
            p.severity = json_get_int(body, "severity");
            json_get_string(body, "condition", p.condition, MAX_COND_LEN);
            p.graph_node = json_get_int(body, "location");
            p.allocated_ambulance_id = -1;
            p.allocated_doctor_id = -1;
            p.allocated_bed_id = -1;
            p.status = 0; // Waiting
            
            if (p.graph_node >= 0 && p.graph_node < MAX_NODES) {
                strcpy(p.location_name, city_graph.node_labels[p.graph_node]);
            } else {
                strcpy(p.location_name, "Unknown");
            }

            char heap_log[1024] = "";
            int success = insert_patient(&patient_heap, p, heap_log);

            if (success) {
                append_log("--- NEW PATIENT INBOUND ---");
                append_log("%s", heap_log);
                
                char res_json[] = "HTTP/1.1 200 OK\r\n"
                                  "Content-Type: application/json\r\n"
                                  "Access-Control-Allow-Origin: *\r\n"
                                  "Connection: close\r\n"
                                  "Content-Length: 18\r\n\r\n"
                                  "{\"success\":true}";
                send(client_socket, res_json, strlen(res_json), 0);
            } else {
                char res_json[] = "HTTP/1.1 400 Bad Request\r\n"
                                  "Content-Type: application/json\r\n"
                                  "Access-Control-Allow-Origin: *\r\n"
                                  "Connection: close\r\n"
                                  "Content-Length: 33\r\n\r\n"
                                  "{\"success\":false,\"error\":\"Full\"}";
                send(client_socket, res_json, strlen(res_json), 0);
            }
        }
        else if (strcmp(route, "/api/patient/process") == 0) {
            if (patient_heap.size == 0) {
                char response[] = "HTTP/1.1 400 Bad Request\r\n"
                                  "Content-Type: application/json\r\n"
                                  "Access-Control-Allow-Origin: *\r\n"
                                  "Connection: close\r\n"
                                  "Content-Length: 35\r\n\r\n"
                                  "{\"error\":\"No patients in queue.\"}";
                send(client_socket, response, strlen(response), 0);
            } else {
                char processing_log[4096] = "";
                append_log("--- DISPATCH EMERGENCY MISSION ---");
                
                Patient p = extract_highest_priority_patient(&patient_heap, processing_log);
                
                // Greedy resource allocation
                int amb_id = allocate_nearest_available_resource(&resource_pool, AMBULANCE, p.graph_node, city_graph.adj_matrix, processing_log);
                int doc_id = allocate_nearest_available_resource(&resource_pool, DOCTOR, p.graph_node, city_graph.adj_matrix, processing_log);
                int bed_id = allocate_nearest_available_resource(&resource_pool, ICU_BED, p.graph_node, city_graph.adj_matrix, processing_log);
                
                p.allocated_ambulance_id = amb_id;
                p.allocated_doctor_id = doc_id;
                p.allocated_bed_id = bed_id;
                p.status = 1; // Active mission
                
                Mission m;
                m.id = p.id;
                m.patient = p;
                m.ambulance_id = amb_id;
                m.doctor_id = doc_id;
                m.bed_id = bed_id;
                
                // Locate allocated ambulance node
                int amb_node = 0; // Default to Station 1
                if (amb_id != -1) {
                    for (int k = 0; k < resource_pool.count; k++) {
                        if (resource_pool.list[k].id == amb_id) {
                            amb_node = resource_pool.list[k].location_node;
                            break;
                        }
                    }
                }
                
                // Route optimization: Dijkstra
                m.route_to_patient_dist = dijkstra_shortest_path(&city_graph, amb_node, p.graph_node, m.route_to_patient, &m.route_to_patient_len, processing_log);
                m.route_to_hospital_dist = dijkstra_shortest_path(&city_graph, p.graph_node, 5, m.route_to_hospital, &m.route_to_hospital_len, processing_log);
                
                // Route optimization: BFS alternate route
                bfs_alternate_route(&city_graph, amb_node, p.graph_node, m.alt_route_to_patient, &m.alt_route_to_patient_len, processing_log);
                bfs_alternate_route(&city_graph, p.graph_node, 5, m.alt_route_to_hospital, &m.alt_route_to_hospital_len, processing_log);
                
                active_missions[mission_count++] = m;
                
                append_log("%s", processing_log);
                append_log("Mission #%d dispatched for Patient '%s'.", m.id, p.name);
                
                char res_json[] = "HTTP/1.1 200 OK\r\n"
                                  "Content-Type: application/json\r\n"
                                  "Access-Control-Allow-Origin: *\r\n"
                                  "Connection: close\r\n"
                                  "Content-Length: 18\r\n\r\n"
                                  "{\"success\":true}";
                send(client_socket, res_json, strlen(res_json), 0);
            }
        }
        else if (strcmp(route, "/api/mission/resolve") == 0) {
            int m_id = json_get_int(body, "id");
            int found_idx = -1;
            for (int k = 0; k < mission_count; k++) {
                if (active_missions[k].id == m_id) {
                    found_idx = k;
                    break;
                }
            }
            if (found_idx != -1) {
                active_missions[found_idx].patient.status = 2; // Resolved
                
                // Release ambulance
                int amb_id = active_missions[found_idx].ambulance_id;
                if (amb_id != -1) {
                    for (int r_idx = 0; r_idx < resource_pool.count; r_idx++) {
                        if (resource_pool.list[r_idx].id == amb_id) {
                            resource_pool.list[r_idx].is_available = 1;
                            resource_pool.list[r_idx].distance_from_patient = -1.0f;
                            break;
                        }
                    }
                }
                
                // Release doctor
                int doc_id = active_missions[found_idx].doctor_id;
                if (doc_id != -1) {
                    for (int r_idx = 0; r_idx < resource_pool.count; r_idx++) {
                        if (resource_pool.list[r_idx].id == doc_id) {
                            resource_pool.list[r_idx].is_available = 1;
                            resource_pool.list[r_idx].distance_from_patient = -1.0f;
                            break;
                        }
                    }
                }
                
                // Release bed
                int bed_id = active_missions[found_idx].bed_id;
                if (bed_id != -1) {
                    for (int r_idx = 0; r_idx < resource_pool.count; r_idx++) {
                        if (resource_pool.list[r_idx].id == bed_id) {
                            resource_pool.list[r_idx].is_available = 1;
                            resource_pool.list[r_idx].distance_from_patient = -1.0f;
                            break;
                        }
                    }
                }
                
                append_log("--- MISSION COMPLETED ---");
                append_log("Mission #%d for Patient '%s' has been marked RESOLVED. All resources returned to pool.", m_id, active_missions[found_idx].patient.name);
                
                char res_json[] = "HTTP/1.1 200 OK\r\n"
                                  "Content-Type: application/json\r\n"
                                  "Access-Control-Allow-Origin: *\r\n"
                                  "Connection: close\r\n"
                                  "Content-Length: 18\r\n\r\n"
                                  "{\"success\":true}";
                send(client_socket, res_json, strlen(res_json), 0);
            } else {
                char response[] = "HTTP/1.1 400 Bad Request\r\n"
                                  "Content-Type: application/json\r\n"
                                  "Access-Control-Allow-Origin: *\r\n"
                                  "Connection: close\r\n"
                                  "Content-Length: 29\r\n\r\n"
                                  "{\"error\":\"Mission not found\"}";
                send(client_socket, response, strlen(response), 0);
            }
        }
        else if (strcmp(route, "/api/edge/toggle") == 0) {
            int u = json_get_int(body, "u");
            int v = json_get_int(body, "v");
            if (u >= 0 && u < MAX_NODES && v >= 0 && v < MAX_NODES) {
                city_graph.blocked_edges[u][v] = !city_graph.blocked_edges[u][v];
                city_graph.blocked_edges[v][u] = city_graph.blocked_edges[u][v];
                
                append_log("--- ROAD CLOSURE/OPENING UPDATE ---");
                append_log("Road between '%s' and '%s' is now %s.", 
                           city_graph.node_labels[u], city_graph.node_labels[v],
                           city_graph.blocked_edges[u][v] ? "BLOCKED" : "OPERATIONAL");
                
                char res_json[] = "HTTP/1.1 200 OK\r\n"
                                  "Content-Type: application/json\r\n"
                                  "Access-Control-Allow-Origin: *\r\n"
                                  "Connection: close\r\n"
                                  "Content-Length: 18\r\n\r\n"
                                  "{\"success\":true}";
                send(client_socket, res_json, strlen(res_json), 0);
            } else {
                char response[] = "HTTP/1.1 400 Bad Request\r\n"
                                  "Content-Type: application/json\r\n"
                                  "Access-Control-Allow-Origin: *\r\n"
                                  "Connection: close\r\n"
                                  "Content-Length: 29\r\n\r\n"
                                  "{\"error\":\"Invalid node index\"}";
                send(client_socket, response, strlen(response), 0);
            }
        }
        else if (strcmp(route, "/api/reset") == 0) {
            reset_system();
            char res_json[] = "HTTP/1.1 200 OK\r\n"
                              "Content-Type: application/json\r\n"
                              "Access-Control-Allow-Origin: *\r\n"
                              "Connection: close\r\n"
                              "Content-Length: 18\r\n\r\n"
                              "{\"success\":true}";
            send(client_socket, res_json, strlen(res_json), 0);
        } else {
            char response[] = "HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n";
            send(client_socket, response, strlen(response), 0);
        }
    } else {
        char response[] = "HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n";
        send(client_socket, response, strlen(response), 0);
    }
    
    closesocket(client_socket);
}

int main() {
    // Initialize winsock
    WSADATA wsaData;
    if (WSAStartup(MAKEWORD(2, 2), &wsaData) != 0) {
        printf("WSAStartup failed.\n");
        return 1;
    }

    // Set up global arrays/data
    reset_system();

    // Create listening socket
    SOCKET listen_socket = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (listen_socket == INVALID_SOCKET) {
        printf("Error creating socket: %d\n", WSAGetLastError());
        WSACleanup();
        return 1;
    }

    struct sockaddr_in server_addr;
    server_addr.sin_family = AF_INET;
    server_addr.sin_addr.s_addr = htonl(INADDR_ANY);
    server_addr.sin_port = htons(PORT);

    // Bind socket
    if (bind(listen_socket, (struct sockaddr*)&server_addr, sizeof(server_addr)) == SOCKET_ERROR) {
        printf("Bind failed with error: %d\n", WSAGetLastError());
        closesocket(listen_socket);
        WSACleanup();
        return 1;
    }

    // Listen
    if (listen(listen_socket, SOMAXCONN) == SOCKET_ERROR) {
        printf("Listen failed with error: %d\n", WSAGetLastError());
        closesocket(listen_socket);
        WSACleanup();
        return 1;
    }

    printf("\n=======================================================\n");
    printf("   NEUROMED: Healthcare Routing & Resource Engine\n");
    printf("   Web Dashboard available at http://localhost:%d\n", PORT);
    printf("=======================================================\n\n");

    // Accept connections loop
    while (1) {
        SOCKET client_socket = accept(listen_socket, NULL, NULL);
        if (client_socket != INVALID_SOCKET) {
            handle_client(client_socket);
        } else {
            printf("Accept failed: %d\n", WSAGetLastError());
        }
    }

    // Cleanup (though we loop forever)
    closesocket(listen_socket);
    WSACleanup();
    return 0;
}

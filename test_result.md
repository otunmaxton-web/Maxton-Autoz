#====================================================================================================
# START - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================

# THIS SECTION CONTAINS CRITICAL TESTING INSTRUCTIONS FOR BOTH AGENTS
# BOTH MAIN_AGENT AND TESTING_AGENT MUST PRESERVE THIS ENTIRE BLOCK

# Communication Protocol:
# If the `testing_agent` is available, main agent should delegate all testing tasks to it.
#
# You have access to a file called `test_result.md`. This file contains the complete testing state
# and history, and is the primary means of communication between main and the testing agent.
#
# Main and testing agents must follow this exact format to maintain testing data. 
# The testing data must be entered in yaml format Below is the data structure:
# 
## user_problem_statement: {problem_statement}
## backend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.py"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## frontend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.js"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## metadata:
##   created_by: "main_agent"
##   version: "1.0"
##   test_sequence: 0
##   run_ui: false
##
## test_plan:
##   current_focus:
##     - "Task name 1"
##     - "Task name 2"
##   stuck_tasks:
##     - "Task name with persistent issues"
##   test_all: false
##   test_priority: "high_first"  # or "sequential" or "stuck_first"
##
## agent_communication:
##     -agent: "main"  # or "testing" or "user"
##     -message: "Communication message between agents"

# Protocol Guidelines for Main agent
#
# 1. Update Test Result File Before Testing:
#    - Main agent must always update the `test_result.md` file before calling the testing agent
#    - Add implementation details to the status_history
#    - Set `needs_retesting` to true for tasks that need testing
#    - Update the `test_plan` section to guide testing priorities
#    - Add a message to `agent_communication` explaining what you've done
#
# 2. Incorporate User Feedback:
#    - When a user provides feedback that something is or isn't working, add this information to the relevant task's status_history
#    - Update the working status based on user feedback
#    - If a user reports an issue with a task that was marked as working, increment the stuck_count
#    - Whenever user reports issue in the app, if we have testing agent and task_result.md file so find the appropriate task for that and append in status_history of that task to contain the user concern and problem as well 
#
# 3. Track Stuck Tasks:
#    - Monitor which tasks have high stuck_count values or where you are fixing same issue again and again, analyze that when you read task_result.md
#    - For persistent issues, use websearch tool to find solutions
#    - Pay special attention to tasks in the stuck_tasks list
#    - When you fix an issue with a stuck task, don't reset the stuck_count until the testing agent confirms it's working
#
# 4. Provide Context to Testing Agent:
#    - When calling the testing agent, provide clear instructions about:
#      - Which tasks need testing (reference the test_plan)
#      - Any authentication details or configuration needed
#      - Specific test scenarios to focus on
#      - Any known issues or edge cases to verify
#
# 5. Call the testing agent with specific instructions referring to test_result.md
#
# IMPORTANT: Main agent must ALWAYS update test_result.md BEFORE calling the testing agent, as it relies on this file to understand what to test next.

#====================================================================================================
# END - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================



#====================================================================================================
# Testing Data - Main Agent and testing sub agent both should log testing data below this section
#====================================================================================================

frontend:
  - task: "Customer Vehicles Screen — banking-app polish"
    implemented: true
    working: "NA"
    file: "/app/frontend/app/(customer)/vehicles.tsx"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
      - working: "NA"
        agent: "main"
        comment: "Rewrote vehicles screen to match banking-app symmetry. Hero (Navy/White) with chevron-back + car-sport brand icon + 'My garage' title + dynamic vehicles-saved pill. VEHICLES section with empty state card (icon + title + sub) OR list of vehicle rows (car icon, year/make/model, PRIMARY pill on first item, plate chip + color, trash icon delete with confirm dialog). ADD A VEHICLE form card with 2-col Make/Model, 2-col Year (numeric, 4-digit max)/Color, 6 color swatches (quick-pick), full-width Plate (auto-uppercase), submit button with + icon. Pull-to-refresh. KeyboardAvoidingView. Semantic theme tokens throughout. testIDs preserved: vehicles-screen, nav-back, vehicle-<id>, del-<id>, form-make/model/year/color/plate, add-vehicle-submit."

  - task: "Provider Verification Screen — banking-app polish"
    implemented: true
    working: "NA"
    file: "/app/frontend/app/(provider)/verification.tsx"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
      - working: "NA"
        agent: "main"
        comment: "Rewrote verification screen to match banking-app symmetry. Hero (Navy/White) with chevron-back + shield-checkmark brand icon + 'Pro verification' title + subtitle + inline PROGRESS BAR (X/5 documents approved · Y%). Replaced all emoji icons with Ionicons (card-outline, id-card-outline, document-text-outline, shield-checkmark-outline, camera-outline, cloud-upload-outline, lock-closed-outline, etc.). STATUS section with semantic-colored status card (not_started/pending/approved/rejected). REQUIRED DOCUMENTS section with 5 doc cards: each has Ionicon + title + desc + tinted status pill (color-coded), labeled number input (auto-uppercase), labeled expiry input, dynamic expiry validity row (expired/expires-soon/valid days), navy 'Upload photo' button (renders 'Re-upload' if previous attempt, 'Approved' grey if approved). DATA SECURITY tip card with lock icon + apostrophes safely escaped. Pull-to-refresh + KeyboardAvoidingView. All testIDs preserved: verification-screen, nav-back, doc-<key>, num-<key>, exp-<key>, upload-<key>."
    implemented: true
    working: "NA"
    file: "/app/frontend/app/(customer)/home.tsx"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
      - working: "NA"
        agent: "main"
        comment: "Rebuilt /app/frontend/app/(customer)/home.tsx into a 10-section dashboard: (1) Greeting + Vehicle pill, (2) Emergency Request CTA (Request towing now), (3) Quick Service tiles (Tow/Battery/Tire/Lockout), (4) Availability & ETA strip (X pros nearby · avg ETA), (5) Active Request tracking card (renders only when an open booking exists), (6) Vehicle Health card (renders only when primaryVehicle exists; 4 telematics rows), (7) Browse Services list, (8) Rental Availability with type chips, (9) Membership/Promotions card, (10) Recent Activity list (renders only when bookings exist) + trust footer. Uses semantic theme tokens (colors.bg/surface/primary/textDim/borderSoft) so light & dark themes both work. Verified via screenshot at 390x844 after login with test@maxton.com — Greeting/Vehicle pill/CTA/Quick tiles/Pros nearby strip/Browse Services list/Rental Availability/Membership/Trust footer all render correctly. Sections 5,6,10 are conditional. Needs frontend testing_agent verification of: visual render, navigation from CTA + Quick tiles + Service rows + Rental + Recent activity, theme parity, and no console errors."

metadata:
  created_by: "main_agent"
  version: "1.0"
  test_sequence: 1
  run_ui: true

test_plan:
  current_focus:
    - "Customer Home Page - 10 Section Dashboard"
  stuck_tasks: []
  test_all: false
  test_priority: "high_first"

agent_communication:
  - agent: "main"
    message: "Customer Home page restructured into 10 sections per user spec. Please test the new /app/frontend/app/(customer)/home.tsx end-to-end on web preview (localhost:3000): login as test@maxton.com / Password123! → land on home → verify all 10 sections render (note: Active Request, Vehicle Health, Recent Activity sections only show when respective data exists; this account has no active booking and no vehicle, so those may be hidden — that is expected). Validate navigation: Emergency CTA → booking with emergency=1; Quick tiles (Tow/Battery/Tire/Lockout) → booking; Browse Service rows → booking; Rental card → booking(car_rental); Search & chat pill → /max; Add your vehicle pill → /(customer)/vehicles; History See all → /(customer)/history. Confirm no overflow/overlap, semantic theme tokens applied (light + dark), and no red error overlays. Credentials in /app/memory/test_credentials.md."

Act as a senior full-stack software developer, UI/UX designer, construction project-controls specialist, and research-prototype developer.

Create a complete, polished, interactive, responsive web-based software prototype for my Master of Engineering thesis titled:

“Development and Evaluation of Web-Based Software for Schedule, Cost, and Procurement Monitoring among Small Construction Contractors”

The software shall be called:

PMS

Meaning:

Project Monitoring System

Use the tagline:

“Plan. Monitor. Control.”

Do not ask me follow-up questions. Make reasonable professional decisions based on the requirements below and generate the complete working application in one response.

# 1. CRITICAL OUTPUT REQUIREMENT

Do not provide only:

* A written description
* A wireframe
* A design concept
* A development plan
* Pseudocode
* Partial code
* An incomplete dashboard
* A static website

Generate the complete, interactive software prototype.

If your environment supports artifacts, generate the application as a working artifact.

If the environment supports only one code file, place all components, sample data, styles, functions, and application logic in one complete file.

If multiple files are supported, use a clean and understandable project structure.

Before completing the output, verify that:

* The application compiles.
* The application opens successfully.
* All imports are valid.
* No variables or functions are undefined.
* Navigation works.
* Forms validate user input.
* Buttons perform meaningful actions.
* Charts display correctly.
* Schedule, cost, and procurement information is integrated.
* Status calculations work.
* The traffic-light status system works.
* The application is responsive.
* All icons use one consistent icon library.
* Data persists using localStorage when practical.
* The result is professional enough for a Master of Engineering thesis defense.

# 2. RESEARCH AND SOFTWARE PURPOSE

PMS is a web-based construction project-monitoring system intended for small construction contractors.

It must integrate three primary project-control areas:

1. Schedule monitoring
2. Cost monitoring
3. Procurement monitoring

The software must address the problem of construction project information being maintained in separate:

* Spreadsheets
* Printed schedules
* Handwritten site records
* Accounting files
* Purchase orders
* Delivery receipts
* Progress photographs
* Email messages
* Messaging applications
* Manually prepared reports

PMS should provide one centralized platform where project personnel can record, update, connect, evaluate, and report schedule, cost, and procurement information.

The software should help users answer the following questions:

* Is the project ahead of schedule, on schedule, at risk, or delayed?
* Which activities are delayed?
* What caused each delay?
* Which delayed activities affect other activities?
* What is the approved budget?
* What are the actual and committed costs?
* Is the project likely to exceed its budget?
* Which materials are required for upcoming activities?
* Have the required materials been requested, ordered, delivered, and accepted?
* Will a procurement delay affect the project schedule?
* Which issues require management attention?
* What corrective actions have been assigned?
* What is the overall condition of the project?

# 3. DEVELOPMENT CONTEXT

The prototype will use anonymized historical project records from a completed construction project:

“Six-Storey Norbert Building Retrofitting Project”

This project must be presented as an anonymized demonstration case dataset.

The prototype data may include:

* Project activities
* Planned and actual dates
* Progress percentages
* Activity dependencies
* Project budget
* Cost categories
* Purchase orders
* Material requests
* Supplier records
* Required delivery dates
* Actual delivery dates
* Progress records
* Issues
* Corrective actions
* Project reports

Display a notice stating:

“This software contains fictionalized and anonymized demonstration data prepared for academic research. It must not be interpreted as an official record of the actual project.”

Do not include confidential personal, supplier, contractual, or financial information.

# 4. TECHNICAL REQUIREMENTS

Build the prototype using:

* React
* Tailwind CSS
* Lucide React icons
* Recharts for graphs and dashboards
* Reusable React components
* Responsive layouts
* Local component state
* localStorage for practical data persistence

The application must:

* Work without a backend.
* Work without an external database.
* Work without API keys.
* Use realistic sample construction-project data.
* Support desktop, tablet, and mobile layouts.
* Save edited data locally.
* Allow the demo data to be reset.
* Avoid Lorem Ipsum.
* Avoid copyrighted company logos.
* Avoid copyrighted images.
* Use proper labels and construction terminology.
* Use consistent date and currency formats.
* Use Philippine peso as the default currency: PHP or ₱.
* Use percentages consistently.
* Use confirmation dialogs for important actions.
* Use toast notifications for successful actions and errors.
* Include loading, empty, success, warning, and error states.
* Use print-friendly reports.

# 5. PMS LOGO AND BRAND IDENTITY

Design an original logo for PMS.

The logo must combine:

* The letters “PMS”
* A simplified building frame or structural outline
* A project schedule or Gantt-bar element
* A check mark, progress line, or monitoring symbol
* A subtle construction or engineering reference

The logo must be simple enough to work in:

* Login page
* Sidebar
* Header
* Mobile navigation
* Reports
* Footer
* Browser icon or compact logo position

Use a blue-and-orange logo.

Suggested logo colors:

* Navy blue: #0B3A6E
* Professional blue: #1769AA
* Construction orange: #F58220
* White: #FFFFFF

The logo must be original and created using CSS, text, shapes, or consistent icons. Do not use copyrighted logos.

Display:

PMS
Project Monitoring System

Tagline:

“Plan. Monitor. Control.”

# 6. VISUAL DESIGN

Create a colorful but professional construction project-management interface.

Use the following palette:

## Primary interface colors

* Navy blue: #0B3A6E
* Professional blue: #1769AA
* Light blue: #EAF4FC
* Construction orange: #F58220
* Light orange: #FFF1E6
* White: #FFFFFF
* Light gray: #F5F7FA
* Border gray: #D6DEE8
* Dark text: #1F2937
* Secondary text: #64748B

## Status colors

Use color intentionally and consistently:

### Green — On Track

* Color: #16A34A
* Meaning: Activity, cost item, procurement item, or project is within acceptable limits.
* Always display the text “On Track” with an appropriate icon.

### Yellow or Amber — Warning

* Color: #F59E0B
* Meaning: Attention is required because the item is approaching a deadline, threshold, or possible problem.
* Always display the text “Warning” or “At Risk” with an appropriate icon.

### Red — Delayed or Critical

* Color: #DC2626
* Meaning: An activity is delayed, a cost limit is exceeded, a required delivery is late, or immediate action is necessary.
* Always display the text “Delayed,” “Over Budget,” “Late,” or “Critical.”

### Blue — Informational

* Color: #1769AA
* Meaning: General information, planned work, normal navigation, or neutral status.

### Gray — Not Started or Inactive

* Color: #94A3B8
* Meaning: Work has not started, information is unavailable, or an item is inactive.

Never use color alone. Every status must include:

* A written label
* A consistent icon
* An accessible tooltip where appropriate

The software should look:

* Modern
* Professional
* Colorful but controlled
* Clean
* Trustworthy
* Construction-industry appropriate
* Easy for small contractors to learn
* Suitable for a thesis presentation

Do not use excessive gradients, animations, or decorative elements.

# 7. CONSISTENT ICON SYSTEM

Use Lucide React icons only.

Do not mix Lucide icons with emojis, Font Awesome, Material Icons, or other icon sets.

Suggested icons:

* LayoutDashboard
* Building2
* HardHat
* CalendarDays
* GanttChartSquare
* ListTodo
* Clock
* CircleCheck
* TriangleAlert
* CircleX
* TrendingUp
* TrendingDown
* PhilippinePeso
* WalletCards
* Calculator
* ReceiptText
* ShoppingCart
* Package
* Truck
* ClipboardList
* FileText
* FolderOpen
* Upload
* Download
* Search
* Filter
* Bell
* MessageSquare
* Users
* UserCog
* ShieldCheck
* Settings
* History
* RefreshCcw
* Link
* Eye
* Pencil
* Trash2
* Plus
* Save
* Printer
* BarChart3
* ChartNoAxesCombined
* Activity
* Flag
* Milestone
* Wrench
* Camera
* Paperclip
* LogOut

Use consistent icon sizes:

* 16 pixels for buttons and tables
* 18–20 pixels for navigation
* 24 pixels for dashboard cards
* Larger sizes only for empty states or the logo

# 8. USER ROLES

Create a demo login and role-switching function.

Include the following roles:

## Administrator

Can:

* Manage all projects
* Manage users
* Manage roles and permissions
* Change system settings
* Access all modules
* Review system activity
* Reset demonstration data

## Project Manager

Can:

* Create and update projects
* Approve baselines
* Review dashboard information
* Update schedule, cost, and procurement records
* Assign corrective actions
* Approve reports
* View all project information

## Project Engineer

Can:

* Update activity progress
* Record site accomplishments
* Upload progress evidence
* Report delays and issues
* View linked cost and procurement information
* Update assigned corrective actions

## Cost Controller or Quantity Surveyor

Can:

* Manage budgets
* Record actual and committed costs
* Review cost variances
* Update forecasts
* Generate cost reports

## Procurement Officer

Can:

* Create material requests
* Record supplier quotations
* Manage purchase orders
* Update delivery status
* Record delivery dates
* Identify late procurement items

## Client or Viewer

Can:

* View approved dashboard information
* View approved reports
* Review progress
* View status and alerts
* Cannot edit project data

No real authentication is required. Use a demo login screen and a visible role-switcher for the thesis presentation.

# 9. MAIN APPLICATION NAVIGATION

Create a collapsible left sidebar containing:

* Dashboard
* Projects
* Schedule
* Cost
* Procurement
* Risks and Issues
* Corrective Actions
* Documents
* Reports
* Notifications
* Users and Roles
* Activity History
* System Evaluation
* Settings
* Help
* Sign Out

Create a top navigation containing:

* PMS logo
* Current project selector
* Search
* Date or reporting period selector
* Notifications
* Help
* User profile
* Role switcher

On mobile devices:

* Convert the sidebar into a navigation drawer.
* Keep the current project visible.
* Make tables horizontally scrollable.
* Stack dashboard cards.
* Keep important actions accessible.

# 10. PUBLIC OR LOGIN PAGE

Create a professional login or welcome page containing:

* PMS logo
* Project Monitoring System
* “Plan. Monitor. Control.”
* Short system description
* Demo login form
* Email field
* Password field
* Remember me
* Sign In button
* Demo-role buttons
* Research-prototype notice
* Privacy and confidentiality notice

Suggested description:

“PMS integrates construction schedule, cost, and procurement monitoring to help small contractors identify project problems and make timely corrective decisions.”

# 11. APPLICATION WORKFLOW

The software flow must follow this sequence:

1. User signs in.
2. User creates or selects a project.
3. User enters project information.
4. User creates or imports the project schedule.
5. User establishes the approved schedule baseline.
6. User creates the project budget and cost codes.
7. User creates the procurement plan linked to project activities.
8. Project personnel update actual progress.
9. Cost personnel update actual and committed costs.
10. Procurement personnel update requests, purchase orders, and deliveries.
11. PMS automatically analyzes linked information.
12. PMS assigns green, yellow, or red statuses.
13. PMS generates warnings and alerts.
14. The Project Manager reviews affected activities and root causes.
15. The Project Manager assigns corrective actions.
16. Responsible personnel update corrective actions.
17. PMS generates dashboard summaries and reports.
18. Management reviews the project’s overall condition.
19. The system records activity history.
20. The project is completed and archived.

Present this workflow visually on the Help or System Overview page.

# 12. PROJECT CREATION AND PROJECT PROFILE

Create an interactive project-creation form containing:

* Project name
* Project code
* Client
* Contractor
* Project Manager
* Project Engineer
* Project type
* Project location
* Contract amount
* Approved budget
* Planned start date
* Planned completion date
* Reporting date
* Description
* Current project phase
* Project status
* Currency
* Project photograph placeholder
* Team members
* Data-confidentiality acknowledgement

Use the following primary sample project:

Six-Storey Norbert Building Retrofitting Project

Mark it as:

“Anonymized Academic Demonstration Case”

Also include at least two additional fictional sample projects so the project selector works.

# 13. MAIN DASHBOARD

Create a comprehensive main dashboard.

## Dashboard summary cards

Include:

* Overall Project Status
* Planned Progress
* Actual Progress
* Schedule Variance
* Approved Budget
* Actual Cost
* Committed Cost
* Forecast at Completion
* Cost Variance
* Pending Material Requests
* Late Deliveries
* Critical Issues
* Open Corrective Actions
* Next Milestone

## Dashboard charts

Include:

* Planned versus actual progress line chart
* Schedule status distribution
* Budget versus actual versus committed cost chart
* Cost breakdown by category
* Procurement status chart
* Upcoming material requirements
* Risk and issue distribution
* Corrective-action status
* Progress trend
* Cash-flow or monthly cost chart

## Dashboard sections

Include:

* Priority alerts
* Activities requiring attention
* Upcoming milestones
* Late procurement items
* Budget warnings
* Recent updates
* Pending approvals
* Assigned actions
* Recent documents
* Latest project photographs
* Quick-action buttons

## Quick actions

Include:

* Update Progress
* Add Activity
* Record Cost
* Create Material Request
* Add Purchase Order
* Record Delivery
* Report Issue
* Assign Corrective Action
* Upload Document
* Generate Report

All dashboard cards and charts must respond when the user changes the selected project or reporting date.

# 14. INTEGRATED TRAFFIC-LIGHT STATUS SYSTEM

Implement automatic traffic-light status calculations.

## Schedule status rules

### Green — On Track

Use when:

* An activity is not overdue, and
* Actual progress is within 5 percentage points of planned progress, or
* The activity is completed on or before its planned finish date.

Display:

“On Track”

### Yellow — At Risk

Use when:

* Actual progress is 6–10 percentage points behind planned progress, or
* The activity is due within seven days and is not sufficiently complete, or
* A required material has not been confirmed.

Display:

“At Risk”

### Red — Delayed

Use when:

* Actual progress is more than 10 percentage points behind planned progress, or
* The planned finish date has passed and progress is below 100%, or
* A critical procurement delay prevents the activity from starting or continuing.

Display:

“Delayed”

### Gray — Not Started

Use when:

* The activity has not started and its planned start date has not yet arrived.

Display:

“Not Started”

## Cost status rules

### Green — Within Budget

Use when:

* Forecast at Completion is less than or equal to 95% of the approved budget.

### Yellow — Budget Warning

Use when:

* Forecast at Completion is greater than 95% but less than or equal to 100% of the approved budget.

### Red — Over Budget

Use when:

* Forecast at Completion exceeds the approved budget.

## Procurement status rules

### Green — On Schedule

Use when:

* The item has been delivered on or before its required date, or
* The confirmed delivery date is safely before the required date.

### Yellow — Delivery Risk

Use when:

* The required date is within seven days and delivery is not confirmed, or
* The expected delivery date is close to or equal to the required date.

### Red — Late or Critical

Use when:

* The required date has passed and the item has not been delivered, or
* The expected delivery date is after the linked activity’s planned start date.

## Overall project status

Determine the overall project status from the three primary modules:

* Schedule
* Cost
* Procurement

Use the most severe active status as the overall project status, but show which module caused it.

Example:

“Overall Status: Delayed — caused by two delayed activities and one late material delivery.”

Allow the user to click any status card to view the records causing the status.

# 15. SCHEDULE MODULE

Create a complete schedule-monitoring module.

## Schedule views

Include:

* Activity table
* Gantt-style timeline
* Milestone view
* Calendar view
* Planned versus actual chart
* Look-ahead schedule
* Delayed-activities view

## Schedule fields

Each activity must include:

* Activity ID
* Work Breakdown Structure code
* Activity name
* Description
* Parent activity
* Assigned person
* Planned start
* Planned finish
* Actual start
* Actual finish
* Duration
* Predecessor
* Dependency type
* Planned progress
* Actual progress
* Remaining duration
* Schedule variance
* Milestone indicator
* Critical activity indicator
* Linked procurement items
* Delay reason
* Corrective action
* Status
* Last updated by
* Last update date

## Schedule interactions

Allow users to:

* Add an activity
* Edit an activity
* Delete an activity
* Create a milestone
* Add dependencies
* Change planned dates
* Update actual dates
* Update progress
* Add delay reasons
* Link procurement items
* Assign corrective actions
* Filter by status
* Filter by responsible person
* Search activities
* Sort table columns
* Switch between table and Gantt views
* View activity details in a side panel or modal

## Schedule import

Create a simulated import function for:

* Microsoft Project export
* CSV file
* Excel-style activity table

The prototype does not need to parse a real Microsoft Project file. However, provide:

* Upload area
* Field-mapping preview
* Validation summary
* Import confirmation
* Sample imported activities

## Schedule sample activities

Include realistic retrofitting activities such as:

* Site mobilization
* Site investigation
* Structural-condition verification
* Temporary works installation
* Concrete surface preparation
* Crack repair
* Column jacketing
* Beam strengthening
* Slab repair
* Masonry repair
* Ceiling replacement
* Electrical restoration
* Plumbing restoration
* Architectural finishing
* Inspection and testing
* Punch listing
* Final rectification
* Project turnover

# 16. COST MODULE

Create a complete cost-monitoring module.

## Cost summary

Display:

* Contract amount
* Approved project budget
* Original budget
* Approved changes
* Revised budget
* Actual cost
* Committed cost
* Accrued cost
* Remaining budget
* Forecast at Completion
* Estimated cost to complete
* Cost variance
* Contingency balance
* Percentage of budget used

## Cost fields

Each cost item must include:

* Cost code
* Cost category
* Description
* Vendor or payee
* Linked activity
* Original budget
* Approved changes
* Revised budget
* Committed cost
* Actual cost
* Forecast
* Cost variance
* Invoice or reference number
* Transaction date
* Payment status
* Notes
* Status

## Cost categories

Include:

* Labor
* Materials
* Equipment
* Subcontractors
* Professional services
* Temporary works
* Testing and inspection
* Transportation
* Site overhead
* Permits and fees
* Contingency
* Other costs

## Cost interactions

Allow users to:

* Add a budget item
* Edit a budget item
* Record an actual cost
* Record a committed cost
* Record an approved change
* Link a cost to an activity
* Attach an invoice or receipt
* Filter by cost category
* Filter by status
* Search transactions
* View cost-item history
* Display cost variance
* Generate a cost report

Use Philippine peso formatting.

# 17. PROCUREMENT MODULE

Create a complete procurement-monitoring module.

## Procurement process flow

Use the following workflow:

Material Requirement
→ Material Request
→ Request for Quotation
→ Supplier Quotation
→ Supplier Evaluation
→ Purchase Order
→ Delivery Monitoring
→ Material Inspection
→ Acceptance or Rejection
→ Invoice and Payment Reference
→ Procurement Closure

## Procurement views

Include:

* Procurement dashboard
* Material-request list
* Request-for-quotation list
* Supplier-quotation comparison
* Purchase-order register
* Delivery-monitoring table
* Material-inspection records
* Procurement timeline
* Late-delivery view
* Long-lead item view

## Procurement fields

Each item must include:

* Procurement ID
* Item name
* Description
* Specification
* Quantity
* Unit
* Linked activity
* Requesting person
* Request date
* Required-on-site date
* Request-for-quotation date
* Selected supplier
* Purchase-order number
* Purchase-order date
* Purchase-order amount
* Expected delivery date
* Actual delivery date
* Quantity delivered
* Remaining quantity
* Inspection result
* Acceptance status
* Payment status
* Procurement status
* Schedule effect
* Notes
* Attachments

## Procurement interactions

Allow users to:

* Create a material request
* Edit a material request
* Add supplier quotations
* Compare quotations
* Select a supplier
* Generate a purchase-order record
* Update expected delivery
* Record actual delivery
* Record partial delivery
* Record inspection result
* Accept or reject material
* Link an item to a schedule activity
* Display schedule effect
* Filter late items
* Filter long-lead items
* Search procurement records
* Generate a procurement report

# 18. INTEGRATION BETWEEN MODULES

The most important function of PMS is integration.

Implement the following relationships:

## Schedule-to-procurement integration

When a schedule activity requires a material:

* Link the procurement item to the activity.
* Compare the required-on-site date with the activity’s planned start date.
* Warn the user if the material may arrive late.
* Mark the linked activity “At Risk” when delivery is uncertain.
* Mark the linked activity “Delayed” when a critical item is late and prevents work.

## Procurement-to-cost integration

When a purchase order is created:

* Add its amount to committed cost.
* Link the amount to the appropriate cost code.
* Update the committed-cost total.
* Update the forecast.
* Recalculate the cost status.

When a delivery or invoice is recorded:

* Allow the committed cost to be converted into actual cost.
* Prevent accidental duplicate recording.
* Update the project cost dashboard.

## Schedule-to-cost integration

When an activity is delayed:

* Allow the user to record delay-related labor, equipment, or overhead costs.
* Display the possible cost effect.
* Update the forecast if approved.
* Show the delay and cost effect in the project report.

## Corrective-action integration

Allow alerts from any module to create a corrective action containing:

* Source module
* Related record
* Problem
* Required action
* Responsible person
* Priority
* Due date
* Status
* Progress
* Completion evidence

# 19. PROCUREMENT-SCHEDULE WARNING EXAMPLE

Include this working sample scenario:

Activity:

Column Jacketing — Level 3

Planned start:

15 October 2026

Required material:

Structural epoxy

Required-on-site date:

12 October 2026

Expected delivery date:

18 October 2026

The software must automatically show:

* Procurement Status: Late or Critical
* Activity Status: At Risk or Delayed
* Warning message: “Structural epoxy is expected after the planned start of Column Jacketing — Level 3.”
* Recommended action: “Confirm expedited delivery or revise the activity sequence.”
* Option to create a corrective action

# 20. COST WARNING EXAMPLE

Include this working sample scenario:

Cost category:

Structural repair materials

Revised budget:

₱2,000,000

Actual cost:

₱1,550,000

Committed cost:

₱520,000

Forecast at Completion:

₱2,070,000

The software must automatically show:

* Cost Status: Over Budget
* Forecast Variance: −₱70,000
* Warning message: “Forecast cost exceeds the revised budget by ₱70,000.”
* Option to create a corrective action
* Option to review the linked procurement items

# 21. RISKS AND ISSUES MODULE

Create a risk and issue register.

Each record must include:

* Record ID
* Type: Risk or Issue
* Title
* Description
* Source module
* Related activity
* Related procurement item
* Related cost item
* Probability
* Impact
* Priority
* Owner
* Response strategy
* Required action
* Due date
* Status
* Date identified
* Date closed

Allow users to:

* Add a risk or issue
* Edit a record
* Assign an owner
* Change the priority
* Link records to other modules
* Create a corrective action
* Mark a record resolved
* Filter and search records

# 22. CORRECTIVE-ACTION TRACKER

Create a corrective-action page containing:

* Action ID
* Source module
* Related alert
* Required action
* Assigned person
* Priority
* Start date
* Due date
* Status
* Progress
* Completion evidence
* Notes
* Date completed

Use these statuses:

* Open
* Planned
* In Progress
* For Review
* Completed
* Overdue
* Cancelled

Include:

* Table view
* Kanban-style view
* Filters
* Search
* Overdue indicator
* Progress updates
* Evidence upload
* Activity history

# 23. DOCUMENT MANAGEMENT

Create a document-management module.

Include folders for:

* Project information
* Drawings
* Specifications
* Schedules
* Cost records
* Purchase orders
* Delivery receipts
* Progress photographs
* Reports
* Meeting minutes
* Change records
* Inspection records

Each document must show:

* Document number
* File name
* Category
* Revision
* Uploaded by
* Upload date
* Related module
* Related record
* Review status
* Approval status
* File size
* Actions

Allow users to:

* Simulate document upload
* Search files
* Filter by category
* View file details
* View version history
* Change review status
* Download a sample file
* Link a document to an activity, cost item, or procurement record

# 24. REPORTS

Create professional report pages for:

* Executive Project Summary
* Schedule Status Report
* Delayed Activities Report
* Cost Status Report
* Cost Variance Report
* Procurement Status Report
* Late Delivery Report
* Integrated Schedule-Cost-Procurement Report
* Risk and Issue Report
* Corrective-Action Report
* Weekly Progress Report
* Monthly Project Report

Each report should contain:

* PMS logo
* Project name
* Reporting period
* Date generated
* Prepared by
* Summary
* Key performance indicators
* Status labels
* Charts
* Data tables
* Major problems
* Corrective actions
* Management recommendations
* Research-prototype disclaimer

Include:

* Print button
* Export or Download button
* Reporting-period filter
* Project filter
* Status filter

If direct PDF creation is not practical, create a print-friendly report using the browser print function.

# 25. NOTIFICATIONS AND ALERTS

Create a notifications center.

Generate notifications for:

* Delayed activities
* Activities becoming at risk
* Upcoming milestones
* Budget warnings
* Over-budget forecasts
* Purchase orders awaiting approval
* Required materials not yet ordered
* Expected deliveries approaching
* Late deliveries
* Rejected materials
* Open critical issues
* Corrective actions approaching their due date
* Overdue corrective actions
* Documents awaiting review

Notifications must include:

* Icon
* Message
* Source module
* Related record
* Date and time
* Severity
* Read or unread status
* Link to the relevant record

Allow users to:

* Mark notifications as read
* Mark all as read
* Filter by severity
* Filter by module
* Open the related record

# 26. ACTIVITY HISTORY AND AUDIT TRAIL

Create an activity-history page showing:

* User
* Role
* Action performed
* Module
* Related record
* Previous value
* New value
* Date and time

Record prototype actions such as:

* Activity progress updated
* Cost recorded
* Purchase order created
* Delivery date changed
* Material accepted
* Corrective action assigned
* Report generated
* User role changed

# 27. USERS AND ROLE PERMISSIONS

Create a user-management page.

Include:

* User name
* Position
* Role
* Email
* Assigned projects
* Account status
* Last login
* Actions

Allow the Administrator to:

* Add a user
* Edit a user
* Assign a role
* Assign a project
* Activate or deactivate a user
* View role permissions

Create a role-permission matrix showing:

* View
* Create
* Edit
* Approve
* Delete
* Export

for every primary module.

# 28. SYSTEM EVALUATION FOR THE THESIS

Create a system-evaluation page using a five-point Likert scale.

Response options:

1. Strongly Disagree
2. Disagree
3. Neutral
4. Agree
5. Strongly Agree

## Functional Suitability

Include statements such as:

* PMS provides the functions required for schedule monitoring.
* PMS provides the functions required for cost monitoring.
* PMS provides the functions required for procurement monitoring.
* PMS correctly links related schedule, cost, and procurement information.
* PMS generates relevant project alerts and reports.

## Usability

Include:

* The system is easy to learn.
* The navigation is understandable.
* Status indicators are easy to interpret.
* Information can be entered efficiently.
* Reports are easy to understand.

## Reliability

Include:

* Information is saved consistently.
* Calculations produce consistent results.
* The system handles incomplete information appropriately.
* Linked records remain consistent after updates.

## Performance Efficiency

Include:

* Pages respond within an acceptable time.
* Dashboards and reports load efficiently.
* The system processes project updates efficiently.

## Security

Include:

* User roles and permissions are understandable.
* Project information is accessible only to appropriate roles.
* The confidentiality notice is clear.
* The audit history supports accountability.

## Usefulness and Acceptability

Include:

* PMS helps users identify schedule problems.
* PMS helps users identify cost problems.
* PMS helps users identify procurement problems.
* PMS supports timely corrective decisions.
* PMS would be useful for small construction contractors.
* The user would consider using PMS for future projects.

Also include:

* Overall satisfaction
* Most useful feature
* Least useful feature
* Problems encountered
* Suggested improvements
* Willingness to use PMS
* Willingness to recommend PMS
* Submit Evaluation button
* Submission confirmation

# 29. COMPARATIVE USER-TESTING PAGE

Create an Administrator-only research-testing page to support comparison between the historical monitoring method and PMS.

Include controlled testing tasks such as:

1. Identify the most delayed activity.
2. Determine the project’s actual and committed costs.
3. Identify materials that may affect upcoming activities.
4. Prepare a project-status summary.
5. Identify a schedule problem caused by procurement.
6. Identify a cost problem linked to an activity.

Record:

* Participant code
* User role
* Test method
* Task
* Start time
* End time
* Completion time
* Correct or incorrect result
* Number of monitoring steps
* Problem successfully identified
* User comments

Provide two comparison labels:

* Existing Monitoring Method
* PMS Web-Based Software

Include summary charts for:

* Average task-completion time
* Reporting accuracy
* Number of monitoring steps
* Ability to identify schedule and cost problems

Use fictional demonstration results and clearly label them as sample data.

# 30. SAMPLE DATA REQUIREMENTS

Provide realistic fictional sample data containing at least:

* Three projects
* Twenty-five schedule activities
* Five milestones
* Ten delayed or at-risk activities
* Fifteen cost records
* Twelve budget categories
* Fifteen material requests
* Ten purchase orders
* Twelve delivery records
* Five late or at-risk deliveries
* Eight risks or issues
* Ten corrective actions
* Twelve documents
* Ten notifications
* Multiple users and roles
* System-evaluation responses
* Comparative testing records

Use the Six-Storey Norbert Building Retrofitting Project as the primary demonstration project.

Label all sample data as:

“Anonymized Academic Demonstration Data”

# 31. REQUIRED INTERACTIONS

Implement all of the following:

* Demo login
* Role switching
* Project selection
* Reporting-date selection
* Responsive sidebar
* Mobile navigation
* Dashboard filters
* Search
* Sorting
* Table filtering
* Add, edit, and delete forms
* Confirmation dialogs
* Toast notifications
* Schedule-progress updates
* Automatic schedule-status calculations
* Budget updates
* Cost recording
* Automatic cost-status calculations
* Material-request creation
* Purchase-order creation
* Delivery updates
* Automatic procurement-status calculations
* Linking activities, costs, and procurement items
* Automatic cross-module warnings
* Corrective-action creation
* Risk and issue updates
* Document upload simulation
* Notification management
* Report generation
* Print-friendly reports
* Evaluation submission
* Comparative-testing records
* localStorage persistence
* Reset Demo Data button

Do not leave important buttons as visual decorations. Buttons must either perform their intended action or display a clear prototype message explaining the simulated action.

# 32. ACCESSIBILITY

Ensure that:

* Every form field has a visible label.
* Every icon-only button has an accessible name or tooltip.
* Keyboard focus indicators are visible.
* Dialogs are keyboard accessible.
* Text has sufficient contrast.
* Status is never communicated by color alone.
* Error messages explain how to correct the problem.
* Charts include labels or accessible descriptions.
* Mobile tables remain usable.
* Buttons use clear action-oriented labels.
* Destructive actions require confirmation.

# 33. HELP AND SOFTWARE GUIDE

Create a Help page containing:

* Overview of PMS
* Schedule-cost-procurement integration diagram
* Project-monitoring workflow
* Explanation of status colors
* User-role explanations
* Instructions for creating a project
* Instructions for updating schedule progress
* Instructions for recording costs
* Instructions for managing procurement
* Instructions for generating reports
* Frequently asked questions
* Research-prototype disclaimer

Include a simple visual flow:

PROJECT SETUP
↓
SCHEDULE BASELINE
↓
COST BUDGET
↓
PROCUREMENT PLAN
↓
PROJECT UPDATES
↓
AUTOMATIC STATUS ANALYSIS
↓
ALERTS AND CORRECTIVE ACTIONS
↓
REPORTING AND MANAGEMENT REVIEW

# 34. RESEARCH AND ETHICAL LIMITATIONS

Display the following notices:

* PMS is an academic research prototype.
* The software is not yet intended for commercial deployment.
* Demonstration records are fictionalized or anonymized.
* The prototype does not replace professional engineering judgment.
* Results should not be used as the sole basis for contractual, financial, safety, or regulatory decisions.
* Real project records must be used only with authorization.
* Confidential project and personal information must be protected.
* Simulated file uploads should not contain sensitive information.

# 35. FINAL QUALITY-CONTROL CHECKLIST

Before completing the application, verify every item below:

## Branding

* The PMS logo is original.
* The logo uses blue and orange.
* The logo appears on the login page.
* The logo appears in the sidebar.
* The logo appears in reports.
* Icons are consistently from Lucide React.

## Core modules

* The Dashboard works.
* The Schedule module works.
* The Cost module works.
* The Procurement module works.
* Risks and Issues work.
* Corrective Actions work.
* Documents work.
* Reports work.
* Notifications work.
* User roles work.
* System Evaluation works.

## Integration

* Schedule activities can be linked to procurement items.
* Procurement items can be linked to costs.
* Costs can be linked to activities.
* Late procurement generates a schedule warning.
* Purchase orders update committed costs.
* Actual costs update cost status.
* Delayed activities can record cost effects.
* Alerts can create corrective actions.

## Status system

* Green means On Track or Within Budget.
* Yellow means Warning or At Risk.
* Red means Delayed, Late, Over Budget, or Critical.
* Gray means Not Started or Inactive.
* Every colored status includes a written label and icon.
* Status calculations follow the specified thresholds.

## Functionality

* Navigation works.
* Forms validate data.
* Charts update.
* Filters work.
* Search works.
* Modals work.
* Notifications work.
* Print views work.
* Data persists in localStorage.
* Demo data can be reset.
* No imports are broken.
* No variables are undefined.
* The application is responsive.

## Thesis suitability

* The Six-Storey Norbert Building Retrofitting Project is included as the anonymized demonstration case.
* Schedule, cost, and procurement information are visibly integrated.
* The system-evaluation form is included.
* The comparative testing page is included.
* Research limitations are displayed.
* The final application is professional enough to demonstrate during a Master of Engineering thesis-proposal defense.

Generate the complete working PMS interactive software now.

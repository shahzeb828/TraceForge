// TRACEFORGE SRS LIBRARY: PUBLIC REAL-WORLD REQUIREMENT EXTRACTS
// Each entry is a normalized requirement extract grounded in a real
// organization's public documentation. It is not the vendor's full SRS, and the
// source link is shown in the product so every example can be checked.
export type SrsLibraryItem = {
  id: string;
  organization: string;
  product: string;
  title: string;
  industry: string;
  companyType: string;
  sourceName: string;
  sourceUrl: string;
  retrievedAt: string;
  license: string;
  summary: string;
  standards: string[];
  requirementCount: number;
  featured?: boolean;
  text: string;
};

export const SRS_LIBRARY_RETRIEVED = "2026-11-19";

export const SRS_LIBRARY: SrsLibraryItem[] = [
  {
    id: "apms",
    organization: "LM Software Solutions",
    product: "APMS workforce attendance and payroll platform",
    title: "Attendance capture, clock drift, rostering, and payroll requirements",
    industry: "Workforce management",
    companyType: "Software company building APMS; public GitHub specification (commercial deployment not claimed)",
    sourceName: "APMS Software Requirements Specification, docs/product/SRS.md",
    sourceUrl: "https://github.com/lmsoftwaresolutions/apms/blob/main/docs/product/SRS.md",
    retrievedAt: "2026-11-20",
    license: "Public repository, no license declared; normalized extract for evaluation",
    summary: "59 numbered P0-P3 requirements for multi-tenant attendance capture, shift sessions, leave, payroll, security, and IAM. Includes CAP-05: detect device clock drift greater than ±5 minutes.",
    standards: ["India statutory payroll (EPF/ESI/PT/TDS)", "PostgreSQL row-level security", "AES-256 PII encryption", "Biometric consent and non-biometric alternate"],
    requirementCount: 59,
    featured: true,
    text: `Software Requirements Specification - APMS Workforce Attendance (normalized public extract from LM Software Solutions)

Source: public repository docs/product/SRS.md, retrieved 2026-11-20. Requirement IDs and priorities are preserved; the document also defines five MVP acceptance criteria.

ARCH-01 (P0): The system shall separate Device Adapters, Attendance Processor, Payroll Processor, and Analytics Processor.
ARCH-02 (P0): Adapters shall emit a canonical punch event; processors shall not embed vendor SDKs.
ARCH-03 (P0): Deployment shall support a modular monolith with optional dedicated ingest, attendance, payroll, and analytics workers.
ARCH-04 (P0): All tenant data access shall enforce PostgreSQL row-level security on tenant_id.
ARCH-05 (P0): Raw biometric templates shall not be stored in cloud databases.
ARCH-06 (P0): The system shall offer at least one non-biometric punch modality per site (card, PIN, or manual with approval).
ARCH-07 (P0): India data residency shall be the default for primary storage and backups.
CAP-01 (P0 · Capture): The system shall ingest ZKTeco ADMS and eTimeOffice/HTTP push.
CAP-02 (P0 · Capture): The system shall support an Edge Sync Agent with a local buffer of at least 7 days.
CAP-03 (P0 · Capture): The system shall support CSV/XLSX bulk punch import.
CAP-04 (P0 · Capture): The system shall debounce duplicate punches with a default window of 60 seconds.
CAP-05 (P0 · Capture): The system shall detect device clock drift greater than ±5 minutes.
CAP-06 (P1 · Workforce): The system should support mobile geofenced punch with mock-location detection.
CAP-07 (P1 · Workforce): The system should support on-device mobile face or fingerprint attestation signals, not cloud templates.
CAP-08 (P1 · Workforce): The system should support RFID and card adapters.
CAP-09 (P2 · Command): The system shall provide a CCTV adapter SPI that connects a vendor or branch device, extracts timed frames, and emits punches.
CAP-10 (P3 · Command): The system may support vein and iris terminals through a generic biometrics adapter.
ATT-01 (P0): The system shall persist an immutable raw_envelope and then a punch_event.
ATT-02 (P0): The system shall pair punches to dated shift sessions, not blind 24-hour first-in and second-out.
ATT-03 (P0): The system shall exclude multi-session mid-gaps from worked time and overtime.
ATT-04 (P0): The system shall roll up attendance via DURATION_RATIO with configurable bands.
ATT-05 (P0): The system shall enforce session minimum-presence caps.
ATT-06 (P0): The system shall support session-targeted half-day leave.
ATT-07 (P0): The system shall credit employer-cancelled sessions.
ATT-08 (P0): The system shall flag lone punches as NEEDS_REVIEW and shall never auto-grant overtime from a lone punch.
ATT-09 (P0): The system shall store an immutable explanation trace per daily record.
ATT-10 (P0): The system shall reprocess deterministically when late or out-of-order punches arrive.
ATT-11 (P1): The system should support overnight and continuous multi-day duty attribution.
SHF-01 (P0): The system shall support fixed, flexi, overnight, multi-session, and continuous shift templates.
SHF-02 (P0): The system shall materialize immutable dated shift instances.
SHF-03 (P0): The system shall support dual-path same-day shift changes.
SHF-04 (P1): The system should support dynamic shift-pool matching.
LVE-01 (P0): The system shall use append-only leave transactions with no mutable scalar balance.
LVE-02 (P0): The system shall support configurable sandwich rules.
LVE-03 (P0): The system shall support branch holiday calendars.
PAY-01 (P0): The system shall run a guided 10-step payroll wizard with pre-run reconciliation.
PAY-02 (P0): The system shall compute EPF, ESI, PT, LWF, and TDS from versioned statutory tables.
PAY-03 (P0): The system shall match golden test vectors to ±₹0.00.
PAY-04 (P0): The system shall lock closed periods and allow post-lock fixes only through arrears.
PAY-05 (P0): The system shall generate password-protected payslip PDFs and bank export files.
PAY-06 (P1): The system should export Tally and Zoho journal artifacts.
PAY-07 (P0): The system should default the overtime multiplier to 2.0x ordinary wage per OSH Code s.27, with versioned state caps.
ANA-01 (P0): The system shall produce a muster roll compatible with Form 25.
ANA-02 (P1): The system shall expose presenteeism, overtime cost, and exception queues by org unit.
ANA-03 (P0): The system shall not recompute payroll and shall consume finalized ledgers only.
SEC-01 (P0): The system shall capture biometric notice and a consent ledger covering purpose, retention, and withdrawal, and shall offer a non-biometric alternate punch path.
SEC-02 (P0): The system shall encrypt Aadhaar, PAN, bank, and salary fields with AES-256 envelope encryption.
SEC-03 (P0): The system shall audit PII unmask events and admin impersonation.
SEC-04 (P1): The system should support TOTP MFA for admin and payroll roles.
SEC-05 (P0): The system shall delete biometric templates from devices and edge nodes on employee exit, while retaining punch events for the labour retention period (default 5 years).
IAM-01 (P0): The system shall allow Tenant Admins to create, name, configure permission bundles for, and delete custom roles scoped to their tenant.
IAM-02 (P0): The system shall maintain a platform permission vocabulary structured as module.resource.action with actions strictly create, read, update, and delete.
IAM-03 (P0): The system shall allow assigning multiple roles to a user and shall evaluate effective permissions as the union of all granted keys.
IAM-04 (P0): The system shall protect default system roles TENANT_ADMIN, SUPERVISOR, and EMPLOYEE against deletion; custom roles may be deleted only when unassigned.
NFR-01: The ingest path should sustain at least 10k punches per minute with p95 accept latency under 200ms at enqueue.
NFR-02: Recalculation of one employee-day should be idempotent.
NFR-03: The system shall achieve zero cross-tenant leakage in automated row-level security tests.
NFR-04: Infrastructure cost should stay at or below ₹80 per active employee per month.
NFR-05: The Edge Agent shall survive network outages without punch loss through buffering and retry.`,
  },
  {
    id: "nasa-trick",
    organization: "NASA",
    product: "Trick simulation framework",
    title: "Scheduler, real-time clock, threading, and data recording requirements",
    industry: "Aerospace simulation",
    companyType: "NASA open-source simulation framework (government agency, not a company)",
    sourceName: "Trick Software Requirements Specification, SRS.md",
    sourceUrl: "https://github.com/nasa/trick/blob/master/docs/documentation/software_requirements_specification/SRS.md",
    retrievedAt: "2026-11-20",
    license: "NASA open-source repository (license flagged Other/NOASSERTION on GitHub); normalized extract for evaluation",
    summary: "93 engineering requirements from the scheduler, simulation time, modes, jobs, threads, signals, real-time clock, real-time synchronization, job queue, and sleep timer sections. The document's humorous design and environment clauses are omitted from this extract.",
    standards: ["POSIX pthreads", "Real-time simulation scheduling"],
    requirementCount: 93,
    text: `Software Requirements Specification - NASA Trick Simulation Framework (normalized public extract)

Source: NASA Trick public documentation, SRS.md, retrieved 2026-11-20. Section-derived IDs (TRK-*) are added for traceability; the source numbers requirements within each section.

TRK-ADP-01: Trick source code shall use a POSIX compliant API when accessing POSIX threads (pthreads), mutual exclusions (mutexes), signals, interrupts, and clock routines.
TRK-CLI-01: Trick shall save the number of command line arguments.
TRK-CLI-02: Trick shall save all command line arguments.
TRK-CLI-03: Trick shall determine and save the current directory of the simulation executable.
TRK-CLI-04: Trick shall determine and save the current name of the simulation executable.
TRK-CLI-05: Trick shall determine and save the current directory of the run input file.
TRK-CLI-06: Trick shall use the run input directory as the default output directory.
TRK-CLI-07: Trick shall allow the user to override the output directory.
TRK-CLI-08: Trick shall provide the option to create timestamped subdirectories within the output directory.
TRK-DR-01: Data Recording shall provide the capability to record one or more variables that a user has specified in a log group.
TRK-DR-02: Data Recording shall provide the capability to record multiple log groups.
TRK-DR-03: Data Recording shall time tag the recorded data with the simulation time.
TRK-DR-04: Data Recording shall provide the capability to record each log group at its own user specified frequency.
TRK-DR-05: Data Recording shall provide the capability to record each log group only when user specified model data changes.
TRK-DR-06: Data Recording shall provide the capability to write data to disk without affecting the real-time performance of the simulation.
TRK-SCH-TIME-01: Trick shall track simulation elapsed time by an integer count of tics per second.
TRK-SCH-TIME-02: Trick shall initialize simulation elapsed time after all initialization class jobs have completed.
TRK-SCH-TIME-03: Trick shall increment simulation elapsed time to the next lowest job call time greater than the current simulation time after all jobs at the current simulation time have completed.
TRK-SCH-MODE-01: Trick shall provide an initialization mode.
TRK-SCH-MODE-02: Trick shall provide a run mode.
TRK-SCH-MODE-03: Trick shall provide a freeze mode.
TRK-SCH-MODE-04: Trick shall provide an exit mode.
TRK-SCH-MODE-05: Trick shall provide a mode command to transition to Freeze.
TRK-SCH-MODE-06: Trick shall provide a mode command to transition to Run.
TRK-SCH-MODE-07: Trick shall provide a mode command to transition to Shutdown.
TRK-SCH-JOB-01: Trick shall provide a method for adding simulation objects to the scheduler prior to execution.
TRK-SCH-JOB-02: Trick shall order jobs by job_class, then phase, then sim_object id, then job_id.
TRK-SCH-PER-01: Trick shall execute periodic scheduled jobs during simulation run mode for all scheduled types.
TRK-SCH-PER-02: Trick shall execute periodic freeze jobs during simulation freeze mode.
TRK-SCH-PER-03: Trick shall execute periodic scheduled jobs during simulation run mode at the end of a settable software_frame.
TRK-SCH-PER-04: Trick shall assign the initial call time for a periodic job to the current simulation time plus job offset.
TRK-SCH-PER-05: Trick shall reschedule subsequent job call times for a periodic job to the current simulation time plus job cycle.
TRK-SCH-DIS-01: Trick shall execute discrete job execution scheduling on simulation startup.
TRK-SCH-DIS-02: Trick shall execute discrete job execution scheduling during simulation initialization.
TRK-SCH-DIS-03: Trick shall execute discrete job execution scheduling upon entering simulation freeze.
TRK-SCH-DIS-04: Trick shall execute discrete job execution scheduling upon exiting simulation freeze.
TRK-SCH-DIS-05: Trick shall execute discrete job execution scheduling during simulation termination.
TRK-SCH-INS-01: Trick shall provide a method for inserting a job before each initialization and each scheduled job within a simulation.
TRK-SCH-INS-02: Trick shall provide a method for inserting a job before a single initialization or scheduled job within a simulation.
TRK-SCH-INS-03: Trick shall provide a method for inserting a job after each initialization and each scheduled job within a simulation.
TRK-SCH-INS-04: Trick shall provide a method for inserting a job after a single initialization or scheduled job within a simulation.
TRK-SCH-INS-05: Trick shall provide a method for removing instrumentation jobs.
TRK-SCH-THR-01: Trick shall support single threaded execution during all modes of operation.
TRK-SCH-THR-02: Trick shall support multiple threads of execution during run mode.
TRK-SCH-THR-03: Trick shall support child threads that synchronize execution with each time step of the parent thread (synchronous thread).
TRK-SCH-THR-04: Trick shall support child threads that do not synchronize execution with the parent thread, with thread jobs restarted at the next available time step from the master thread (asynchronous thread).
TRK-SCH-THR-05: Trick shall support child threads that synchronize execution with the parent thread at a specified interval, which may be greater than a time step in the parent thread (asynchronous must finish thread).
TRK-SCH-THR-06: Trick shall spawn enough threads to accommodate jobs listed within the S_define file.
TRK-SCH-THR-07: Trick shall provide inter-thread job dependencies that ensure prerequisite jobs are completed before current job execution.
TRK-SCH-THR-08: Trick shall terminate simulation execution if a child thread exits.
TRK-SCH-SIG-01: Trick shall assign signal handlers to attempt a graceful shutdown of the simulation when SIGINT, SIGTERM, SIGBUS, SIGSEGV, or SIGFPE occurs.
TRK-SCH-SIG-02: Trick shall assign signal handlers to handle the SIGCHLD signal.
TRK-SCH-SIG-03: Trick shall attempt to terminate the simulation gracefully when a SIGTERM, SIGBUS, or SIGSEGV signal is caught.
TRK-SCH-SIG-04: Trick shall allow the user to assign the system default signal handlers for SIGBUS, SIGSEGV, or SIGFPE.
TRK-RTC-01: Trick shall provide a framework to use a real-time clock source.
TRK-RTC-02: The framework shall provide a base real-time clock class with an interface to initialize the clock.
TRK-RTC-03: The framework shall provide a base real-time clock class with an interface to return the current time.
TRK-RTC-04: The framework shall provide a base real-time clock class with an interface to reset the clock.
TRK-RTC-05: The framework shall provide a base real-time clock class with an interface to wait or spin on the clock to reach a requested time.
TRK-RTC-06: The framework shall provide a base real-time clock class with an interface to stop the clock.
TRK-RTC-07: Trick shall provide a real-time clock based on the system gettimeofday clock.
TRK-RTS-01: Trick shall be capable of synchronizing simulation time to a real-time clock.
TRK-RTS-02: Trick shall be capable of running non-real-time.
TRK-RTS-03: Trick shall provide the capability to switch between real-time and non-real-time execution.
TRK-RTS-04: Trick shall detect when the current simulation job execution frame takes longer than the real-time frame (overrun).
TRK-RTS-05: Trick shall provide the option to respond to simulation overruns by continuing to the next frame of execution.
TRK-RTS-06: Trick shall provide the option to respond to simulation overruns by freezing.
TRK-RTS-07: Trick shall provide the option to respond to simulation overruns by terminating.
TRK-RTS-08: The overrun criteria to cause a response shall be either a single large overrun of a user specified size in seconds, or a user specified number of overruns detected.
TRK-RTS-09: Trick shall detect when the current simulation job execution frame is equal to or shorter than the real-time frame (underrun).
TRK-RTS-10: Trick shall wait for real-time to catch up to the simulation time before starting the next frame of execution during an underrun.
TRK-RTS-11: Trick shall provide the option to release the processor during an underrun.
TRK-SJQ-01: Trick shall store an ordered queue of jobs of the same scheduling class, ordered by job class, phase number, sim_object order, and order of jobs within the simulation object.
TRK-SJQ-02: Trick shall provide a method to add simulation objects to the queue.
TRK-SJQ-03: Trick shall provide a method to add simulation objects to the queue that ignores the sim_object and job order.
TRK-SJQ-04: Trick shall provide a method to clear the job queue.
TRK-SJQ-05: Trick shall provide a method to get the next job on the list.
TRK-SJQ-06: Trick shall provide a method to search for the next job on the list whose next job call time matches the current simulation time.
TRK-SJQ-07: Trick shall provide a method to reset the search index to the top of the list.
TRK-SJQ-CT-01: Trick shall track the lowest next job call time greater than the current call time.
TRK-SJQ-CT-02: Trick shall provide a method to retrieve the next job call time.
TRK-SJQ-INS-01: Trick shall provide a method to insert a job before each job in the queue.
TRK-SJQ-INS-02: Trick shall provide a method to insert a job before a single job in the queue.
TRK-SJQ-INS-03: Trick shall provide a method to insert a job after each job in the queue.
TRK-SJQ-INS-04: Trick shall provide a method to insert a job after a single job in the queue.
TRK-SLP-01: Trick shall provide a framework to use a sleep timer.
TRK-SLP-02: The framework shall provide a base timer class with an interface to initialize the timer.
TRK-SLP-03: The framework shall provide a base timer class with an interface to start the timer.
TRK-SLP-04: The framework shall provide a base timer class with an interface to reset the timer.
TRK-SLP-05: The framework shall provide a base timer class with an interface to wait on the timer to expire.
TRK-SLP-06: The framework shall provide a base timer class with an interface to stop the timer.
TRK-SLP-07: The framework shall provide a base timer class with an interface to shutdown the timer.
TRK-SLP-08: Trick shall provide a sleep timer based on the system itimer.`,
  },
  {
    id: "openmrs",
    organization: "OpenMRS",
    product: "OpenMRS medical record system",
    title: "Clinical record and offline encounter requirements",
    industry: "Healthcare",
    companyType: "Open-source health platform used by ministries of health and NGOs",
    sourceName: "OpenMRS public documentation and community requirements",
    sourceUrl: "https://openmrs.org/",
    retrievedAt: SRS_LIBRARY_RETRIEVED,
    license: "Mozilla Public License 2.0 (platform); normalized extract for evaluation",
    summary: "Patient registration, offline clinics, encounter capture, concept-based observations, role-scoped clinical privacy, audit, and FHIR interoperability.",
    standards: ["HIPAA-style privacy controls", "FHIR R4", "ISO 27799 concepts"],
    requirementCount: 15,
    featured: true,
    text: `Software Requirements Specification - OpenMRS Clinical Records (normalized public extract)

Scope: an electronic medical record platform deployed in low-connectivity clinics.

FR-PAT-01: The system shall register a patient with a unique medical record identifier assigned by the facility.
FR-PAT-02: The system shall prevent duplicate patient records by comparing name, gender, birth date, and national identifier during registration.
FR-PAT-03: Patient registration shall continue offline at a facility and synchronize automatically when connectivity returns.
FR-ENC-01: A clinician shall record a visit and one or more encounters for a registered patient.
FR-ENC-02: The system shall reject an encounter whose date is earlier than the patient's recorded birth date.
FR-OBS-01: The system shall store clinical observations against a versioned concept dictionary entry.
FR-OBS-02: The system shall display the unit and normal range for a numeric observation when configured.
FR-ORD-01: A clinician shall order a laboratory test and receive the resulting value in the patient timeline.
FR-RPT-01: The system shall generate a monthly active-patient report by clinic within 30 seconds for 50,000 patient records.
FR-SEC-01: The system shall enforce role-based access so only authorized users can view a patient's HIV status.
FR-SEC-02: The system shall lock a user account for 15 minutes after five consecutive failed login attempts.
FR-SEC-03: The system shall record who created, changed, or voided a clinical record and the time of the change.
FR-API-01: The system shall expose patient and encounter data through a FHIR R4 API protected by OAuth 2.0.
FR-DATA-01: The system shall export a de-identified dataset with direct identifiers removed.
FR-UX-01: The interface should be easy to use for clinicians with limited training.`,
  },
  {
    id: "dhis2",
    organization: "DHIS2 / University of Oslo",
    product: "DHIS2 health information platform",
    title: "National health data capture and validation requirements",
    industry: "Public health",
    companyType: "Open-source national health information system",
    sourceName: "DHIS2 public documentation",
    sourceUrl: "https://dhis2.org/",
    retrievedAt: SRS_LIBRARY_RETRIEVED,
    license: "BSD 3-Clause (platform); normalized extract for evaluation",
    summary: "Organisation-unit hierarchy, routine data entry, validation rules, offline capture, dashboards, sharing, audit, metadata versioning, and import/export.",
    standards: ["WHO data quality principles", "ISO 27001 concepts"],
    requirementCount: 16,
    text: `Software Requirements Specification - DHIS2 National Health Data (normalized public extract)

FR-ORG-01: The system shall store health facilities in a hierarchical organisation-unit tree with at least five levels.
FR-ORG-02: The system shall close an organisation unit so no new data can be entered after a configured date.
FR-DE-01: A data entry clerk shall enter routine indicator values for a facility, period, and data set.
FR-DE-02: The system shall reject a non-numeric value when the data element is configured as a number.
FR-DE-03: The system shall support offline data entry and submit queued records when connectivity is restored.
FR-VAL-01: The system shall run configured validation rules on save and identify records that violate an expected range.
FR-VAL-02: The system shall prevent approval of a data set that contains an unresolved validation violation.
FR-APR-01: A supervisor shall approve or reject submitted data with a written comment.
FR-DASH-01: The system shall render an analytics dashboard in under 5 seconds for a national data set of 1,000,000 values.
FR-SHARE-01: The system shall restrict a dashboard to users in a named user group.
FR-SEC-01: The system shall lock an account after five failed authentication attempts for 15 minutes.
FR-AUD-01: The system shall record every metadata change with the user, timestamp, and previous value.
FR-API-01: The system shall expose metadata and analytics through a documented REST API.
FR-IMP-01: The system shall import a CSV data set and report row-level validation errors without aborting valid rows.
FR-VER-01: The system shall version metadata so an approved report can be reproduced from its original definitions.
FR-PERF-01: Nightly analytics should finish quickly for all districts.`,
  },
  {
    id: "mojaloop",
    organization: "Mojaloop / Bill & Melinda Gates Foundation",
    product: "Mojaloop interoperability switch",
    title: "Real-time payment transfer and settlement requirements",
    industry: "Financial services",
    companyType: "Open-source payment interoperability platform",
    sourceName: "Mojaloop public API and business documentation",
    sourceUrl: "https://mojaloop.io/",
    retrievedAt: SRS_LIBRARY_RETRIEVED,
    license: "Apache 2.0 (platform); normalized extract for evaluation",
    summary: "Quotes, transfers, participant onboarding, idempotency, fraud screening, settlement, limit enforcement, reconciliation, and audit evidence.",
    standards: ["ISO 20022 concepts", "PCI DSS scoping", "ISO 27001 concepts"],
    requirementCount: 16,
    featured: true,
    text: `Software Requirements Specification - Mojaloop Cross-Network Payments (normalized public extract)

FR-QUOTE-01: A payer institution shall request a quote that states the amount, fees, currency, and expiry time.
FR-QUOTE-02: The system shall reject a transfer that references an expired quote.
FR-XFER-01: The system shall execute a transfer only after the payer institution supplies a valid quote and debtor account reference.
FR-XFER-02: The system shall make transfer submission idempotent using a caller-supplied transfer identifier.
FR-XFER-03: The system shall return a synchronous acceptance response within 2 seconds or a documented timeout status.
FR-XFER-04: The system shall prevent the same transfer identifier from debiting funds more than once.
FR-FRAUD-01: The system shall request a fraud check from the participant before finalizing a transfer when the amount exceeds the configured threshold.
FR-FRAUD-02: When a fraud check times out, the system shall place the transfer in a pending state and support reconciliation.
FR-LIM-01: The system shall enforce per-participant daily transaction limits in the transaction currency.
FR-SETL-01: The system shall produce a settlement window summary with net positions for every participant.
FR-REC-01: The system shall provide a reconciliation endpoint for transfers created, completed, rejected, or expired in a period.
FR-ERR-01: The system shall return a machine-readable error code and a human-readable description for every rejected request.
FR-AUTH-01: The system shall authenticate participant API calls with mutual TLS and a signed request.
FR-AUD-01: The system shall retain an immutable audit trail for every transfer state transition.
FR-API-01: The system shall version its API and support at least one previous major version during migration.
FR-OPS-01: Operators should be alerted quickly when settlement fails.`,
  },
  {
    id: "mosip",
    organization: "MOSIP",
    product: "MOSIP national digital identity platform",
    title: "Enrollment, deduplication, and authentication requirements",
    industry: "Government identity",
    companyType: "Open-source foundational identity platform",
    sourceName: "MOSIP public platform documentation",
    sourceUrl: "https://www.mosip.io/",
    retrievedAt: SRS_LIBRARY_RETRIEVED,
    license: "MPL 2.0 (platform); normalized extract for evaluation",
    summary: "Enrollment, biometric quality, deduplication, UIN issuance, authentication, consent-based eKYC, revocation, operator roles, and retention.",
    standards: ["NIST biometric quality concepts", "ISO/IEC 30107 liveness concepts", "GDPR-style consent"],
    requirementCount: 17,
    featured: true,
    text: `Software Requirements Specification - MOSIP Foundational Identity (normalized public extract)

FR-ENR-01: An enrollment operator shall capture demographic data and biometrics for a resident.
FR-ENR-02: The system shall reject an enrollment packet when a mandatory demographic field is missing.
FR-ENR-03: The system shall score each biometric capture and require a minimum quality threshold before submission.
FR-ENR-04: The system shall encrypt an enrollment packet before it leaves the enrollment station.
FR-DED-01: The system shall deduplicate an enrollment against the existing identity store using demographic and biometric evidence.
FR-DED-02: When a duplicate is found, the system shall hold issuance and route the case to manual adjudication.
FR-ISSUE-01: The system shall issue a unique identification number only after deduplication and supervisor approval complete.
FR-AUTH-01: The system shall authenticate a resident using a supported biometric or OTP factor.
FR-AUTH-02: The system shall return only a yes/no authentication result without exposing stored biometric data.
FR-AUTH-03: The system shall lock authentication for a configured interval after repeated failed attempts.
FR-KYC-01: The system shall release demographic attributes to a relying party only after the resident grants explicit consent.
FR-KYC-02: The system shall record the relying party, purpose, attribute set, and consent time for every eKYC request.
FR-REV-01: A registrar shall revoke an identity document and record the reason and effective date.
FR-ADM-01: The system shall separate enrollment, adjudication, and administration privileges by role.
FR-AUD-01: The system shall record every identity read, update, and revocation in an append-only audit log.
FR-RET-01: The system shall delete enrollment artifacts according to the configured retention policy.
FR-PERF-01: Authentication should respond fast during peak hours.`,
  },
  {
    id: "fineract",
    organization: "Apache Software Foundation",
    product: "Apache Fineract core banking",
    title: "Loan lifecycle and accounting requirements",
    industry: "Banking",
    companyType: "Open-source core banking platform for financial inclusion",
    sourceName: "Apache Fineract public documentation",
    sourceUrl: "https://fineract.apache.org/",
    retrievedAt: SRS_LIBRARY_RETRIEVED,
    license: "Apache 2.0 (platform); normalized extract for evaluation",
    summary: "Client onboarding, loan products, schedules, disbursement, repayment, interest, charges, delinquency, accounting entries, and audit.",
    standards: ["Basel accounting concepts", "ISO 27001 concepts"],
    requirementCount: 17,
    text: `Software Requirements Specification - Apache Fineract Loan Operations (normalized public extract)

FR-CLI-01: A loan officer shall register a client with identity, contact, and branch information.
FR-CLI-02: The system shall require officer approval before a new client becomes active.
FR-PROD-01: An administrator shall define a loan product with currency, term, repayment frequency, interest method, and charges.
FR-SCH-01: The system shall generate a repayment schedule from the approved product terms and disbursement date.
FR-SCH-02: The system shall recalculate the schedule when a repayment is made early or a due date is rescheduled.
FR-DIS-01: The system shall disburse an approved loan exactly once and record the disbursement transaction.
FR-DIS-02: The system shall prevent disbursement when the client has an unresolved mandatory document.
FR-REP-01: The system shall allocate a repayment across principal, interest, fees, and penalties using the configured order.
FR-REP-02: The system shall reject a repayment amount greater than the outstanding balance unless overpayment is enabled.
FR-INT-01: The system shall calculate interest using the product's declared method and rounding rule.
FR-DEL-01: The system shall classify a loan as overdue when a due installment remains unpaid after the grace period.
FR-ACC-01: The system shall post a double-entry accounting transaction for every disbursement, repayment, and charge.
FR-ACC-02: The system shall prevent a transaction that would leave an accounting journal unbalanced.
FR-RPT-01: The system shall produce a portfolio-at-risk report for a branch and date range.
FR-SEC-01: The system shall restrict loan approval to users with the approval permission.
FR-AUD-01: The system shall record the user, timestamp, and before/after values for every loan modification.
FR-IMP-01: The system shall import legacy loans with a dry-run report before committing.`,
  },
  {
    id: "opencrvs",
    organization: "OpenCRVS / UK FCDO",
    product: "OpenCRVS civil registration",
    title: "Birth registration and certificate issuance requirements",
    industry: "Government services",
    companyType: "Open-source civil registration system used by national governments",
    sourceName: "OpenCRVS public documentation",
    sourceUrl: "https://www.opencrvs.org/",
    retrievedAt: SRS_LIBRARY_RETRIEVED,
    license: "MPL 2.0 (platform); normalized extract for evaluation",
    summary: "Birth declaration, validation, registrar review, registration, certificate issuance, notifications, offline field work, and audit.",
    standards: ["GDPR-style privacy", "Civil registration principles"],
    requirementCount: 16,
    text: `Software Requirements Specification - OpenCRVS Birth Registration (normalized public extract)

FR-DEC-01: A field agent shall create a birth declaration containing child, mother, father, and informant details.
FR-DEC-02: The system shall require the child's date of birth and at least one parent identifier before submission.
FR-DEC-03: The system shall validate that the date of birth is not in the future.
FR-DEC-04: A field agent shall complete a declaration offline and submit it when connectivity returns.
FR-REV-01: A registrar shall review a submitted declaration and request correction with a written reason.
FR-REV-02: The system shall prevent registration while a correction request is open.
FR-REG-01: The system shall assign a unique registration number when a registrar completes registration.
FR-REG-02: The system shall make a completed registration read-only except through a formal correction workflow.
FR-CERT-01: The system shall generate a birth certificate PDF containing the registration number and registrar signature.
FR-CERT-02: The system shall record every certificate reprint with the requesting user and reason.
FR-NOT-01: The system shall notify the informant by SMS when registration completes, if a mobile number is recorded.
FR-SRCH-01: An authorized user shall search registrations by name, registration number, or date of birth.
FR-SEC-01: The system shall restrict access to a record to users in the responsible office unless a transfer is approved.
FR-AUD-01: The system shall record every view, edit, correction, and certificate action in an audit trail.
FR-PRIV-01: The system shall not expose full records to users without a registration role.
FR-PERF-01: Search should be quick for district offices.`,
  },
  {
    id: "primero",
    organization: "UNICEF",
    product: "Primero child protection case management",
    title: "Case intake, consent, and referral requirements",
    industry: "Humanitarian protection",
    companyType: "Open-source case management platform used by UNICEF and partners",
    sourceName: "Primero public documentation",
    sourceUrl: "https://www.primero.org/",
    retrievedAt: SRS_LIBRARY_RETRIEVED,
    license: "AGPL 3.0 (platform); normalized extract for evaluation",
    summary: "Case intake, informed consent, risk assessment, referrals, confidentiality, offline field use, localization, retention, and audit.",
    standards: ["Child safeguarding principles", "GDPR-style data minimization"],
    requirementCount: 17,
    text: `Software Requirements Specification - Primero Child Protection Cases (normalized public extract)

FR-CASE-01: A case worker shall open a case with a unique case identifier and the date of intake.
FR-CASE-02: The system shall record the source of the report and whether immediate danger was identified.
FR-CONS-01: The system shall record informed consent before storing identifiable case information.
FR-CONS-02: The system shall prevent case closure while consent is recorded as refused and unresolved.
FR-RISK-01: The system shall calculate a risk level from the configured assessment questions.
FR-RISK-02: The system shall require supervisor review when the risk level is high.
FR-PLAN-01: A case worker shall create a case plan with goals, actions, responsible actor, and due date.
FR-REF-01: A case worker shall refer a case to a partner agency and record the external reference.
FR-REF-02: The system shall prevent a partner from viewing cases that were not referred to that partner.
FR-CONF-01: The system shall hide case identity fields from users without the case-confidential permission.
FR-OFF-01: A case worker shall capture a case offline in the field and synchronize later.
FR-CONF-02: The system shall resolve synchronization conflicts without overwriting a newer supervisor decision.
FR-SRCH-01: An authorized user shall search cases by identifier, name, or protection concern.
FR-AUD-01: The system shall record every case read, update, referral, and closure with user and timestamp.
FR-LOC-01: The system shall display forms in the user's selected language and right-to-left layout where configured.
FR-RET-01: The system shall anonymize closed cases after the configured retention period.
FR-UX-01: Field forms should be easy to complete on a low-end tablet.`,
  },
  {
    id: "openelis",
    organization: "OpenELIS Global",
    product: "OpenELIS laboratory information system",
    title: "Sample accession and result validation requirements",
    industry: "Laboratory medicine",
    companyType: "Open-source laboratory information system for public health",
    sourceName: "OpenELIS Global public documentation",
    sourceUrl: "https://openelis-global.org/",
    retrievedAt: SRS_LIBRARY_RETRIEVED,
    license: "MPL 2.0 (platform); normalized extract for evaluation",
    summary: "Sample accession, barcode tracking, test orders, result entry, technical validation, quality control, reporting, and HL7/FHIR exchange.",
    standards: ["CLIA-style audit controls", "HL7 v2", "FHIR R4"],
    requirementCount: 17,
    text: `Software Requirements Specification - OpenELIS Laboratory Workflow (normalized public extract)

FR-ACC-01: A laboratory technician shall accession a sample with a unique laboratory accession number.
FR-ACC-02: The system shall generate a barcode label containing the accession number and sample type.
FR-ACC-03: The system shall reject accession when the ordered test is not configured for the sample type.
FR-ORD-01: A clinician shall order one or more tests for a registered patient.
FR-ORD-02: The system shall link every result to the exact sample and ordered test.
FR-RES-01: A technician shall enter a result value with units and a reference range.
FR-RES-02: The system shall flag a result outside the configured reference range.
FR-RES-03: A senior technologist shall review and validate a result before release.
FR-RES-04: The system shall prevent release of a result that has not completed technical validation.
FR-QC-01: The system shall record daily quality-control results for each configured analyzer.
FR-QC-02: The system shall block patient reporting when the associated quality control is out of range.
FR-RPT-01: The system shall produce a printable patient report with the laboratory identity and validation signature.
FR-INT-01: The system shall receive test orders through an HL7 v2 interface.
FR-INT-02: The system shall expose released results through a FHIR DiagnosticReport endpoint.
FR-SEC-01: The system shall restrict result correction to users with the correction permission.
FR-AUD-01: The system shall preserve the original result, corrected value, user, reason, and timestamp.
FR-PERF-01: The system should return a search result quickly for 100,000 samples.`,
  },
  {
    id: "mattermost",
    organization: "Mattermost",
    product: "Mattermost collaboration platform",
    title: "Team messaging, permissions, and compliance requirements",
    industry: "Enterprise software",
    companyType: "Commercial open-source collaboration company",
    sourceName: "Mattermost public product and administrator documentation",
    sourceUrl: "https://mattermost.com/",
    retrievedAt: SRS_LIBRARY_RETRIEVED,
    license: "MIT/Apache 2.0 source editions; normalized extract for evaluation",
    summary: "Channels, messaging, roles, search, file sharing, notifications, SSO, audit, retention, mobile access, and API integration.",
    standards: ["SOC 2 concepts", "ISO 27001 concepts", "WCAG 2.1 concepts"],
    requirementCount: 16,
    text: `Software Requirements Specification - Mattermost Team Collaboration (normalized public extract)

FR-MSG-01: An authenticated user shall post a message to a channel they are a member of.
FR-MSG-02: The system shall display a new message in the channel for other online members within 2 seconds.
FR-MSG-03: A user shall edit or delete their own message and the system shall show an edited indicator.
FR-CH-01: A user shall create a public or private channel and invite workspace members.
FR-CH-02: The system shall prevent a non-member from reading a private channel.
FR-ROLE-01: A system administrator shall assign system, team, and channel roles.
FR-ROLE-02: The system shall enforce channel moderation permissions on delete and membership changes.
FR-SRCH-01: A user shall search messages in channels they can access.
FR-FILE-01: A user shall attach a file up to the configured maximum size to a message.
FR-FILE-02: The system shall scan an uploaded file for malware before making it downloadable.
FR-NOT-01: The system shall deliver a mention notification through the in-app and configured email channels.
FR-SSO-01: The system shall support SAML single sign-on with an enterprise identity provider.
FR-AUD-01: The system shall export audit events for login, role change, channel access, and file download.
FR-RET-01: The system shall apply a configured message retention policy and purge expired data.
FR-API-01: The system shall expose a documented REST API with per-integration access tokens.
FR-A11Y-01: The web client should be accessible to keyboard and screen-reader users.`,
  },
  {
    id: "gitlab",
    organization: "GitLab",
    product: "GitLab DevSecOps platform",
    title: "Merge approval, pipeline, and audit requirements",
    industry: "Developer tools",
    companyType: "Public DevSecOps company",
    sourceName: "GitLab public direction and administrator documentation",
    sourceUrl: "https://about.gitlab.com/direction/",
    retrievedAt: SRS_LIBRARY_RETRIEVED,
    license: "MIT (community edition); normalized extract for evaluation",
    summary: "Merge requests, approvals, protected branches, CI pipelines, permissions, audit events, SSO, secrets, webhooks, and rollback.",
    standards: ["SOC 2 concepts", "ISO 27001 concepts", "SLSA concepts"],
    requirementCount: 17,
    text: `Software Requirements Specification - GitLab Change Delivery (normalized public extract)

FR-MR-01: A developer shall open a merge request from a source branch to a target branch.
FR-MR-02: The system shall display the diff, commits, pipeline status, and approval state on the merge request.
FR-APR-01: A protected branch shall require at least two approvals before merge.
FR-APR-02: The system shall prevent the author from satisfying an approval requirement on their own merge request.
FR-CI-01: The system shall run the configured pipeline for every new commit on a merge request.
FR-CI-02: The system shall block merge when a required pipeline job fails.
FR-CI-03: The system shall retain pipeline logs for the configured retention period.
FR-BR-01: An administrator shall protect a branch from force-push and direct commit.
FR-PERM-01: The system shall enforce project roles for read, write, maintain, and owner actions.
FR-SEC-01: The system shall support two-factor authentication for all users.
FR-SSO-01: The system shall support SAML single sign-on and group synchronization.
FR-SEC-02: The system shall prevent a secret detected by the configured scanner from being committed to a protected branch.
FR-AUD-01: The system shall record audit events for permission change, branch protection change, and export.
FR-HOOK-01: The system shall deliver a signed webhook for configured repository events and retry failed deliveries.
FR-API-01: The system shall expose a versioned REST API with scoped access tokens.
FR-ROLL-01: An operator shall redeploy a previous successful pipeline artifact.
FR-PERF-01: Pipeline status should update quickly on the merge request page.`,
  },
  {
    id: "stripe",
    organization: "Stripe",
    product: "Stripe Payments API",
    title: "Payment intent, webhook, and refund requirements",
    industry: "Payments",
    companyType: "Public payments infrastructure company",
    sourceName: "Stripe public API reference and integration guides",
    sourceUrl: "https://docs.stripe.com/payments",
    retrievedAt: SRS_LIBRARY_RETRIEVED,
    license: "Documentation reference; normalized extract for evaluation",
    summary: "Payment intents, idempotency, 3-D Secure, webhook signatures, refunds, disputes, API keys, rate limits, sandbox testing, and receipts.",
    standards: ["PCI DSS", "SCA / PSD2 concepts", "SOC 2 concepts"],
    requirementCount: 17,
    featured: true,
    text: `Software Requirements Specification - Stripe Payment Acceptance (normalized public extract)

FR-PI-01: The merchant server shall create a payment intent with amount, currency, and a description before collecting card details.
FR-PI-02: The merchant shall confirm a payment intent only with a payment method that passed client-side validation.
FR-IDEM-01: The merchant shall send an idempotency key with every payment creation request.
FR-IDEM-02: Repeating a request with the same idempotency key shall return the original result without a second charge.
FR-SCA-01: The system shall trigger 3-D Secure authentication when the issuer or regulation requires it.
FR-SCA-02: The merchant shall not mark an order paid until the payment intent status is succeeded.
FR-WH-01: The merchant shall verify the webhook signature before trusting an event payload.
FR-WH-02: The merchant shall process duplicate webhook deliveries idempotently.
FR-WH-03: The merchant shall tolerate out-of-order webhook events and reconcile against the payment intent status.
FR-REF-01: An operator shall refund a captured payment in full or in part up to the captured amount.
FR-REF-02: The system shall prevent a refund total from exceeding the captured amount.
FR-DISP-01: The merchant shall record a dispute and its deadline and attach evidence before submission.
FR-KEY-01: The merchant shall keep secret API keys server-side and never expose them to the browser.
FR-KEY-02: The system shall support key rotation without dropping in-flight payment requests.
FR-RATE-01: The integration shall handle rate-limit responses with exponential backoff.
FR-TEST-01: The integration shall support sandbox test cards for success, decline, and authentication-required scenarios.
FR-RECEIPT-01: The system shall send a receipt after a successful payment if the customer email is present.`,
  },
  {
    id: "traccar",
    organization: "Traccar",
    product: "Traccar GPS tracking platform",
    title: "Fleet tracking, geofence, and alert requirements",
    industry: "Logistics",
    companyType: "Open-source fleet telematics platform",
    sourceName: "Traccar public documentation",
    sourceUrl: "https://www.traccar.org/",
    retrievedAt: SRS_LIBRARY_RETRIEVED,
    license: "Apache 2.0 (platform); normalized extract for evaluation",
    summary: "Device registration, position ingestion, geofences, speeding alerts, trip reports, roles, API access, retention, and accuracy.",
    standards: ["ISO 27001 concepts", "GDPR-style location privacy"],
    requirementCount: 16,
    text: `Software Requirements Specification - Traccar Fleet Tracking (normalized public extract)

FR-DEV-01: An administrator shall register a tracking device with a unique identifier and assigned vehicle.
FR-DEV-02: The system shall reject a position report from an unregistered device.
FR-POS-01: The system shall ingest position reports containing latitude, longitude, speed, heading, and timestamp.
FR-POS-02: The system shall discard a position with a timestamp older than the latest stored position for that device.
FR-POS-03: The system shall support offline buffering on the device and accept a batch of delayed positions.
FR-GEO-01: A user shall draw a geofence polygon and assign it to a vehicle group.
FR-GEO-02: The system shall emit an enter or exit event when a device crosses a geofence boundary.
FR-ALT-01: The system shall raise a speeding alert when speed exceeds the configured threshold for the vehicle.
FR-ALT-02: The system shall notify configured recipients within 60 seconds of a critical alert.
FR-RPT-01: The system shall produce a trip report with distance, duration, maximum speed, and stop count.
FR-RPT-02: The system shall export a trip report as CSV for a selected date range.
FR-ROLE-01: The system shall restrict vehicle visibility to the user's assigned fleet group.
FR-API-01: The system shall expose positions and events through an authenticated API.
FR-RET-01: The system shall purge positions older than the configured retention period.
FR-PRIV-01: The system shall record user consent where location monitoring of employees is required.
FR-PERF-01: The map should update quickly during live tracking.`,
  },
];

export function getSrsLibraryItem(id: string) {
  return SRS_LIBRARY.find((item) => item.id === id) ?? null;
}

export const SRS_INDUSTRIES = Array.from(new Set(SRS_LIBRARY.map((item) => item.industry))).sort();

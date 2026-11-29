# ERD — asosiy bog'lanishlar

To'liq jadvallar ro'yxati: [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md). Holat: rejalashtirilgan; har faza oxirida amalga oshirilgan qismga moslab yangilanadi.

## Hisob, ruxsat, audit

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "id"
  INSTITUTIONS ||--o{ FACULTIES : has
  FACULTIES ||--o{ SPECIALIZATIONS : has
  INSTITUTIONS ||--o{ PROFILES : studies_at
  PROFILES ||--o{ REGISTRATION_REVIEWS : reviewed
  PROFILES ||--o{ USER_ROLES : has
  ROLES ||--o{ USER_ROLES : granted
  ROLES ||--o{ ROLE_PERMISSIONS : has
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : in
  PROFILES ||--o{ EXPERT_ASSIGNMENTS : "expert / student"
  PROFILES ||--o{ SENSITIVE_ACCESS_GRANTS : grantee
  PROFILES ||--o{ AUDIT_LOGS : actor
```

## Ta'lim, baholash, kompetensiya

```mermaid
erDiagram
  MODULES ||--o{ COURSES : has
  COURSES ||--o{ UNITS : has
  UNITS ||--o{ LESSONS : has
  LESSONS ||--o{ LESSON_VERSIONS : versioned
  QUESTIONS ||--o{ QUESTION_VERSIONS : versioned
  ASSESSMENTS ||--o{ ASSESSMENT_FORMS : "equivalent forms"
  ASSESSMENT_FORMS }o--o{ QUESTION_VERSIONS : contains
  PROFILES ||--o{ ATTEMPTS : takes
  ASSESSMENT_FORMS ||--o{ ATTEMPTS : of
  ATTEMPTS ||--o{ ATTEMPT_ANSWERS : contains
  RUBRICS ||--o{ RUBRIC_CRITERIA : has
  RUBRIC_CRITERIA ||--o{ RUBRIC_SCORES : scored
  COMPETENCIES ||--o{ COMPETENCY_STATES : level
  PROFILES ||--o{ COMPETENCY_STATES : has
  PROFILES ||--o{ LEARNING_PLANS : has
  PROFILES ||--o{ SUBMISSIONS : submits
  SUBMISSIONS ||--o{ RUBRIC_SCORES : evaluated
```

## Loyihalar va to'lov

```mermaid
erDiagram
  PROFILES ||--o{ PROJECTS : owns
  PROJECTS ||--o{ PROJECT_MEMBERS : has
  PROJECTS ||--o{ PROJECT_VERSIONS : versioned
  PROJECTS ||--o{ PROJECT_REVIEWS : moderated
  PROFILES ||--o{ ORDERS : places
  PROJECTS ||--o{ ORDERS : for
  ORDERS ||--o{ PAYMENT_TRANSACTIONS : logs
  ORDERS ||--o| ENTITLEMENTS : grants
  ENTITLEMENTS ||--o{ DOWNLOADS : used
```

## AI va bilim bazasi

```mermaid
erDiagram
  PROFILES ||--o{ AI_RUNS : requests
  AI_RUNS ||--o{ AGENT_TASKS : decomposed
  AGENT_TASKS ||--o{ AGENT_MESSAGES : exchanges
  AI_RUNS ||--o{ AI_USAGE : costs
  PROFILES ||--o| LEARNER_MEMORY : owns
  KB_SOURCES ||--o{ KB_DOCUMENTS : contains
  KB_DOCUMENTS ||--o{ KB_DOCUMENT_VERSIONS : versioned
  KB_DOCUMENT_VERSIONS ||--o{ KB_CHUNKS : chunked
  KB_CHUNKS ||--o{ KB_CITATIONS : cited_in
  AI_RUNS ||--o{ KB_CITATIONS : uses
```

## Tadqiqot (alohida sxema)

```mermaid
erDiagram
  STUDIES ||--o{ PARTICIPANTS : enrolls
  PROFILES ||--o| PARTICIPANTS : "pseudonymized link"
  PARTICIPANTS ||--o{ CONSENTS : gives
  STUDIES ||--o{ COHORTS : "experimental / control"
  COHORTS ||--o{ COHORT_ASSIGNMENTS : has
  PARTICIPANTS ||--o{ COHORT_ASSIGNMENTS : assigned
  STUDIES ||--o{ MEASUREMENT_POINTS : has
  MEASUREMENT_POINTS ||--o{ INSTRUMENT_FORMS : uses
  PARTICIPANTS ||--o{ INTERVENTION_EXPOSURE : records
  STUDIES ||--o{ EXPORTS : produces
```

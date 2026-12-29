<div align="center">

# 🌿 Gram Arogya Connect

### Healthcare, closer to home.

A multilingual, offline-capable healthcare platform connecting rural communities, ASHA workers and primary healthcare centres.

![Version](https://img.shields.io/badge/Version-2.0.0-087F5B?style=for-the-badge)
![Node.js](https://img.shields.io/badge/Node.js-22+-339933?style=for-the-badge&logo=node.js&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Database-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![Express](https://img.shields.io/badge/Express.js-Backend-000000?style=for-the-badge&logo=express&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Enabled-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)

[Explore Features](#-key-features) •
[Installation](#-getting-started) •
[Architecture](#-system-architecture) •
[Roadmap](#-future-roadmap)

</div>

---

## 📖 Overview

Gram Arogya Connect is a mobile-first Progressive Web Application (PWA) designed to improve healthcare accessibility across rural India.

The platform brings patients, Accredited Social Health Activists (ASHA workers) and healthcare facilities together through a unified digital ecosystem.

It focuses on low-bandwidth environments, multilingual accessibility, patient-controlled health records and community healthcare coordination.

---

## 🎯 Problem Statement

Rural healthcare continues to face several accessibility challenges.

- Limited access to nearby healthcare facilities.
- Long waiting times and uncertain appointment availability.
- Fragmented medical records and misplaced prescriptions.
- Language barriers and limited digital literacy.
- Unreliable internet connectivity.
- Manual record management for ASHA workers.
- Difficulty coordinating patients and healthcare providers.
- Limited awareness of available healthcare services.

Gram Arogya Connect addresses these challenges through an accessible, centralized and offline-capable healthcare platform.

---

## 💡 Our Solution

Gram Arogya Connect provides a digital healthcare companion that enables users to:

- Discover nearby Primary Health Centres (PHCs).
- Schedule and manage healthcare visits.
- Maintain personal and family health information.
- Share medical summaries through patient-controlled QR codes.
- Manage daily medicine schedules.
- Access selected information offline.
- Receive multilingual navigation assistance.
- Coordinate community healthcare through verified ASHA workers.

---

## ✨ Key Features

### 🏠 Personalized Patient Dashboard

- Personalized greetings and daily overview.
- Upcoming appointment information.
- Healthcare activity timeline.
- Quick access to frequently used services.
- Family member switching.
- Interactive light and dark theme controls.
- Low-data mode.

### 🔐 Authentication and Account Management

- Patient and ASHA worker registration.
- Secure password hashing using scrypt.
- Persistent authentication across page refreshes.
- Remember-me functionality for up to 30 days.
- OTP-based password recovery.
- Profile management.
- Explicit logout and session invalidation.

### 🏥 PHC Discovery and Appointments

- Location-based healthcare facility discovery.
- Google Maps integration.
- Manual healthcare facility selection.
- Date-based appointment scheduling.
- App-based queue monitoring.
- Appointment cancellation.
- QR-based visit passes.
- Live queue updates using Socket.IO.

### 🪪 Digital Health Records

- Personalized Gram Arogya health card.
- Unique patient identification number.
- Blood group, conditions and allergy information.
- Family health profiles.
- Prescription photo storage.
- Printable medical summaries.
- Encrypted offline health passport.
- Patient-controlled medical record sharing.
- QR expiration and access revocation.
- Active sharing link monitoring.

### 👩‍⚕️ ASHA Worker Portal

- Dedicated ASHA worker registration.
- Facility and staff identity submission.
- Coordinator-controlled verification.
- Patient assignment and management.
- Village visit tracking.
- Offline visit completion.
- Synchronization after connectivity returns.
- Verification history and access revocation.

### 🏨 Hospital and PHC Integration

- Dedicated facility reception portal.
- Facility-specific authentication.
- QR-based appointment verification.
- Hospital registration number linking.
- Encrypted hospital record references.
- Patient consent confirmation.
- Real-time appointment linkage updates.

### 💊 Medicine Management

- Daily medicine schedules.
- Custom dosage instructions.
- Time-based medicine entries.
- Daily completion tracking.
- Individual family member schedules.

### 🤖 Sunita Tai — Digital Healthcare Assistant

Sunita Tai is the platform's multilingual digital assistant, designed to make healthcare navigation easier for users with varying levels of digital literacy.

Current capabilities include:

- Conversational navigation assistance.
- Appointment guidance.
- Medicine reminder guidance.
- Health record navigation.
- Browser-supported voice input.
- Text-to-speech assistance.
- English, Hindi and Marathi support.

The current assistant uses rule-based guidance and does not provide medical diagnosis or treatment recommendations.

### 📝 Visit Preparation

- Symptom selection.
- Personal visit notes.
- Preparation for clinician consultations.
- Camera and microphone device checks.

### 🚨 Emergency Assistance

- Quick-access SOS interface.
- Emergency calling through 112.
- Ambulance calling through 108.
- Dedicated mobile emergency navigation.

### 🌐 Multilingual Accessibility

| Language | Support |
|----------|---------|
| English | Available |
| हिन्दी — Hindi | Available |
| मराठी — Marathi | Available |

Some dynamic messages may still appear in English.

---

## 🔄 Application Workflow

```mermaid
flowchart TD
    A[Open Gram Arogya Connect] --> B[Register or Login]
    B --> C{Select User Role}

    C -->|Patient| D[Patient Dashboard]
    C -->|ASHA Worker| E[Worker Verification]

    D --> F[Find Nearby PHC]
    D --> G[Health Records]
    D --> H[Medicine Management]
    D --> I[Sunita Tai Assistant]

    F --> J[Select Facility]
    J --> K[Book Appointment]
    K --> L[Generate Visit QR]
    L --> M[Hospital Reception]
    M --> N[Verify Patient Identity]
    N --> O[Link Hospital Record]

    G --> P[Generate Doctor QR]
    P --> Q[Read-only Medical Summary]

    E --> R[Submit Staff and PHC Codes]
    R --> S[Coordinator Review]
    S --> T{Approved?}

    T -->|Yes| U[Assigned Patient Dashboard]
    T -->|No| V[Reapply for Verification]

    U --> W[Community Health Visits]
    W --> X[Offline Record Storage]
    X --> Y[Cloud Synchronization]

    O --> Z[(MongoDB)]
    Y --> Z
```

---

## 🏗️ System Architecture

```mermaid
flowchart TB
    subgraph Users
        A[Patient]
        B[ASHA Worker]
        C[Hospital Reception]
        D[Doctor]
    end

    subgraph Frontend
        E[Progressive Web Application]
        F[Service Worker]
        G[Encrypted Browser Storage]
    end

    subgraph Backend
        H[Node.js and Express]
        I[Authentication and Authorization]
        J[Appointment Management]
        K[Medical Record Sharing]
        L[ASHA Synchronization]
        M[Socket.IO]
    end

    subgraph Database
        N[(MongoDB)]
    end

    subgraph External_Services
        O[Google Maps Platform]
        P[OTP Delivery Gateway]
        Q[Hospital System]
    end

    A --> E
    B --> E
    C --> E
    D --> E

    E --> F
    E --> G
    E --> H

    H --> I
    H --> J
    H --> K
    H --> L
    H --> M

    I --> N
    J --> N
    K --> N
    L --> N

    H --> O
    H -.-> P
    Q -.-> H
    M --> E
```

Dashed connections represent integrations requiring external configuration or partner onboarding.

---

## 🛠️ Technology Stack

| Category | Technology |
|----------|------------|
| Frontend | HTML5, CSS3, JavaScript |
| Backend | Node.js, Express.js |
| Database | MongoDB |
| ODM | Mongoose |
| Real-time Communication | Socket.IO |
| Authentication | HttpOnly Cookie Sessions |
| Password Hashing | scrypt |
| Data Encryption | AES-256-GCM |
| Browser Cryptography | Web Crypto API |
| Offline Support | Service Workers, Cache API |
| Maps | Google Maps Platform |
| Voice Assistance | Web Speech API |
| QR Generation | Server-side SVG QR Encoder |
| Security Middleware | Helmet, Express Rate Limit |
| Testing | Node.js Test Runner, Playwright |
| Version Control | Git and GitHub |

---

## 📱 Offline-First Capabilities

Gram Arogya Connect supports selected healthcare workflows in environments with intermittent internet connectivity.

| Functionality | Offline Support |
|---------------|-----------------|
| Previously installed application shell | ✅ |
| Saved offline health passport | ✅ |
| Saved visit passes | Encrypted snapshot, unlocked separately |
| Profile edits while signed in | Review the local draft and save online |
| Hospital check-in and linking | Online only |
| Encrypted local family information | ✅ |
| Locally stored prescription photos | ✅ |
| ASHA visit completion after roster loading | ✅ |
| Pending ASHA visit synchronization | On reconnection |
| New account registration | ❌ |
| Fresh authentication | ❌ |
| Live appointment booking | ❌ |
| Real-time queue updates | ❌ |
| Doctor QR record retrieval | ❌ |

Local encrypted information requires access to the appropriate unlocked device storage.

---

## 📲 QR-Based Healthcare Integration

The application uses two independent QR workflows.

### 1. Appointment QR

Generated when a patient successfully books an appointment.

```mermaid
sequenceDiagram
    participant P as Patient
    participant A as Application
    participant D as Database
    participant H as Hospital Reception

    P->>A: Book appointment
    A->>D: Save appointment
    D-->>A: Unique visit token
    A-->>P: Display appointment QR
    P->>H: Present QR
    H->>A: Verify facility and token
    A-->>H: Return appointment details
    H->>H: Confirm identity and consent
    H->>A: Submit hospital record reference
    A->>D: Store encrypted reference
    A-->>P: Update linkage status
```

### 2. Medical Record QR

Generated with patient consent for sharing a medical summary.

- Contains a randomly generated access link.
- Provides read-only access.
- Displays the latest saved medical summary.
- Supports configurable expiration.
- Allows patients to revoke access.
- Excludes locally stored prescription photos and dependent profiles.

Anyone possessing an active medical record link can access the shared summary until expiration or revocation.

---

## 👩‍⚕️ ASHA Worker Verification

ASHA workers must complete an approval process before accessing assigned patient records.

### Verification Process

1. Register as an ASHA worker.
2. Submit the PHC code and staff identification code.
3. Receive a unique application reference.
4. A trusted coordinator checks the worker's identity and independent PHC roster.
5. The coordinator approves or rejects the application.
6. Approved workers receive individual patient assignments.
7. The worker signs in again to access authorized records.

### Coordinator Commands

Run these commands from an authorized server terminal.

```bash
node scripts/asha.js pending
```

```bash
node scripts/asha.js verify WORKER_PID REVIEWER_CODE REFERENCE
```

```bash
node scripts/asha.js reject WORKER_PID REVIEWER_CODE REFERENCE
```

```bash
node scripts/asha.js assign WORKER_PID PATIENT_PID
```

```bash
node scripts/asha.js unassign WORKER_PID PATIENT_PID
```

```bash
node scripts/asha.js revoke WORKER_PID REVIEWER_CODE
```

The current verification process relies on trusted human review. Government registry verification is planned for future integration.

---

## 📂 Project Structure

```text
Gram-Arogya-Connect/
│
├── Gram-Arogya-Connect-v1.5.5/
│   │
│   ├── public/
│   │   ├── css/
│   │   │   ├── style.css
│   │   │   ├── care.css
│   │   │   ├── doctor.css
│   │   │   ├── desk.css
│   │   │   ├── visits.css
│   │   │   └── worker.css
│   │   │
│   │   ├── js/
│   │   │   ├── app.js
│   │   │   ├── care.js
│   │   │   ├── doctor.js
│   │   │   ├── desk.js
│   │   │   ├── recovery.js
│   │   │   ├── visits.js
│   │   │   ├── worker.js
│   │   │   └── locales.js
│   │   │
│   │   ├── images/
│   │   ├── index.html
│   │   ├── doctor.html
│   │   ├── desk.html
│   │   ├── manifest.webmanifest
│   │   └── sw.js
│   │
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── utils/
│   │   ├── validators/
│   │   ├── vendor/
│   │   └── server.js
│   │
│   ├── scripts/
│   │   ├── asha.js
│   │   └── facility-key.js
│   │
│   ├── tests/
│   ├── .qa/
│   ├── .env.example
│   ├── package.json
│   ├── package-lock.json
│   ├── DIT-WORKFLOW.md
│   ├── RECOVERY.md
│   └── README.md
│
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites

Install the following software.

- Node.js 22.13+ or Node.js 24
- npm
- MongoDB Community Server or MongoDB Atlas
- Git
- A modern web browser

### 1. Clone the Repository

```bash
git clone https://github.com/apoorv-git-code/Gram-Arogya-Connect.git
```

### 2. Navigate to the Application

```bash
cd Gram-Arogya-Connect
cd Gram-Arogya-Connect-v1.5.5
```

### 3. Install Dependencies

```bash
npm ci
```

### 4. Configure Environment Variables

Create a `.env` file using the supplied example.

#### Windows PowerShell

```powershell
Copy-Item .env.example .env
```

#### Linux / macOS

```bash
cp .env.example .env
```

Configure the required environment variables.

```env
PORT=4000

NODE_ENV=development

CLIENT_ORIGIN=http://localhost:4000

PUBLIC_BASE_URL=http://localhost:4000

MONGODB_URI=mongodb://127.0.0.1:27017/gram_arogya_connect_v15

ENCRYPTION_KEY=

GOOGLE_MAPS_EMBED_KEY=
GOOGLE_MAPS_SERVER_KEY=

RESET_WEBHOOK_URL=
RESET_WEBHOOK_TOKEN=
RESET_HMAC_KEY=
RESET_DEMO_CONSOLE=false

RECORD_SHARE_DAYS=30

FACILITY_PARTNERS=[]

RATE_LIMIT_PER_MINUTE=120
SOS_RATE_LIMIT_PER_MINUTE=10
```

### 5. Generate an Encryption Key

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Copy the generated value into `ENCRYPTION_KEY`.

> Never commit your `.env` file. Keep the encryption key stable across restarts and deployments. Losing it may make existing encrypted records unreadable.

### 6. Start the Application

```bash
npm start
```

Open the application in your browser.

- Patient Portal — http://localhost:4000
- Hospital Reception — http://localhost:4000/desk.html
- API Health Check — http://localhost:4000/api/v1/health

### Development Mode

```bash
npm run dev
```

---

## 🎬 Hackathon Demonstration

The project includes an isolated demonstration environment using a temporary MongoDB instance.

### Install Demo Dependencies

```bash
npm ci --prefix .qa
```

The demo requires a locally installed MongoDB executable.

Windows MongoDB 8.2 is automatically detected in its standard installation directory. Other installations can specify the executable using `MONGOMS_SYSTEM_BINARY`.

### Start Demo Mode

```bash
npm run demo
```

| Portal | URL |
|--------|-----|
| Patient Application | http://127.0.0.1:4198 |
| Hospital Reception | http://127.0.0.1:4198/desk.html |

The demonstration environment generates:

- A temporary database.
- A temporary encryption key.
- A demonstration PHC.
- A private facility access key.
- Console-based password recovery codes.

Use fictional patient information only. Each demonstration starts with a fresh database.

### Recommended Demonstration Sequence

1. Register and sign in as a patient.
2. Create a digital health profile.
3. Select DIT Demo PHC.
4. Book an appointment.
5. Generate an appointment QR.
6. Verify the appointment through hospital reception.
7. Link a fictional hospital registration number.
8. Generate a medical record QR.
9. Demonstrate doctor access and patient-controlled revocation.
10. Demonstrate ASHA verification and patient assignment.
11. Demonstrate the offline health passport.
12. Explore multilingual assistance and accessibility features.

See the [complete demonstration workflow](Gram-Arogya-Connect-v1.5.5/DIT-WORKFLOW.md).

---

## 🔌 API Documentation

Base API URL

```text
/api/v1
```

### Authentication

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/register` | Register an account |
| POST | `/auth/login` | Authenticate a user |
| GET | `/auth/me` | Retrieve the active session |
| POST | `/auth/logout` | Invalidate the session |
| POST | `/auth/forgot-password` | Request a recovery code |
| POST | `/auth/reset-password` | Reset account password |
| POST | `/auth/location` | Save location or selected PHC |

### Health Records

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/profile` | Retrieve patient profile |
| POST | `/profile` | Save patient profile |
| POST | `/profile/batch` | Synchronize profile records |
| POST | `/profile/share` | Generate a doctor QR |
| GET | `/profile/share` | Retrieve active sharing count |
| DELETE | `/profile/share` | Revoke active doctor links |
| GET | `/shared-record/:token` | Retrieve shared medical summary |

### Appointments and Facilities

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/facilities/nearby` | Find nearby healthcare facilities |
| GET | `/facilities/partners` | List participating facilities |
| GET | `/queue` | Retrieve appointment queue |
| GET | `/appointments` | Retrieve upcoming visits |
| POST | `/appointments` | Book an appointment |
| DELETE | `/appointments/:tokenNumber` | Cancel an appointment |

### Hospital Reception

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/desk/schedule` | View the facility’s seven-day schedule without patient identifiers |
| PUT | `/desk/check-in` | Check in a confirmed visit today using its pass |
| POST | `/desk/visit` | Verify a visit token |
| PUT | `/desk/visit` | Link a hospital record reference |

### ASHA Workers

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/asha/application` | Submit verification request |
| GET | `/asha/patients` | Retrieve assigned patients |
| POST | `/sync/asha` | Synchronize visit records |
| GET | `/sync/asha` | Retrieve synchronization history |

### System

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Application health check |
| POST | `/sos` | Emergency integration endpoint |

The emergency API returns an unavailable response until a dispatch provider is configured.

---

## 🔒 Security and Privacy

The application includes the following security measures.

- AES-256-GCM encryption for sensitive record fields.
- Password hashing using scrypt.
- Cryptographically generated session tokens.
- HttpOnly and SameSite session cookies.
- Role-based authorization.
- Patient-specific record access.
- Assignment-based ASHA permissions.
- Expiring and revocable medical record links.
- Encrypted browser-side health information.
- API rate limiting.
- Helmet security middleware.
- Request validation and input sanitization.
- Facility-specific authentication.
- Encrypted hospital record references.

### Data Storage

| Information | Storage |
|-------------|---------|
| User accounts | MongoDB |
| Sensitive medical profile fields | Encrypted MongoDB records |
| Appointments | MongoDB |
| Patient assignments | MongoDB |
| Hospital record references | Encrypted MongoDB fields |
| Family profiles | Encrypted browser storage |
| Prescription photographs | Encrypted browser storage |
| Medicine schedules | Encrypted browser storage |
| Offline health passport | Passphrase-protected browser storage |

Password recovery cannot decrypt previous device-only information encrypted using the original password.

Production deployment requires additional security testing, privacy review, verified contact ownership and appropriate healthcare data governance.

---

## 🧪 Testing

Run the automated test suite.

```bash
npm test
```

The project includes tests covering:

- Authentication and session persistence.
- Password recovery and session invalidation.
- Appointment booking and cancellation.
- Concurrent appointment conflicts.
- Healthcare facility discovery.
- Hospital record linking.
- Medical record sharing permissions.
- ASHA worker authorization.
- Offline application caching.
- Patient record isolation.
- Emergency service availability.

### Browser Testing

Additional browser automation scripts are available in `.qa/`.

```bash
node .qa/records.cjs
node .qa/theme.cjs
node .qa/dit.cjs
node .qa/recovery.cjs
```

These scripts require the QA dependencies, compatible MongoDB configuration and Microsoft Edge.

---

## ⚙️ External Integrations

| Integration | Status |
|-------------|--------|
| MongoDB | Implemented |
| Google Maps Search | Implemented |
| Google Places API | Configurable |
| Google Maps Embed | Configurable |
| Socket.IO | Implemented |
| Browser Speech Recognition | Browser-dependent |
| Text-to-Speech | Browser-dependent |
| SMS and Email OTP | Gateway configuration required |
| Hospital Record Linking API | Implemented |
| Live Hospital Database Synchronization | Planned |
| ABDM / ABHA Integration | Planned |
| Government ASHA Registry | Planned |
| Live Video Consultation | Planned |
| Emergency Ambulance Dispatch | Planned |

---

## 🛣️ Future Roadmap

### Phase 1 — Core Healthcare Platform

- [x] Patient authentication and registration
- [x] Persistent login sessions
- [x] Password recovery
- [x] Multilingual interface
- [x] Personalized dashboard
- [x] Digital health records
- [x] Appointment booking
- [x] QR-based visit passes
- [x] Medical record sharing
- [x] ASHA worker verification
- [x] Family profile management
- [x] Light and dark themes
- [x] Low-data mode
- [x] Hospital record reference linking

### Phase 2 — Healthcare Coordination

- [x] Hospital reception dashboard with check-in and schedule filters
- [ ] Individual doctor and receptionist accounts
- [ ] Live hospital appointment confirmation
- [ ] Appointment rescheduling
- [x] Encrypted offline appointment passes
- [ ] Medical history timeline
- [ ] Digital prescription management
- [ ] Patient consent and access history
- [ ] Verified phone and email registration
- [ ] Medicine push notifications

### Phase 3 — Intelligent Assistance

- [ ] AI-powered Sunita Tai assistant
- [ ] Multilingual conversational voice assistance
- [ ] Prescription OCR with human verification
- [ ] Assisted appointment scheduling
- [ ] Accessibility mode for elderly users
- [ ] Expanded regional language support
- [ ] Community healthcare analytics

### Phase 4 — Healthcare Ecosystem Integration

- [ ] ABDM sandbox integration
- [ ] Authorized ABHA verification
- [ ] Standards-based health record exchange
- [ ] Hospital management system integration
- [ ] Secure teleconsultation
- [ ] Authorized emergency service integration
- [ ] District-level healthcare analytics

---

## 🌍 Sustainable Development Goals

The project aligns with the following United Nations Sustainable Development Goals.

| SDG | Objective |
|-----|-----------|
| SDG 3 | Good Health and Well-Being |
| SDG 9 | Industry, Innovation and Infrastructure |
| SDG 10 | Reduced Inequalities |
| SDG 17 | Partnerships for the Goals |

---

## ⚠️ Medical Disclaimer

Gram Arogya Connect is a healthcare coordination and accessibility platform under development.

- It does not provide automated medical diagnosis.
- It does not replace qualified healthcare professionals.
- Appointment reservations represent application-managed visits.
- Hospital confirmation depends on participating facilities.
- Emergency calling relies on the user's device and available network.
- Live government healthcare integrations require authorization.
- Demonstrations should use synthetic healthcare information.

The current version is intended for development, evaluation and hackathon demonstrations.

---

## 🤝 Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a feature branch.

```bash
git checkout -b feature/your-feature
```

3. Implement and test your changes.

```bash
npm test
```

4. Commit your changes.

```bash
git commit -m "Add your feature"
```

5. Push your branch.

```bash
git push origin feature/your-feature
```

6. Open a pull request.

Please avoid including credentials, private healthcare information or real patient data in contributions.

---

## 👨‍💻 Project Maintainer

**Apoorv Mishra**

[![GitHub](https://img.shields.io/badge/GitHub-apoorv--git--code-181717?style=for-the-badge&logo=github)](https://github.com/apoorv-git-code)

### Repository

[Gram Arogya Connect](https://github.com/apoorv-git-code/Gram-Arogya-Connect)

---

## 📄 License

This project's package metadata specifies the MIT License.

Third-party libraries and bundled components remain subject to their respective licenses.

---

<div align="center">

### 🌿 Gram Arogya Connect

**Connecting villages. Empowering communities. Improving healthcare accessibility.**

Built with ❤️ for rural India.

</div>

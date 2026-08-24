# BuildConnect — Backend (SIH 2026)

BuildConnect is a hyper-local workforce platform connecting customers and employers with verified local skilled workers (electricians, plumbers, carpenters, painters, technicians, etc.).

---

## 1. Project Overview

The core MVP journey for BuildConnect is:
```
Requirement ──▶ Discover ──▶ Compare ──▶ Hire / Book ──▶ Complete Job ──▶ Review & Reputation
```

This repository contains the complete backend implementation for:
- **Step 1**: Backend Foundation & PostgreSQL Prisma Schema
- **Step 2**: Authentication & Role-Based Authorization (JWT, RBAC, Bcrypt)
- **Step 3**: Worker Onboarding, Skill Tagging, Availability Scheduling & Admin Verification
- **Step 4**: Hyper-Local Worker Discovery & Public Worker Profile
- **Step 5**: Worker Comparison & Decision Engine (Deterministic Decision Support)
- **Step 6**: Booking / Hiring & Controlled Job Lifecycle Management
- **Step 7**: Reviews, Ratings & Worker Reputation System

> **Note on AI & Advanced Features**:
> AI features (smart worker matching, dynamic demand forecasting, reliability scoring), Payment Gateways, Real-time Chat, and Push Notifications are intentionally scheduled for upcoming phases and are **not** implemented in this step. Structured reputation data created in Step 7 is designed to serve as trustworthy input for future AI matching models.

---

## 2. Technology Stack

- **Runtime**: Node.js (v18+)
- **Framework**: Express.js (v4.x)
- **Database**: PostgreSQL
- **ORM**: Prisma ORM (v6.x)
- **Authentication**: JSON Web Tokens (`jsonwebtoken`), `bcrypt` (Salt rounds: 10)
- **Geographic Distance**: Haversine Spherical Formula (Deterministic, in-memory)
- **Decision Engine**: Multi-factor normalized scoring algorithm (Explainable, non-AI)
- **Security & Validation**: `cors`, `dotenv`, `express-validator`
- **Testing**: Node.js Native Test Runner (`node:test`) & `supertest`

---

## 3. Directory Structure

```
backend/
├── src/
│   ├── config/
│   │   ├── database.js                    # Prisma client lifecycle and connection manager
│   │   └── env.js                         # Centralized environment loader & validation
│   ├── controllers/
│   │   ├── authController.js              # Authentication & user profile controller
│   │   ├── workerController.js            # Worker profile, services, availability & documents
│   │   ├── discoveryController.js         # Hyper-local worker discovery controller
│   │   ├── comparisonController.js        # Multi-worker comparison & decision support
│   │   ├── jobController.js               # Booking creation & controlled lifecycle transitions
│   │   ├── reviewController.js            # Customer review submission & review retrieval
│   │   ├── adminVerificationController.js # Admin review, dossier, approval & rejection
│   │   └── healthController.js            # System health and database connectivity probes
│   ├── middleware/
│   │   ├── authMiddleware.js              # JWT Bearer verification & active user loader
│   │   ├── roleMiddleware.js              # Role-Based Access Control (RBAC) middleware
│   │   ├── errorHandler.js                # Centralized error handler (Prisma + AppError)
│   │   └── notFoundHandler.js             # 404 Route Not Found middleware
│   ├── routes/
│   │   ├── authRoutes.js                  # /api/auth routes
│   │   ├── workerRoutes.js                # /api/workers routes (discover, compare, :workerId, reviews)
│   │   ├── jobRoutes.js                   # /api/jobs routes
│   │   ├── reviewRoutes.js                # /api/reviews routes (create review, my reviews)
│   │   ├── adminRoutes.js                 # /api/admin routes
│   │   ├── healthRoutes.js                # /api/health routes
│   │   └── index.js                       # Master API router
│   ├── services/
│   │   ├── authService.js                 # User auth, registration, bcrypt, token issuance
│   │   ├── workerService.js               # Worker profile, skill association & schedule logic
│   │   ├── discoveryService.js            # Geographic Haversine filtering & candidate ranking
│   │   ├── comparisonService.js           # Multi-worker data aggregation & review summaries
│   │   ├── comparisonScoreService.js      # Deterministic 0-100 baseline score & strengths engine
│   │   ├── jobService.js                  # Job creation, schedule conflict checks & state machine
│   │   ├── reviewService.js               # Review eligibility, transaction & reputation calculation
│   │   ├── documentService.js             # KYC document submissions & verification summary
│   │   ├── verificationService.js         # Admin approval prerequisites & audit logging
│   │   └── healthService.js               # Health check business logic
│   ├── utils/
│   │   ├── apiResponse.js                 # Uniform JSON response envelope helper
│   │   ├── appError.js                    # Custom Operational Error class
│   │   ├── geo.js                         # Haversine distance computation formula
│   │   └── jwt.js                         # JWT signing and verification utility
│   ├── validators/
│   │   ├── authValidators.js              # Express-validator rules for auth endpoints
│   │   ├── workerValidators.js            # Express-validator rules for worker onboarding
│   │   ├── discoveryValidators.js         # Express-validator rules for worker discovery
│   │   ├── comparisonValidators.js        # Express-validator rules for worker comparison
│   │   ├── jobValidators.js               # Express-validator rules for booking creation & reasons
│   │   ├── reviewValidators.js            # Express-validator rules for reviews & ratings
│   │   ├── verificationValidators.js      # Express-validator rules for admin actions
│   │   └── validateRequest.js             # Reusable validation error interceptor
│   ├── app.js                             # Express application setup & middleware assembly
│   └── server.js                          # Server entrypoint with graceful shutdown handlers
├── prisma/
│   ├── schema.prisma                      # Complete PostgreSQL database schema (11 models)
│   └── seed.js                            # Database seed script for Admin and standard Services
├── tests/
│   ├── auth.test.js                       # Auth & RBAC test suite (15 cases)
│   ├── worker.test.js                     # Worker onboarding & verification test suite (20 cases)
│   ├── discovery.test.js                  # Hyper-local discovery test suite (20 cases)
│   ├── comparison.test.js                 # Worker comparison test suite (20 cases)
│   ├── job.test.js                        # Booking & job lifecycle test suite (24 cases)
│   ├── review.test.js                     # Reviews, ratings & reputation test suite (14 cases)
│   └── health.test.js                     # Health check endpoint tests (4 cases)
├── package.json                           # Project dependencies and npm scripts
└── README.md                              # Comprehensive documentation
```

---

## 4. Step 7 Architecture & Reputation Logic

```
REAL COMPLETED JOB  ──▶  ELIGIBLE CUSTOMER  ──▶  ONE REVIEW  ──▶  RATING + COMMENT  ──▶  WORKER REPUTATION
```

### Review Model (`prisma/schema.prisma`)
```prisma
model Review {
  id         String        @id @default(uuid())
  jobId      String        @unique // DB unique constraint: 1 review per job
  job        Job           @relation(fields: [jobId], references: [id], onDelete: Cascade)
  customerId String
  customer   User          @relation("CustomerReviews", fields: [customerId], references: [id], onDelete: Restrict)
  workerId   String
  worker     WorkerProfile @relation("WorkerReviews", fields: [workerId], references: [id], onDelete: Restrict)
  rating     Int           // Integer: 1 to 5
  comment    String?       @db.Text
  createdAt  DateTime      @default(now())
  updatedAt  DateTime      @updatedAt

  @@index([workerId])
  @@index([customerId])
}
```

### Reputation Update Mechanism
Review creation executes inside an atomic `prisma.$transaction`:
1. Checks eligibility: Job exists, customer owns job (`job.customerId === req.user.id`), status is strictly `COMPLETED`.
2. Inserts `Review` record (`jobId` unique constraint prevents race conditions).
3. Aggregates all reviews for `workerId` (`_avg.rating` and `_count.rating`).
4. Updates `WorkerProfile`: `averageRating` (rounded to 1 decimal place, e.g. `4.6`), `totalReviews` (count). `totalJobs` remains untouched.

---

## 5. API Endpoints Reference

### A. Review Routes (`/api/reviews` & `/api/workers/:workerId/reviews`)
| Method | Endpoint | Access Roles | Description | Status Code |
|---|---|---|---|---|
| `POST` | `/api/reviews` | `CUSTOMER`, `EMPLOYER` | Submit review for a completed job | `201 Created` / `400` / `403` |
| `GET` | `/api/reviews/my` | `CUSTOMER`, `EMPLOYER` | List reviews submitted by authenticated customer | `200 OK` |
| `GET` | `/api/reviews/worker/:workerId` | Public / Auth | List paginated reviews for a worker | `200 OK` / `404` |
| `GET` | `/api/workers/:workerId/reviews` | Public / Auth | Alias route for paginated worker reviews | `200 OK` / `404` |

---

## 6. Development & Testing Commands

```bash
# 1. Install dependencies
npm install

# 2. Validate Prisma schema & generate client
npm run prisma:validate
npm run prisma:generate

# 3. Seed database
npm run prisma:seed

# 4. Start dev server
npm run dev

# 5. Run all 117 automated tests
npm test
```

---

## 7. Test Suite Summary

Total Test Cases: **117 passing (0 failures)** across 7 suites:
- `tests/health.test.js`: 4 tests
- `tests/auth.test.js`: 15 tests
- `tests/worker.test.js`: 20 tests
- `tests/discovery.test.js`: 20 tests
- `tests/comparison.test.js`: 20 tests
- `tests/job.test.js`: 24 tests
- `tests/review.test.js`: 14 tests

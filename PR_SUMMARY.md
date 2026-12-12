# feat(api, admin-portal): Full Backend API & Admin Panel Implementation

## Summary
Implements the complete backend API (`apps/api`), database schema (`packages/database`), and Admin Portal (`apps/admin-portal`) for managing the Incubation Center platform, including authentication, hierarchical RBAC, team/user management, website CMS, candidate induction & evaluation, and system activity auditing.

## Key Changes

### 1. Backend API (`apps/api`)
- **Auth & Security Middleware**: Session/cookie & Bearer token authentication (`requireAuth`, `optionalAuth`), Super Admin guard (`requireAdmin`), and permission/team RBAC enforcement (`authorize`, `team-rbac`).
- **Users, Roles & Teams**:
  - Super Admin user CRUD, ban/unsuspend, and role management (`/api/users`, `/api/roles`).
  - Team management (`/api/teams`) with single-team membership, automatic role sync to team Leads/Co-Leads, rank-based designation updates, and a `TeamMemberRequest` approval queue for Lead/Co-Lead/Developer member add/create/delete actions.
- **Website CMS (`/api/cms`, `/api/public`)**: CRUD and category management for Notices, Startups/Incubations, Events, Entrepreneurship Talks, Gallery, FAQs, and Inquiries/Queries, plus media upload support (`/api/upload`).
- **Induction & Evaluation (`/api/induction`)**: Candidate applications, interview rounds, scoring parameters, evaluator assessments, and candidate-to-user conversion.
- **Dashboard & Activity Logs (`/api/dashboard`, `/api/activity-logs`, `/api/settings`)**: Aggregated dashboard stats and scoped real-time audit logs (`Super Admin` > `Lead` > `Co-Lead` > `Member`).

### 2. Database (`packages/database`)
- **Prisma Schema (`schema.prisma`)**: Auth/session models, RBAC (`Role`, `Permission`, `UserRole`, `RolePermission`), `Team`, `TeamMember`, `TeamRole`, `TeamMemberRequest`, CMS models (`CmsNotice`, `CmsIncubation`, `CmsEvent`, `CmsGalleryItem`, `CmsFaq`, `CmsTalk`, `CmsQuery`, `CmsCategory`), Induction models, `SystemActivityLog`, and `SystemSetting`.
- **Optimization**: Added composite/query indexes and explicit `select` projections across API services to minimize DB load.

### 3. Admin Panel (`apps/admin-portal`)
- **Auth & Navigation**: Google OAuth sign-in, route protection (`ProtectedRoute`, `AuthContext`), dynamic role-filtered sidebar, global search, and dark/light theme support (`ThemeContext`).
- **Dashboard & Audit**: Live KPI overview, recent queries, and searchable/filterable Activity Logs.
- **Administration**: Users, Role Management, Teams & Team-Specific Management (with Pending Member Requests queue and Lead/Co-Lead designation controls), and Profile management.
- **Main Website CMS & Induction**: Management interfaces with modals, rich-text editing, image uploads, and pagination for Notices, Incubations, Events, Talks, Gallery, FAQs, Queries, Candidates, Evaluation Scorecard, and Induction Settings.

## Verification
- `pnpm --filter @repo/database exec prisma db push` & `pnpm db:generate` — schema synced and Prisma Client generated.
- `pnpm --filter api check-types` — passed (`0` errors).
- `pnpm --filter admin-portal lint` — passed (`0` errors).

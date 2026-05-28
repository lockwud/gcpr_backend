# Web Admin Portal RBAC Implementation Guide

## Overview

This guide documents the implementation of Role-Based Access Control (RBAC) for the GCPR platform's web admin portal, enabling:
- **Admin users** to manage the system based on assigned roles
- **Service Providers** to gain additional capabilities through role assignments
- **Caregivers** to remain restricted to mobile-first clinical workflows (no RBAC roles)

## Architecture

### Hybrid Authorization Model

The system uses two complementary authorization layers:

1. **UserType (Base Layer)** - Determines core workflow access
   - `CAREGIVER` - Mobile-first, family/caregiver workflows only
   - `SERVICE_PROVIDER` - Mobile + Web, clinical workflows + optional admin capabilities
   - `ADMIN` - Web-first, system management + optional clinical workflows

2. **RBAC Roles (Enhancement Layer)** - Granular permissions for extended capabilities
   - Only assignable to `SERVICE_PROVIDER` and `ADMIN` user types
   - Caregivers cannot receive RBAC roles (enforced at service layer)

### Key Design Decisions

#### 1. Separation of Concerns
- **Mobile Flow**: Unchanged - continues to use UserType-based authorization
- **Web Admin Portal**: Uses RBAC roles for granular permission control
- **Clinical Workflows**: Require both appropriate UserType AND verification status

#### 2. Admin User Types
Two approaches supported:

**Option A: Pure Admin (ADMIN UserType)**
```javascript
{
  userType: "ADMIN",
  // Requires RBAC role assignment for any capabilities
  // Best for: Administrative staff, non-clinical roles
}
```

**Option B: Clinician-Admin (SERVICE_PROVIDER + ADMIN Role)**
```javascript
{
  userType: "SERVICE_PROVIDER",
  userRoles: [{ slug: "ADMIN" }],
  // Has clinical capabilities by default + admin capabilities via role
  // Best for: Senior clinicians managing the platform
}
```

#### 3. Authorization Flow

```
Request → Auth Middleware → Check UserType OR RBAC Role → Allow/Deny
                              ↓
                    If ADMIN role assigned → Auto-pass (superuser)
                              ↓
                    If no ADMIN role → Check specific requirements
```

## Implementation Details

### Database Schema

The Prisma schema already includes:
- `User.userType` enum (CAREGIVER, SERVICE_PROVIDER, ADMIN)
- `AppRole` model - Role definitions (slug, name, description)
- `Permission` model - Permission codes (e.g., "users.list", "provider.verify")
- `UserRole` junction table - Assigns roles to users with scope
- `UserPermission` junction table - Direct permission overrides
- `RolePermission` junction table - Maps permissions to roles
- `AssignmentScopeType` enum - GLOBAL, ORGANIZATION, SERVICE_PROVIDER, COMMUNITY

### Default Roles & Permissions

Seeded via `/src/utils/rbacSeed.js`:

| Role | Permissions |
|------|-------------|
| ADMIN | All permissions (full platform control) |
| IT_SUPPORT | users.list, users.read |
| SUPPORT_AGENT | support.list, support.manage, users.read |
| EMERGENCY_RESPONSE | users.read, patient.read, patient.list |
| CLINICAL_REVIEWER | patient.list, patient.read, provider.read |
| COMMUNITY_MODERATOR | community.list, community.delete, community.member.remove |
| CONTENT_MANAGER | faq.manage, content.manage |
| PROVIDER_VERIFIER | provider.list, provider.read, provider.verify |
| ANALYTICS_MANAGER | metrics.system, metrics.providers |
| TELEHEALTH_COORDINATOR | telehealth.manage |

### Middleware Functions

Available in `/src/middlewares/auth.js`:

1. **`authorize(allowedUserTypes)`** - UserType-based check
   ```javascript
   router.post("/assessments", authorize(["SERVICE_PROVIDER"]), handler);
   ```

2. **`requireRbacRole(allowedSlugs)`** - RBAC role check
   ```javascript
   router.get("/admin/users", requireRbacRole(["ADMIN", "IT_SUPPORT"]), handler);
   ```

3. **`requirePermission(permissionCode)`** - Permission-level check
   ```javascript
   router.patch("/providers/:id/verify", requirePermission("provider.verify"), handler);
   ```

4. **`authorizeOrRbacRole(allowedUserTypes, allowedRoleSlugs)`** - Hybrid check
   ```javascript
   router.get("/dashboard", authorizeOrRbacRole(["SERVICE_PROVIDER"], ["ANALYTICS_MANAGER"]), handler);
   ```

### Service Layer Guards

Enforced in `/src/modules/admin/rbac.service.js`:

```javascript
// Prevent role assignment to caregivers
if (user.userType === "CAREGIVER") {
  throw new gcprError(
    HttpStatus.FORBIDDEN,
    "RBAC roles cannot be assigned to caregivers..."
  );
}

// Prevent direct permission grants to caregivers
if (user.userType === "CAREGIVER") {
  throw new gcprError(
    HttpStatus.FORBIDDEN,
    "Permissions cannot be granted directly to caregivers..."
  );
}
```

## API Endpoints

### RBAC Management (`/admin/rbac`)

| Method | Endpoint | Required Role | Description |
|--------|----------|---------------|-------------|
| GET | `/roles` | ADMIN | List all roles with permissions |
| POST | `/roles` | ADMIN | Create new role |
| GET | `/roles/:roleId` | ADMIN | Get role details |
| PUT | `/roles/:roleId` | ADMIN | Update role |
| DELETE | `/roles/:roleId` | ADMIN | Delete role |
| GET | `/permissions` | ADMIN | List all permissions |
| POST | `/permissions` | ADMIN | Create new permission |
| PUT | `/permissions/:permissionId` | ADMIN | Update permission |
| DELETE | `/permissions/:permissionId` | ADMIN | Delete permission |
| POST | `/roles/:roleId/permissions/:permissionId` | ADMIN | Assign permission to role |
| DELETE | `/roles/:roleId/permissions/:permissionId` | ADMIN | Remove permission from role |
| PUT | `/roles/:roleId/permissions` | ADMIN | Set all role permissions (bulk) |
| GET | `/users/:userId/roles` | ADMIN | Get user's assigned roles |
| POST | `/users/:userId/roles` | ADMIN | Assign role to user |
| DELETE | `/users/:userId/roles/:roleId` | ADMIN | Revoke role from user |
| GET | `/users/:userId/permissions` | ADMIN | Get user's effective permissions |
| POST | `/users/:userId/permissions` | ADMIN | Grant/deny direct permission |
| DELETE | `/users/:userId/permissions/:permissionId` | ADMIN | Remove direct permission override |
| GET | `/check-permission?permission=code` | Any authenticated | Check if current user has permission |

### Admin Management (`/admin`)

| Method | Endpoint | Required Role | Description |
|--------|----------|---------------|-------------|
| POST | `/bootstrap` | Bootstrap secret | Initialize RBAC + assign first admin |
| POST | `/rbac/seed` | ADMIN | Re-seed default roles/permissions |
| GET | `/users` | ADMIN, IT_SUPPORT | List all users |
| GET | `/users/:id` | ADMIN, IT_SUPPORT | Get user details |
| PATCH | `/users/:id/status` | ADMIN | Update user account status |
| DELETE | `/users/:id` | ADMIN | Delete user |
| GET | `/providers` | ADMIN, PROVIDER_VERIFIER | List service providers |
| GET | `/providers/:id` | ADMIN, PROVIDER_VERIFIER | Get provider details |
| PATCH | `/providers/:id/verification` | ADMIN, PROVIDER_VERIFIER | Update verification status |
| GET | `/patients` | ADMIN, CLINICAL_REVIEWER | List patients |
| GET | `/patients/:id` | ADMIN, CLINICAL_REVIEWER | Get patient details |
| GET | `/metrics/system` | ADMIN, ANALYTICS_MANAGER | Get system metrics |
| GET | `/metrics/providers` | ADMIN, ANALYTICS_MANAGER | Get provider comparison |
| GET | `/communities` | ADMIN, COMMUNITY_MODERATOR | List communities |
| DELETE | `/communities/:id` | ADMIN, COMMUNITY_MODERATOR | Delete community |
| DELETE | `/communities/:communityId/members/:userId` | ADMIN, COMMUNITY_MODERATOR | Remove member |
| GET | `/assessment-tools` | ADMIN, CONTENT_MANAGER | List assessment tools |
| POST | `/assessment-tools` | ADMIN, CONTENT_MANAGER | Create assessment tool |
| PUT | `/assessment-tools/:id` | ADMIN, CONTENT_MANAGER | Update assessment tool |

## Usage Examples

### Example 1: Creating an Admin User (Pure Admin)

```javascript
// Step 1: Register user with ADMIN userType
POST /auth/register
{
  "fullName": "Platform Administrator",
  "password": "SecurePass123!",
  "phoneNumber": "0244000001",
  "gender": "MALE",
  "userType": "ADMIN",
  "otpChannel": "sms"
}

// Step 2: Verify OTP
POST /auth/verify-otp
{
  "phoneNumber": "0244000001",
  "code": "123456"
}

// Step 3: Assign ADMIN role (via bootstrap or manually)
POST /admin/rbac/users/:userId/roles
Authorization: Bearer <existing-admin-token>
{
  "roleId": "<admin-role-id>",
  "scopeType": "GLOBAL"
}
```

### Example 2: Elevating a Service Provider

```javascript
// Service Provider already registered and verified

// Assign CLINICAL_REVIEWER role to enable assessment review
POST /admin/rbac/users/:spUserId/roles
Authorization: Bearer <admin-token>
{
  "roleId": "<clinical-reviewer-role-id>",
  "scopeType": "GLOBAL"
}

// Now the SP can access clinical review endpoints
GET /admin/patients
Authorization: Bearer <sp-token>
// ✓ Allowed due to CLINICAL_REVIEWER role
```

### Example 3: Protecting a Route

```javascript
// In route definition
import { requireRbacRole, authorize } from "../../middlewares/auth.js";

// Option A: Require specific RBAC role
router.get(
  "/admin/provider-verifications",
  Auth,
  requireRbacRole(["PROVIDER_VERIFIER", "ADMIN"]),
  ProviderController.listPendingVerifications
);

// Option B: Allow either UserType OR RBAC role
router.get(
  "/admin/dashboard",
  Auth,
  authorizeOrRbacRole(["ADMIN"], ["ANALYTICS_MANAGER", "ADMIN"]),
  AdminController.getDashboard
);

// Option C: Require specific permission
router.patch(
  "/providers/:id/verify",
  Auth,
  requirePermission("provider.verify"),
  AdminController.verifyProvider
);
```

### Example 4: Checking Permissions Programmatically

```javascript
// In service layer
import RbacService from "../admin/rbac.service.js";

async function performSensitiveAction(userId) {
  const { allowed } = await RbacService.checkPermission(userId, "provider.verify");
  
  if (!allowed) {
    throw new gcprError(HttpStatus.FORBIDDEN, "Insufficient permissions");
  }
  
  // Proceed with action
}
```

## Migration Path

### For Existing Systems

1. **No Breaking Changes**: Existing UserType-based authorization continues to work
2. **Bootstrap RBAC**: Run once to seed default roles
   ```bash
   POST /admin/bootstrap
   { "secret": "<BOOTSTRAP_SECRET>" }
   ```

3. **Assign Roles to Existing Admins**: 
   ```javascript
   // Find existing ADMIN userType users
   const admins = await prisma.user.findMany({ where: { userType: "ADMIN" } });
   
   // Assign ADMIN role to each
   for (const admin of admins) {
     await prisma.userRole.create({
       data: {
         userId: admin.id,
         roleId: adminRoleId,
         scopeType: "GLOBAL",
         active: true
       }
     });
   }
   ```

4. **Update Route Protections**: Gradually migrate routes from `authorize()` to `requireRbacRole()` or `requirePermission()`

### For New Features

Always use RBAC middleware for new admin portal features:
```javascript
// ✓ Recommended for new admin routes
router.get("/new-feature", Auth, requireRbacRole(["FEATURE_MANAGER"]), handler);

// ✗ Avoid for new admin routes (use only for clinical/mobile flows)
router.get("/new-feature", Auth, authorize(["ADMIN"]), handler);
```

## Testing Checklist

- [ ] Caregivers cannot be assigned RBAC roles
- [ ] Caregivers cannot be granted direct permissions
- [ ] SERVICE_PROVIDER users can receive roles
- [ ] ADMIN userType users can receive roles
- [ ] ADMIN role holders bypass all checks (superuser)
- [ ] Permission denies take priority over grants
- [ ] Expired roles are not honored
- [ ] Inactive roles are not honored
- [ ] Scope-based assignments work correctly
- [ ] Effective permissions calculation includes both roles and direct grants

## Security Considerations

1. **Least Privilege**: Assign minimal required roles/permissions
2. **Audit Trail**: All role/permission assignments logged with `grantedBy`, `grantedAt`
3. **Expiration**: Use `expiresAt` for temporary access
4. **Scope Limitation**: Use `scopeType` and `scopeId` for organization-specific access
5. **Deny Override**: Explicit denies always take priority
6. **ADMIN Superuser**: Monitor ADMIN role assignments carefully

## Troubleshooting

### Issue: "Role not found"
- Ensure RBAC has been seeded: `POST /admin/rbac/seed`
- Check role slug casing (case-sensitive)

### Issue: "Cannot assign role to caregiver"
- This is intentional design - caregivers cannot have RBAC roles
- Use SERVICE_PROVIDER or ADMIN userType for admin capabilities

### Issue: "Permission check fails despite role assignment"
- Verify role is active: `UserRole.active === true`
- Check role hasn't expired: `expiresAt === null || expiresAt > now`
- Confirm permission is mapped to role in `RolePermission` table

### Issue: "ADMIN userType still blocked"
- Check for explicit deny in `UserPermission` table
- Verify token payload includes correct userType
- Ensure route doesn't require specific non-ADMIN role

## Future Enhancements

1. **Organization Scoping**: Multi-tenant support via `scopeType: "ORGANIZATION"`
2. **Hierarchical Roles**: Role inheritance (e.g., MANAGER inherits STAFF permissions)
3. **Dynamic Permissions**: Runtime permission evaluation based on resource ownership
4. **Audit Dashboard**: Visualize role assignments and permission usage
5. **Role Templates**: Pre-configured role bundles for common scenarios

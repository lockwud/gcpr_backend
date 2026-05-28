# Enhanced RBAC Implementation Prompt for Web Admin Portal

## Context

I have built a mobile-first clinical workflow system for cerebral palsy rehabilitation with two user types:
- **Caregivers**: Manage CP patients (children), track rehab tasks, participate in community
- **Service Providers**: Licensed clinicians (physiotherapists, OTs, speech therapists, etc.) who perform assessments, create referrals, assign rehab tasks

The client now requires a **web admin portal** that allows:
1. **Admin users** to manage the platform without breaking the existing mobile flow
2. **Service providers** to be assigned additional capabilities via roles (e.g., verify other providers, review assessments, manage content)
3. **RBAC-based authorization** where capabilities are granted through role assignments rather than hardcoded user types

## Current State

### Database Schema (Prisma)
- `User` model with `userType` enum: `CAREGIVER`, `SERVICE_PROVIDER`, `ADMIN`
- `AppRole` model for role definitions (slug, name, description)
- `Permission` model for permission codes (e.g., "users.list", "provider.verify")
- `UserRole` junction table with scope support (GLOBAL, ORGANIZATION, SERVICE_PROVIDER, COMMUNITY)
- `UserPermission` for direct permission overrides
- `RolePermission` mapping permissions to roles
- Already includes: 10 default roles, 25+ permissions, seeded via utility

### Existing Authorization
- `authorize(allowedUserTypes)` middleware checks UserType
- `requireRbacRole(allowedSlugs)` middleware checks RBAC roles
- `requirePermission(permissionCode)` middleware checks specific permissions
- `authorizeOrRbacRole(userTypes, roles)` hybrid check
- ADMIN role holders automatically bypass all checks (superuser pattern)

### Service Layer Guards
- Caregivers **cannot** be assigned RBAC roles (enforced in `rbac.service.js`)
- Caregivers **cannot** be granted direct permissions (enforced in `rbac.service.js`)
- SERVICE_PROVIDER users can receive any role
- ADMIN userType users can receive any role

## Requirements

### 1. Documentation Updates
- ✅ Update SYSTEM_DOCUMENTATION.md with hybrid authorization model
- ✅ Create RBAC_WEB_ADMIN_PORTAL_GUIDE.md with implementation details
- ✅ Document authorization rules for each user type
- ✅ Provide API endpoint reference with required roles
- ✅ Include migration path and usage examples

### 2. Code Enhancements Needed

#### A. Authentication Service
**Issue**: Login endpoint doesn't include user roles in JWT payload consistently
**Fix Required**: Ensure `login()` method fetches and includes roles like `verifyOtp()` does

#### B. Route Protection Audit
**Task**: Review all `/admin/*` routes and update to use RBAC middleware:
```javascript
// Before (UserType-only)
router.get("/admin/users", authorize(["ADMIN"]), handler);

// After (RBAC-enabled)
router.get("/admin/users", requireRbacRole(["ADMIN", "IT_SUPPORT"]), handler);
// OR permission-level
router.get("/admin/users", requirePermission("users.list"), handler);
```

#### C. Clinical Workflow Protection
**Task**: Ensure clinical endpoints check both UserType AND verification status:
```javascript
// Assessments should require:
// 1. SERVICE_PROVIDER or ADMIN userType
// 2. Verified status (for SPs)
// 3. Optional: CLINICAL_REVIEWER role for review actions
```

#### D. Admin User Registration Flow
**Enhancement**: When registering ADMIN userType:
- Auto-seed RBAC if not already seeded ✅ (already implemented)
- Auto-assign ADMIN role ✅ (already implemented)
- Consider requiring additional admin-specific profile fields

### 3. Testing Scenarios

#### Scenario 1: Caregiver Restrictions
```javascript
// Should FAIL
POST /admin/rbac/users/:caregiverId/roles
{ "roleId": "<any-role>", "scopeType": "GLOBAL" }
// Expected: 403 FORBIDDEN - "RBAC roles cannot be assigned to caregivers"

// Should FAIL
POST /admin/rbac/users/:caregiverId/permissions
{ "permissionId": "<any-permission>", "allowed": true }
// Expected: 403 FORBIDDEN - "Permissions cannot be granted directly to caregivers"
```

#### Scenario 2: Service Provider Elevation
```javascript
// SP registered and verified
POST /admin/rbac/users/:spId/roles
{ "roleId": "<clinical-reviewer-id>", "scopeType": "GLOBAL" }
// Expected: 200 OK - Role assigned

// Now SP can access clinical review endpoints
GET /admin/patients
Authorization: Bearer <sp-token>
// Expected: 200 OK - Has CLINICAL_REVIEWER role
```

#### Scenario 3: ADMIN UserType + Clinical Role
```javascript
// ADMIN user registered
POST /admin/rbac/users/:adminId/roles
{ "roleId": "<clinical-reviewer-id>", "scopeType": "GLOBAL" }
// Expected: 200 OK - ADMIN can receive roles

// Admin can now participate in clinical workflows
POST /assessments
Authorization: Bearer <admin-token>
// Expected: 200 OK - Has CLINICAL_REVIEWER role
```

#### Scenario 4: Permission Deny Override
```javascript
// User has ADMIN role (all permissions)
POST /admin/rbac/users/:userId/permissions
{ "permissionId": "<provider-verify-id>", "allowed": false }
// Expected: Explicit deny created

// Try to verify provider
PATCH /providers/:id/verify
Authorization: Bearer <user-token>
// Expected: 403 FORBIDDEN - Explicit deny takes priority
```

### 4. Security Considerations

1. **Least Privilege**: Default to minimal permissions, add roles as needed
2. **Audit Trail**: Log all role/permission assignments with `grantedBy` field
3. **Expiration**: Use `expiresAt` for temporary elevated access
4. **Scope Enforcement**: Implement organization-scoped permissions
5. **Deny Priority**: Always check explicit denies before grants
6. **ADMIN Monitoring**: Alert on new ADMIN role assignments

### 5. Migration Checklist

- [ ] Run RBAC seed: `POST /admin/rbac/seed`
- [ ] Assign ADMIN role to existing ADMIN userType users
- [ ] Update route protections from `authorize()` to `requireRbacRole()` or `requirePermission()`
- [ ] Test all caregiver endpoints remain unaffected
- [ ] Test SP clinical workflows still work post-verification
- [ ] Verify ADMIN superuser bypass works correctly
- [ ] Check JWT payloads include roles array
- [ ] Validate permission check logic in service layers

## Desired Output

Please provide:
1. **Code fixes** for identified issues (auth service login method, route updates)
2. **Additional middleware utilities** if needed (e.g., scope-based checks)
3. **Test suite** covering all scenarios above
4. **Swagger/OpenAPI documentation** updates for RBAC endpoints
5. **Postman collection** for testing RBAC flows
6. **Migration script** for existing deployments

## Files to Modify

- `/src/modules/auth/auth.service.js` - Ensure login includes roles
- `/src/modules/admin/*.route.js` - Update route protections
- `/src/modules/*/routes/**/*.js` - Audit all admin routes
- `/src/middlewares/auth.js` - Add scope-based middleware if needed
- `/docs/SYSTEM_DOCUMENTATION.md` - ✅ Already updated
- `/RBAC_WEB_ADMIN_PORTAL_GUIDE.md` - ✅ Already created

## Success Criteria

✅ Caregivers cannot access admin portal or receive RBAC roles
✅ Service providers can be elevated via role assignments
✅ ADMIN userType users can operate in both admin and clinical workflows (with appropriate roles)
✅ Mobile flow remains unchanged for caregivers and basic SP workflows
✅ Web admin portal enforces granular permissions via RBAC
✅ All changes are backward compatible with existing clients
✅ Comprehensive documentation available for frontend teams

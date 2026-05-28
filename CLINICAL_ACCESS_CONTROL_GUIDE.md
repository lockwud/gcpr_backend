# Clinical Access Control Implementation Guide

## Overview

This document describes the implementation of role-based clinical access control for service providers, enabling different levels of patient data access based on profession and RBAC roles.

## Business Requirement

Different healthcare provider specialties require different levels of patient access:

- **FULL ACCESS Providers** (e.g., Physiotherapists, Paediatricians): Can view all patients and participate in all clinical workflows
- **LIMITED ACCESS Providers** (e.g., Speech Therapists, Occupational Therapists): Can only view and interact with assigned patients

## Architecture

### 1. Configuration Layer (`/src/config/clinicalAccessConfig.js`)

Defines profession-based access levels and provides utility functions:

```javascript
import { getEffectiveAccessLevel, hasFullAccess } from "../../config/clinicalAccessConfig.js";
```

**Key Functions:**
- `getProfessionAccessLevel(profession)` - Returns 'FULL' or 'LIMITED' based on profession
- `getEffectiveAccessLevel(profession, userRoles)` - Considers RBAC role overrides
- `hasFullAccess(profession)` - Boolean check for full access

**Access Level Mapping:**

| Access Level | Professions |
|-------------|-------------|
| **FULL** | GENERAL_PAEDIATRICIAN, DEVELOPMENTAL_PAEDIATRICIAN, PAEDIATRIC_NEUROLOGIST, NEURODEVELOPMENTAL_PAEDIATRICIAN, REHABILITATION_PAEDIATRICIAN, PHYSIOTHERAPIST |
| **LIMITED** | OCCUPATIONAL_THERAPIST, SPEECH_THERAPIST, CLINICAL_PSYCHOLOGIST, DIETITIAN, PHARMACIST |

### 2. RBAC Roles (`/src/utils/rbacSeed.js`)

Two new roles added for clinical access control:

```javascript
{
  slug: "CLINICAL_FULL_ACCESS",
  name: "Clinical Full Access",
  description: "Full access to all patient records and clinical workflows"
}
{
  slug: "CLINICAL_LIMITED_ACCESS",
  name: "Clinical Limited Access", 
  description: "Access only to assigned patients"
}
```

**Role Override Hierarchy:**
1. `CLINICAL_FULL_ACCESS` role → FULL access (overrides profession)
2. `CLINICAL_LIMITED_ACCESS` role → LIMITED access (overrides profession)
3. `ADMIN` role → FULL access
4. Profession-based default → As configured

### 3. Service Layer (`/src/modules/assessment/assessment.service.js`)

#### New Helper Function

```javascript
const hasFullClinicalAccess = (serviceProvider, userRoles = []) => {
  if (!serviceProvider) return false;
  if (serviceProvider.profession === "ADMIN") return true;
  const accessLevel = getEffectiveAccessLevel(serviceProvider.profession, userRoles);
  return accessLevel === 'FULL';
};
```

#### Updated Method Signature

```javascript
static async canProviderAccessPatient(
  providerId, 
  patientId, 
  serviceProvider = null, 
  userRoles = []
) {
  // FULL ACCESS providers bypass relationship checks
  if (serviceProvider && hasFullClinicalAccess(serviceProvider, userRoles)) {
    return true;
  }
  
  // LIMITED ACCESS providers must have existing relationship
  // (assessments, referrals, or tasks)
  const [ownAssessmentsCount, referralCount, taskCount] = await Promise.all([...]);
  return ownAssessmentsCount > 0 || referralCount > 0 || taskCount > 0;
}
```

## Usage Examples

### Example 1: Physiotherapist (FULL ACCESS by profession)

```javascript
const serviceProvider = { id: "sp-1", profession: "PHYSIOTHERAPIST" };
const userRoles = [];

// Can access ANY patient without prior relationship
const canAccess = await AssessmentService.canProviderAccessPatient(
  "sp-1",
  "patient-123",
  serviceProvider,
  userRoles
);
// Returns: true
```

### Example 2: Speech Therapist (LIMITED ACCESS by profession)

```javascript
const serviceProvider = { id: "sp-2", profession: "SPEECH_THERAPIST" };
const userRoles = [];

// Can ONLY access patients with existing relationship
const canAccess = await AssessmentService.canProviderAccessPatient(
  "sp-2",
  "patient-456",
  serviceProvider,
  userRoles
);
// Returns: true if has assessment/referral/task, false otherwise
```

### Example 3: Speech Therapist with CLINICAL_FULL_ACCESS role

```javascript
const serviceProvider = { id: "sp-2", profession: "SPEECH_THERAPIST" };
const userRoles = ["CLINICAL_FULL_ACCESS"];

// Role override grants full access
const canAccess = await AssessmentService.canProviderAccessPatient(
  "sp-2",
  "patient-789",
  serviceProvider,
  userRoles
);
// Returns: true (role overrides profession limitation)
```

### Example 4: ADMIN User

```javascript
const serviceProvider = { id: "sp-3", profession: "ADMIN" };
const userRoles = ["ADMIN"];

// Always has full access
const canAccess = await AssessmentService.canProviderAccessPatient(
  "sp-3",
  "patient-any",
  serviceProvider,
  userRoles
);
// Returns: true
```

## Updated Endpoints

All assessment-related endpoints now enforce access control:

### GET `/assessment/report/:id`
- Checks user's access level before returning report
- FULL ACCESS: Returns any patient report
- LIMITED ACCESS: Returns only assigned patient reports

### GET `/assessment/patient/:patientId`
- Lists assessments for a specific patient
- Enforces same access rules

### POST `/assessment/refer`
- Allows referrals across access levels
- FULL ACCESS can refer to any provider
- LIMITED ACCESS can only refer within their patient assignments

## Migration Steps

### 1. Seed New Roles

Run the RBAC seeder to create new clinical access roles:

```bash
node src/utils/rbacSeed.js
```

Or via API (ADMIN only):
```http
POST /admin/rbac/seed
Authorization: Bearer <admin_token>
```

### 2. Assign Roles to Existing Providers

Assign appropriate roles based on organizational needs:

```javascript
// Give a speech therapist full access
await RbacService.assignRoleToUser(userId, {
  roleId: clinicalFullAccessRoleId,
  scopeType: "GLOBAL"
});
```

### 3. Update Frontend Logic

Web admin portal should:

1. **Display access level indicator** for each provider
2. **Filter patient lists** based on provider's access level
3. **Show/hide actions** based on access permissions
4. **Allow role assignment** for access level overrides

## Testing Checklist

- [ ] Physiotherapist can view all patient records
- [ ] Speech therapist can only view assigned patients
- [ ] Speech therapist with CLINICAL_FULL_ACCESS role can view all patients
- [ ] ADMIN userType can access all clinical workflows
- [ ] ADMIN userType with no SP profile can perform clinical actions
- [ ] Caregivers cannot receive RBAC roles (existing guard)
- [ ] Referrals work across access levels
- [ ] Patient assignment logic correctly identifies relationships

## Security Considerations

1. **Default to LIMITED**: Unknown professions default to LIMITED access
2. **RBAC Override**: Roles can elevate but not restrict beyond profession
3. **Audit Trail**: All access attempts should be logged
4. **Token Refresh**: Role changes require token refresh to take effect
5. **ADMIN Bypass**: ADMIN userType always has full clinical access

## Future Enhancements

1. **Dynamic Assignment**: Admin UI to assign access levels per provider
2. **Temporary Access**: Time-limited full access grants
3. **Department Scoping**: Limit access to specific departments/facilities
4. **Patient Consent**: Patient-controlled access permissions
5. **Emergency Override**: Break-glass access for emergencies

## Related Files

- `/src/config/clinicalAccessConfig.js` - Access level configuration
- `/src/utils/rbacSeed.js` - RBAC role seeding
- `/src/modules/assessment/assessment.service.js` - Access control enforcement
- `/src/middlewares/auth.js` - RBAC middleware functions
- `/docs/SYSTEM_DOCUMENTATION.md` - Section 6 (Hybrid Authorization Model)

## Support

For questions or issues regarding clinical access control implementation, refer to the system documentation or contact the development team.

/**
 * Clinical Access Configuration
 * 
 * Defines which professions have FULL vs LIMITED access to patient records.
 * 
 * FULL ACCESS: Can view all patients and participate in all clinical workflows
 * LIMITED ACCESS: Can only view and interact with assigned patients
 * 
 * This configuration is used by the AssessmentService and other clinical modules
 * to enforce patient data access controls based on provider specialty.
 */

// Professions with FULL access to all patient records and workflows
export const FULL_ACCESS_PROFESSIONS = [
  'GENERAL_PAEDIATRICIAN',
  'DEVELOPMENTAL_PAEDIATRICIAN',
  'PAEDIATRIC_NEUROLOGIST',
  'NEURODEVELOPMENTAL_PAEDIATRICIAN',
  'REHABILITATION_PAEDIATRICIAN',
  'PHYSIOTHERAPIST',
  // Admin users always have full access regardless of profession
];

// Professions with LIMITED access (only assigned patients)
export const LIMITED_ACCESS_PROFESSIONS = [
  'OCCUPATIONAL_THERAPIST',
  'SPEECH_THERAPIST',
  'CLINICAL_PSYCHOLOGIST',
  'DIETITIAN',
  'PHARMACIST',
];

// Mapping for quick lookup
const PROFESSION_ACCESS_MAP = new Map([
  ...FULL_ACCESS_PROFESSIONS.map(p => [p, 'FULL']),
  ...LIMITED_ACCESS_PROFESSIONS.map(p => [p, 'LIMITED']),
]);

/**
 * Get the access level for a given profession
 * @param {string} profession - The profession enum value
 * @returns {string} 'FULL' or 'LIMITED'
 */
export function getProfessionAccessLevel(profession) {
  if (!profession) return 'LIMITED'; // Default to limited for safety
  return PROFESSION_ACCESS_MAP.get(profession) || 'LIMITED';
}

/**
 * Check if a profession has full access
 * @param {string} profession - The profession enum value
 * @returns {boolean}
 */
export function hasFullAccess(profession) {
  return getProfessionAccessLevel(profession) === 'FULL';
}

/**
 * Check if a profession has limited access
 * @param {string} profession - The profession enum value
 * @returns {boolean}
 */
export function hasLimitedAccess(profession) {
  return getProfessionAccessLevel(profession) === 'LIMITED';
}

/**
 * Get all professions with a specific access level
 * @param {string} accessLevel - 'FULL' or 'LIMITED'
 * @returns {string[]} Array of profession enum values
 */
export function getProfessionsByAccessLevel(accessLevel) {
  if (accessLevel === 'FULL') {
    return [...FULL_ACCESS_PROFESSIONS];
  }
  if (accessLevel === 'LIMITED') {
    return [...LIMITED_ACCESS_PROFESSIONS];
  }
  return [];
}

/**
 * Override access level via RBAC roles
 * Users with CLINICAL_FULL_ACCESS role get full access regardless of profession
 * Users with CLINICAL_LIMITED_ACCESS role get limited access regardless of profession
 * 
 * @param {string} profession - The profession enum value
 * @param {string[]} userRoles - Array of role slugs assigned to the user
 * @returns {string} 'FULL' or 'LIMITED'
 */
export function getEffectiveAccessLevel(profession, userRoles = []) {
  // RBAC roles override profession-based access
  if (userRoles.includes('CLINICAL_FULL_ACCESS')) {
    return 'FULL';
  }
  if (userRoles.includes('CLINICAL_LIMITED_ACCESS')) {
    return 'LIMITED';
  }
  
  // ADMIN role always gets full access
  if (userRoles.includes('ADMIN')) {
    return 'FULL';
  }
  
  // Default to profession-based access
  return getProfessionAccessLevel(profession);
}

export default {
  FULL_ACCESS_PROFESSIONS,
  LIMITED_ACCESS_PROFESSIONS,
  getProfessionAccessLevel,
  hasFullAccess,
  hasLimitedAccess,
  getProfessionsByAccessLevel,
  getEffectiveAccessLevel,
};
